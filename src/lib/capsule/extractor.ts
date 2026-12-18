import { capsuleContentSchema, type AiPlatform, type CapsuleContent } from "./types";

export interface RawTurn {
  role: "user" | "assistant" | "system";
  content: string;
}

export interface ExtractInput {
  projectName: string;
  sourceAi?: AiPlatform;
  version?: string;
  rawText?: string;
  turns?: RawTurn[];
  captureMethod?: CapsuleContent["captureMethod"];
}

function uniqueLimited(items: string[], max = 14): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const clean = item.trim().replace(/\s+/g, " ");
    if (clean.length < 4) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
      if (out.length >= max) break;
    }
  }
  return out;
}

function inferPlatformAndType(text: string): { platform: string; type: string } {
  const lower = text.toLowerCase();
  const platforms: string[] = [];
  if (/\bwordpress\b|\bwp_|\bwp-content\b|\bwpdb\b/.test(lower)) platforms.push("WordPress");
  if (/\bnext\.?js\b|\bapp router\b/.test(lower)) platforms.push("Next.js");
  else if (/\breact\b/.test(lower)) platforms.push("React");
  if (/\bchrome\b.*\bextension\b|\bmanifest\.json\b|\bmanifest v3\b/.test(lower)) {
    platforms.push("Chrome MV3");
  }
  if (/\bpython\b|\bfastapi\b|\bdjango\b|\bpytest\b/.test(lower)) platforms.push("Python");
  if (/\bpostgres(?:ql)?\b|\blibsql\b|\bturso\b|\bsqlite\b/.test(lower)) {
    platforms.push("SQL/DB");
  }

  let type = "";
  if (/\bplugin\b/.test(lower)) type = "Plugin / Extension";
  else if (/\bapi\b|\bendpoint\b|\bbackend\b/.test(lower)) type = "Web App / API";
  else if (/\bcli\b|\bcommand line\b/.test(lower)) type = "CLI Tool";
  else if (/\bweb app\b|\bdashboard\b/.test(lower)) type = "Web Application";

  return { platform: platforms.slice(0, 3).join(", "), type };
}

/**
 * Deterministic conversation-to-capsule analyzer.
 * Parses raw pasted conversation text or structured chat turns from ChatGPT/Claude/Gemini/Grok
 * into a continuation-ready capsule draft without requiring an external LLM API key.
 */
export function extractCapsuleFromConversation(input: ExtractInput): CapsuleContent {
  const turns: RawTurn[] =
    input.turns && input.turns.length > 0
      ? input.turns
      : (input.rawText || "")
          .split(/\n(?=(?:User|You|Human|Assistant|ChatGPT|Claude|Gemini|Grok)\s*:)/i)
          .map((chunk) => {
            const m = chunk.match(
              /^(User|You|Human|Assistant|ChatGPT|Claude|Gemini|Grok)\s*:\s*([\s\S]*)$/i
            );
            if (!m) return { role: "user" as const, content: chunk.trim() };
            const isUser = /^(user|you|human)$/i.test(m[1]);
            return { role: isUser ? ("user" as const) : ("assistant" as const), content: m[2].trim() };
          })
          .filter((t) => t.content.length > 0);

  const combinedText = turns.map((t) => t.content).join("\n\n");
  const lines = combinedText.split(/\r?\n/);

  // Extract file paths mentioned in conversation
  const filePathMatches = combinedText.match(
    /(?:`|\b)((?:src|app|pages|components|lib|api|extension|server|tests|docs|config|wp-content|includes|scripts)\/[A-Za-z0-9_./-]+\.[A-Za-z0-9]+|[A-Za-z0-9_-]+\.(?:ts|tsx|js|jsx|py|php|sql|md|json|yml|yaml))(?:`|\b)/g
  );
  const filePaths = uniqueLimited(
    (filePathMatches || []).map((f) => f.replace(/`/g, "")),
    15
  );

  // Extract symbols/endpoints mentioned for architecture context
  const symbolMatches = uniqueLimited(
    [
      ...(combinedText.match(/\b(?:function|class|export\s+(?:async\s+)?function|const)\s+([A-Za-z0-9_]{3,40})/g) || []),
      ...(combinedText.match(/\/api\/[A-Za-z0-9_\/[\]-]+/g) || []),
    ],
    10
  );

  // Extract shell commands and pair nearby pass/fail signals
  const commandEntries: CapsuleContent["commandsAndVerification"] = [];
  const seenCmds = new Set<string>();
  const cmdLineRegex =
    /^(?:\$\s+.+|(?:npm|pnpm|yarn|npx|git|docker|python|pytest|composer|wp|curl|tsx|node)\s+.+)$/i;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!cmdLineRegex.test(trimmed)) continue;
    const cleanCmd = trimmed.replace(/^\$\s+/, "").trim();
    if (seenCmds.has(cleanCmd.toLowerCase())) continue;
    seenCmds.add(cleanCmd.toLowerCase());

    const windowText = lines.slice(i + 1, i + 4).join(" ").toLowerCase();
    let status: "passed" | "failed" | "unverified" = "unverified";
    let result = "Captured from transcript";
    if (/\b(pass(?:ed)?|success|0 errors|ok|compiled)\b/.test(windowText)) {
      status = "passed";
      result = lines.slice(i + 1, i + 3).join(" ").trim().slice(0, 120) || "Passed";
    } else if (/\b(fail(?:ed)?|error|exception|exited with code [1-9])\b/.test(windowText)) {
      status = "failed";
      result = lines.slice(i + 1, i + 3).join(" ").trim().slice(0, 120) || "Failed";
    }
    commandEntries.push({ command: cleanCmd, result, status });
    if (commandEntries.length >= 10) break;
  }

  // Extract errors & match attempted fixes from nearby lines
  const errorEntries: CapsuleContent["errorsAndFixes"] = [];
  const seenErrors = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (
      !/\b(error:|typeerror|referenceerror|syntaxerror|exception|failed|http\s+[45]\d\d|enoent|econnrefused|rate\s+limit)\b/i.test(
        line
      )
    ) {
      continue;
    }
    const key = line.toLowerCase().slice(0, 90);
    if (seenErrors.has(key)) continue;
    seenErrors.add(key);

    const nearby = lines.slice(i + 1, i + 5).find((l) =>
      /\b(fix|fixed|resolved|workaround|switched to|added|updated|instead)\b/i.test(l)
    );
    const resolved = Boolean(nearby && /\b(fixed|resolved|passed|works now)\b/i.test(nearby));
    errorEntries.push({
      error: line.slice(0, 220),
      attemptedFix: nearby ? nearby.trim().slice(0, 200) : "",
      resolved,
    });
    if (errorEntries.length >= 8) break;
  }

  // Extract rules / constraints from user turns
  const userText = turns
    .filter((t) => t.role === "user")
    .map((t) => t.content)
    .join("\n");
  const ruleLines = uniqueLimited(
    userText
      .split(/\r?\n/)
      .filter((l) =>
        /\b(must not|do not|don't|never|always|preserve|security first|no breaking|constraint|rule|requirement)\b/i.test(
          l
        )
      )
      .map((l) => l.replace(/^[-*]\s+/, "")),
    10
  );

  // Extract decisions
  const decisionLines = uniqueLimited(
    lines
      .filter((l) =>
        /\b(decided|decision|we will use|chosen|selected|approach|architecture|switched to)\b/i.test(
          l
        )
      )
      .map((l) => l.replace(/^[-*]\s+/, "")),
    8
  );

  // Extract pending / next steps
  const pendingLines = uniqueLimited(
    lines
      .filter(
        (l) =>
          /^(?:[-*]|\d+\.)\s+(?:todo|next|pending|remaining|implement|add|test|fix|build|verify|update|create)\b/i.test(
            l.trim()
          ) || /\b(?:next step|still need to|pending:|remaining:|to do:)\b/i.test(l)
      )
      .map((l) => l.replace(/^(?:[-*]|\d+\.)\s+/, "")),
    10
  );

  // Extract completed items
  const completedLines = uniqueLimited(
    lines
      .filter(
        (l) =>
          /\b(completed|implemented|created|fixed|added|built|configured|verified|works)\b/i.test(
            l
          ) &&
          !/\b(not|todo|pending|remaining|need to|should)\b/i.test(l) &&
          l.length < 180
      )
      .map((l) => l.replace(/^(?:[-*]|\d+\.)\s+/, "")),
    8
  );

  const whatWorks = uniqueLimited(
    lines.filter((l) => /\b(works|working|passing|verified)\b/i.test(l) && !/\bnot\b/i.test(l) && l.length < 140),
    5
  );
  const whatDoesNotWork = uniqueLimited(
    errorEntries.filter((e) => !e.resolved).map((e) => e.error),
    5
  );

  const firstUserMessage = turns.find((t) => t.role === "user")?.content || "";
  const lastAssistantMessage = [...turns].reverse().find((t) => t.role === "assistant")?.content || "";
  const lastUserMessage = [...turns].reverse().find((t) => t.role === "user")?.content || "";

  const objectiveSnippet =
    firstUserMessage
      .split(/\r?\n/)
      .find((l) => l.trim().length > 15 && !/^https?:\/\//i.test(l.trim()))
      ?.slice(0, 260) || `Continue work on ${input.projectName}`;

  const nextActionGuess =
    pendingLines[0] ||
    lastUserMessage
      .split(/\r?\n/)
      .find((l) => l.trim().length > 12 && l.trim().length < 220) ||
    lastAssistantMessage
      .split(/\r?\n/)
      .reverse()
      .find((l) => l.trim().length > 15 && l.trim().length < 220) ||
    "Inspect current files and verify implementation state before continuing.";

  const inferred = inferPlatformAndType(combinedText);
  const today = new Date().toISOString().slice(0, 10);

  return capsuleContentSchema.parse({
    capsuleId: `cap-${Date.now().toString(36)}`,
    projectName: input.projectName,
    version: input.version || "0.1.0",
    createdAt: today,
    sourceAi: input.sourceAi || "ChatGPT",
    status: errorEntries.some((e) => !e.resolved) ? "blocked" : "in_progress",
    capsuleVersion: "1.0",
    captureMethod: input.captureMethod || "manual",
    projectOverview: {
      name: input.projectName,
      platform: inferred.platform,
      type: inferred.type,
      mainObjective: objectiveSnippet,
    },
    nonNegotiableRules: ruleLines,
    currentState: {
      version: input.version || "0.1.0",
      statusSummary: `Extracted from ${turns.length} conversation turn(s) on ${input.sourceAi || "AI"}. Review verification status before execution.`,
      implementationState: "Captured mid-session — verify before editing",
      productionApproval: "Not granted",
      whatWorks,
      whatDoesNotWork,
    },
    completedWork: completedLines.map((item) => ({
      item,
      verified: false,
      evidence: "Extracted from transcript (unverified)",
    })),
    architecture: {
      summary: [
        `Captured from ${input.sourceAi || "AI"} session (${turns.length} turns).`,
        symbolMatches.length > 0 ? `Referenced symbols/routes: ${symbolMatches.join(", ")}` : "",
      ]
        .filter(Boolean)
        .join(" "),
      filesModified: filePaths.map((path) => ({
        path,
        change: "Referenced in conversation",
        verified: false,
      })),
    },
    commandsAndVerification: commandEntries,
    errorsAndFixes: errorEntries,
    decisions: decisionLines.map((summary, idx) => ({
      id: `dec-${idx + 1}`,
      summary,
      rationale: "Extracted from conversation",
      status: "proposed" as const,
      sourceAi: input.sourceAi || "ChatGPT",
      timestamp: today,
    })),
    knownRisks: [],
    pendingWork: pendingLines.map((task) => ({
      task,
      priority: "medium" as const,
      kind: "proposed" as const,
    })),
    assumptions: [
      "Items extracted automatically from chat history are marked unverified until checked against actual code/tests.",
    ],
    nextAction: nextActionGuess,
  });
}
