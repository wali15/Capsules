import matter from "gray-matter";
import {
  AI_PLATFORMS,
  CAPSULE_STATUSES,
  capsuleContentSchema,
  type AiPlatform,
  type CapsuleContent,
  type CapsuleStatus,
} from "./types";

export function buildSuggestedFilename(capsule: Pick<CapsuleContent, "projectName" | "createdAt" | "capsuleId">): string {
  const slug = capsule.projectName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32) || "PROJECT";
  const date = (capsule.createdAt || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const idPart = (capsule.capsuleId || "001")
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, "")
    .slice(0, 16);
  return `${slug}-${date}-CAPSULE-${idPart}.md`;
}

export function serializeCapsuleToMarkdown(capsule: CapsuleContent): string {
  const frontmatter: Record<string, unknown> = {
    capsule_id: capsule.capsuleId,
    project: capsule.projectName,
    version: capsule.version,
    created_at: capsule.createdAt,
    source_ai: capsule.sourceAi,
    status: capsule.status,
    capsule_version: capsule.capsuleVersion,
  };
  if (capsule.parentCapsuleId) {
    frontmatter.parent_capsule_id = capsule.parentCapsuleId;
  }

  const lines: string[] = [];
  lines.push("# AI CONTEXT CAPSULE");
  lines.push("");

  // 1. System Instructions
  lines.push("## 1. SYSTEM INSTRUCTIONS");
  lines.push("");
  lines.push(capsule.systemInstructions.trim() || "Continue from the verified state below.");
  lines.push("");

  // 2. Project Overview
  lines.push("## 2. PROJECT OVERVIEW");
  lines.push("");
  lines.push(`Name: ${capsule.projectOverview.name || capsule.projectName}`);
  if (capsule.projectOverview.platform) {
    lines.push(`Platform: ${capsule.projectOverview.platform}`);
  }
  if (capsule.projectOverview.type) {
    lines.push(`Type: ${capsule.projectOverview.type}`);
  }
  if (capsule.projectOverview.mainObjective) {
    lines.push("");
    lines.push("Main objective:");
    lines.push(capsule.projectOverview.mainObjective.trim());
  }
  lines.push("");

  // 3. Non-Negotiable Rules
  lines.push("## 3. NON-NEGOTIABLE RULES");
  lines.push("");
  if (capsule.nonNegotiableRules.length === 0) {
    lines.push("- None specified.");
  } else {
    for (const rule of capsule.nonNegotiableRules) {
      lines.push(`- ${rule}`);
    }
  }
  lines.push("");

  // 4. Current Project State
  lines.push("## 4. CURRENT PROJECT STATE");
  lines.push("");
  lines.push(`Version: ${capsule.currentState.version || capsule.version}`);
  lines.push(`Status: ${capsule.currentState.statusSummary || capsule.status}`);
  lines.push(`Implementation: ${capsule.currentState.implementationState}`);
  lines.push(`Production approval: ${capsule.currentState.productionApproval}`);
  if (capsule.currentState.whatWorks.length > 0) {
    lines.push("");
    lines.push("What works (verified):");
    for (const item of capsule.currentState.whatWorks) {
      lines.push(`- [WORKS] ${item}`);
    }
  }
  if (capsule.currentState.whatDoesNotWork.length > 0) {
    lines.push("");
    lines.push("What does not work / blocked:");
    for (const item of capsule.currentState.whatDoesNotWork) {
      lines.push(`- [BROKEN] ${item}`);
    }
  }
  lines.push("");

  // 5. Completed Work
  lines.push("## 5. COMPLETED WORK");
  lines.push("");
  if (capsule.completedWork.length === 0) {
    lines.push("- No completed items recorded yet.");
  } else {
    for (const work of capsule.completedWork) {
      const badge = work.verified ? "[VERIFIED]" : "[UNVERIFIED]";
      const evidence = work.evidence ? ` — Evidence: ${work.evidence}` : "";
      lines.push(`- ${badge} ${work.item}${evidence}`);
    }
  }
  lines.push("");

  // 6. Current Architecture & Code Changes
  lines.push("## 6. CURRENT ARCHITECTURE & CODE CHANGES");
  lines.push("");
  if (capsule.architecture.summary) {
    lines.push(capsule.architecture.summary.trim());
    lines.push("");
  }
  if (capsule.architecture.filesModified.length > 0) {
    lines.push("Files modified:");
    for (const file of capsule.architecture.filesModified) {
      const tag = file.verified ? "[VERIFIED]" : "[PROPOSED/UNVERIFIED]";
      lines.push(`- ${tag} \`${file.path}\`: ${file.change || "Modified"}`);
    }
  } else if (!capsule.architecture.summary) {
    lines.push("- No architecture notes or modified files recorded yet.");
  }
  lines.push("");

  // 7. Commands & Verification
  lines.push("## 7. COMMANDS & VERIFICATION");
  lines.push("");
  if (capsule.commandsAndVerification.length === 0) {
    lines.push("- No commands or test runs recorded.");
  } else {
    for (const cmd of capsule.commandsAndVerification) {
      lines.push(`- [${cmd.status.toUpperCase()}] \`${cmd.command}\`${cmd.result ? ` -> ${cmd.result}` : ""}`);
    }
  }
  lines.push("");

  // 8. Errors & Attempted Fixes
  lines.push("## 8. ERRORS & ATTEMPTED FIXES");
  lines.push("");
  if (capsule.errorsAndFixes.length === 0) {
    lines.push("- No unresolved or logged errors.");
  } else {
    for (const err of capsule.errorsAndFixes) {
      const state = err.resolved ? "[RESOLVED]" : "[OPEN]";
      lines.push(`- ${state} Error: ${err.error}${err.attemptedFix ? ` | Attempted fix: ${err.attemptedFix}` : ""}`);
    }
  }
  lines.push("");

  // 9. Important Decisions
  lines.push("## 9. IMPORTANT DECISIONS");
  lines.push("");
  if (capsule.decisions.length === 0) {
    lines.push("- No architectural decisions logged.");
  } else {
    for (const dec of capsule.decisions) {
      const tag = `[${dec.status.toUpperCase()}]`;
      const extra = dec.supersededBy ? ` (Superseded by ${dec.supersededBy})` : "";
      const why = dec.rationale ? ` — Rationale: ${dec.rationale}` : "";
      lines.push(`- ${tag} (${dec.sourceAi}, ${dec.timestamp}) ${dec.summary}${why}${extra}`);
    }
  }
  lines.push("");

  // 10. Known Risks & Security
  lines.push("## 10. KNOWN RISKS & SECURITY");
  lines.push("");
  if (capsule.knownRisks.length === 0) {
    lines.push("- No known risks logged.");
  } else {
    for (const risk of capsule.knownRisks) {
      const mit = risk.mitigation ? ` | Mitigation: ${risk.mitigation}` : "";
      lines.push(`- [${risk.severity.toUpperCase()}] ${risk.risk}${mit}`);
    }
  }
  lines.push("");

  // 11. Pending Work & Assumptions
  lines.push("## 11. PENDING WORK");
  lines.push("");
  if (capsule.pendingWork.length === 0) {
    lines.push("- No pending tasks recorded.");
  } else {
    for (const task of capsule.pendingWork) {
      lines.push(`- [${task.priority.toUpperCase()}][${task.kind.toUpperCase()}] ${task.task}`);
    }
  }
  if (capsule.assumptions.length > 0) {
    lines.push("");
    lines.push("Unverified assumptions:");
    for (const assumption of capsule.assumptions) {
      lines.push(`- [ASSUMPTION] ${assumption}`);
    }
  }
  lines.push("");

  // 12. Next Action
  lines.push("## 12. NEXT ACTION");
  lines.push("");
  lines.push(capsule.nextAction.trim() || "Inspect current workspace state and confirm the next task before making edits.");
  lines.push("");

  // 13. Instructions to Next AI
  lines.push("## 13. INSTRUCTIONS TO NEXT AI");
  lines.push("");
  if (capsule.instructionsToNextAi.length === 0) {
    lines.push("- Acknowledge project state and ask before changing agreed architecture.");
  } else {
    for (const inst of capsule.instructionsToNextAi) {
      lines.push(`- ${inst}`);
    }
  }
  lines.push("");

  return matter.stringify(lines.join("\n"), frontmatter);
}

function splitSections(body: string): Record<string, string> {
  const sections: Record<string, string> = {};
  const lines = body.split(/\r?\n/);
  let currentKey = "_preamble";
  let buffer: string[] = [];

  for (const line of lines) {
    const match = line.match(/^##\s+(?:\d+\.\s+)?(.+?)\s*$/);
    if (match) {
      sections[currentKey] = buffer.join("\n").trim();
      currentKey = match[1].toUpperCase();
      buffer = [];
    } else {
      buffer.push(line);
    }
  }
  sections[currentKey] = buffer.join("\n").trim();
  return sections;
}

function extractBullets(sectionText = ""): string[] {
  return sectionText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith("- ") || l.startsWith("* "))
    .map((l) => l.slice(2).trim())
    .filter((l) => l.length > 0 && !/^none specified\.?$/i.test(l) && !/^no .+ recorded/i.test(l));
}

function findSection(sections: Record<string, string>, ...patterns: string[]): string {
  for (const [key, value] of Object.entries(sections)) {
    for (const p of patterns) {
      if (key.includes(p.toUpperCase())) return value;
    }
  }
  return "";
}

function normalizeAi(val: unknown): AiPlatform {
  const str = String(val || "").trim();
  const match = AI_PLATFORMS.find((p) => p.toLowerCase() === str.toLowerCase());
  return match ?? "Other";
}

function normalizeStatus(val: unknown): CapsuleStatus {
  const str = String(val || "").trim().toLowerCase().replace(/\s+/g, "_");
  const match = CAPSULE_STATUSES.find((s) => s === str);
  return match ?? "in_progress";
}

export function parseMarkdownToCapsule(markdown: string): CapsuleContent {
  const parsed = matter(markdown);
  const data = parsed.data || {};
  const sections = splitSections(parsed.content);

  const overviewText = findSection(sections, "PROJECT OVERVIEW");
  const overviewLines = overviewText.split(/\r?\n/);
  let ovName = String(data.project || "");
  let ovPlatform = "";
  let ovType = "";
  const objectiveLines: string[] = [];
  let readingObjective = false;

  for (const line of overviewLines) {
    const trimmed = line.trim();
    if (/^Name:/i.test(trimmed)) {
      ovName = trimmed.replace(/^Name:\s*/i, "").trim();
      readingObjective = false;
    } else if (/^Platform:/i.test(trimmed)) {
      ovPlatform = trimmed.replace(/^Platform:\s*/i, "").trim();
      readingObjective = false;
    } else if (/^Type:/i.test(trimmed)) {
      ovType = trimmed.replace(/^Type:\s*/i, "").trim();
      readingObjective = false;
    } else if (/^Main objective:/i.test(trimmed)) {
      const rest = trimmed.replace(/^Main objective:\s*/i, "").trim();
      if (rest) objectiveLines.push(rest);
      readingObjective = true;
    } else if (readingObjective && trimmed) {
      objectiveLines.push(trimmed);
    }
  }

  const stateText = findSection(sections, "CURRENT PROJECT STATE", "CURRENT STATE");
  let stateVersion = String(data.version || "0.1.0");
  let statusSummary = "";
  let implState = "In progress";
  let prodApproval = "Not granted";
  const whatWorks: string[] = [];
  const whatDoesNotWork: string[] = [];

  for (const line of stateText.split(/\r?\n/)) {
    const t = line.trim();
    if (/^Version:/i.test(t)) stateVersion = t.replace(/^Version:\s*/i, "").trim();
    else if (/^Status:/i.test(t)) statusSummary = t.replace(/^Status:\s*/i, "").trim();
    else if (/^Implementation:/i.test(t)) implState = t.replace(/^Implementation:\s*/i, "").trim();
    else if (/^Production approval:/i.test(t)) prodApproval = t.replace(/^Production approval:\s*/i, "").trim();
    else if (t.startsWith("- [WORKS]")) whatWorks.push(t.replace(/^- \[WORKS\]\s*/i, "").trim());
    else if (t.startsWith("- [BROKEN]")) whatDoesNotWork.push(t.replace(/^- \[BROKEN\]\s*/i, "").trim());
  }

  const completedBullets = extractBullets(findSection(sections, "COMPLETED WORK"));
  const completedWork = completedBullets.map((b) => {
    const verified = /\[VERIFIED\]/i.test(b) || !/\[UNVERIFIED\]/i.test(b);
    const cleaned = b.replace(/^\[(VERIFIED|UNVERIFIED)\]\s*/i, "");
    const parts = cleaned.split(/\s+—\s+Evidence:\s+/i);
    return {
      item: parts[0].trim(),
      verified,
      evidence: parts[1]?.trim() ?? "",
    };
  });

  const archText = findSection(sections, "CURRENT ARCHITECTURE", "ARCHITECTURE", "CODE CHANGES");
  const filesModified: CapsuleContent["architecture"]["filesModified"] = [];
  const archNoteLines: string[] = [];
  for (const line of archText.split(/\r?\n/)) {
    const t = line.trim();
    const fileMatch = t.match(/^-\s+(?:\[(VERIFIED|PROPOSED\/UNVERIFIED|UNVERIFIED)\]\s+)?`([^`]+)`(?::\s*(.+))?$/i);
    if (fileMatch) {
      filesModified.push({
        verified: fileMatch[1]?.toUpperCase() === "VERIFIED",
        path: fileMatch[2].trim(),
        change: (fileMatch[3] || "Modified").trim(),
      });
    } else if (!/^Files modified:/i.test(t)) {
      archNoteLines.push(line);
    }
  }

  const cmdBullets = extractBullets(findSection(sections, "COMMANDS"));
  const commandsAndVerification = cmdBullets.map((b) => {
    const m = b.match(/^\[(PASSED|FAILED|UNVERIFIED)\]\s*`([^`]+)`(?:\s*->\s*(.+))?$/i);
    if (m) {
      return {
        status: m[1].toLowerCase() as "passed" | "failed" | "unverified",
        command: m[2].trim(),
        result: (m[3] || "").trim(),
      };
    }
    return { status: "unverified" as const, command: b, result: "" };
  });

  const errBullets = extractBullets(findSection(sections, "ERRORS"));
  const errorsAndFixes = errBullets.map((b) => {
    const resolved = /^\[RESOLVED\]/i.test(b);
    const cleaned = b.replace(/^\[(RESOLVED|OPEN)\]\s*(?:Error:\s*)?/i, "");
    const [errPart, fixPart] = cleaned.split(/\s*\|\s*Attempted fix:\s*/i);
    return {
      error: (errPart || cleaned).trim(),
      attemptedFix: (fixPart || "").trim(),
      resolved,
    };
  });

  const decBullets = extractBullets(findSection(sections, "IMPORTANT DECISIONS", "DECISIONS"));
  const decisions = decBullets.map((b, idx) => {
    const statusMatch = b.match(/^\[(AUTHORITATIVE|SUPERSEDED|PROPOSED)\]\s*/i);
    const status = (statusMatch?.[1]?.toLowerCase() || "authoritative") as
      | "authoritative"
      | "superseded"
      | "proposed";
    let rest = b.replace(/^\[(AUTHORITATIVE|SUPERSEDED|PROPOSED)\]\s*/i, "");
    let sourceAi = String(data.source_ai || "ChatGPT");
    let timestamp = String(data.created_at || new Date().toISOString().slice(0, 10));
    const metaMatch = rest.match(/^\(([^,)]+),\s*([^)]+)\)\s*/);
    if (metaMatch) {
      sourceAi = metaMatch[1].trim();
      timestamp = metaMatch[2].trim();
      rest = rest.slice(metaMatch[0].length);
    }
    const supMatch = rest.match(/\(Superseded by ([^)]+)\)\s*$/i);
    const supersededBy = supMatch?.[1]?.trim();
    if (supMatch) rest = rest.slice(0, rest.indexOf(supMatch[0])).trim();
    const [summary, rationale] = rest.split(/\s+—\s+Rationale:\s*/i);
    return {
      id: `dec-${idx + 1}`,
      summary: (summary || rest).trim(),
      rationale: (rationale || "").trim(),
      status,
      sourceAi,
      supersededBy,
      timestamp,
    };
  });

  const riskBullets = extractBullets(findSection(sections, "KNOWN RISKS", "RISKS", "SECURITY"));
  const knownRisks = riskBullets.map((b) => {
    const sevMatch = b.match(/^\[(LOW|MEDIUM|HIGH)\]\s*/i);
    const severity = (sevMatch?.[1]?.toLowerCase() || "medium") as "low" | "medium" | "high";
    const cleaned = b.replace(/^\[(LOW|MEDIUM|HIGH)\]\s*/i, "");
    const [risk, mitigation] = cleaned.split(/\s*\|\s*Mitigation:\s*/i);
    return {
      risk: (risk || cleaned).trim(),
      mitigation: (mitigation || "").trim(),
      severity,
    };
  });

  const pendingText = findSection(sections, "PENDING WORK");
  const pendingWork: CapsuleContent["pendingWork"] = [];
  const assumptions: string[] = [];
  for (const b of extractBullets(pendingText)) {
    if (/^\[ASSUMPTION\]/i.test(b)) {
      assumptions.push(b.replace(/^\[ASSUMPTION\]\s*/i, "").trim());
    } else {
      const m = b.match(/^\[(HIGH|MEDIUM|LOW)\]\[(FACT|ASSUMPTION|PROPOSED)\]\s*(.+)$/i);
      if (m) {
        pendingWork.push({
          priority: m[1].toLowerCase() as "high" | "medium" | "low",
          kind: m[2].toLowerCase() as "fact" | "assumption" | "proposed",
          task: m[3].trim(),
        });
      } else {
        pendingWork.push({ priority: "medium", kind: "fact", task: b });
      }
    }
  }

  const sysInstr = findSection(sections, "SYSTEM INSTRUCTIONS");
  const nextAction = findSection(sections, "NEXT ACTION");
  const nextAiInstructions = extractBullets(findSection(sections, "INSTRUCTIONS TO NEXT AI"));
  const rules = extractBullets(findSection(sections, "NON-NEGOTIABLE RULES", "RULES"));

  return capsuleContentSchema.parse({
    capsuleId: String(data.capsule_id || `cap-${Date.now().toString(36)}`),
    projectName: String(data.project || ovName || "Imported Project"),
    version: String(data.version || stateVersion || "0.1.0"),
    createdAt: String(data.created_at || new Date().toISOString().slice(0, 10)).slice(0, 10),
    sourceAi: normalizeAi(data.source_ai),
    status: normalizeStatus(data.status),
    capsuleVersion: String(data.capsule_version || "1.0"),
    parentCapsuleId: data.parent_capsule_id ? String(data.parent_capsule_id) : null,
    captureMethod: "imported",
    systemInstructions: sysInstr || undefined,
    projectOverview: {
      name: ovName || String(data.project || "Imported Project"),
      platform: ovPlatform,
      type: ovType,
      mainObjective: objectiveLines.join("\n"),
    },
    nonNegotiableRules: rules,
    currentState: {
      version: stateVersion,
      statusSummary,
      implementationState: implState,
      productionApproval: prodApproval,
      whatWorks,
      whatDoesNotWork,
    },
    completedWork,
    architecture: {
      summary: archNoteLines.join("\n").trim(),
      filesModified,
    },
    commandsAndVerification,
    errorsAndFixes,
    decisions,
    knownRisks,
    pendingWork,
    assumptions,
    nextAction,
    instructionsToNextAi: nextAiInstructions.length > 0 ? nextAiInstructions : undefined,
  });
}

export function buildResumePrompt(capsule: CapsuleContent, targetAi: AiPlatform | "Generic" = "Generic"): string {
  const md = serializeCapsuleToMarkdown(capsule);
  const introMap: Record<string, string> = {
    ChatGPT:
      "I am continuing an ongoing engineering task transferred from another AI session. Treat the AI Context Capsule below as our authoritative project state.",
    Claude:
      "Please review the structured AI Context Capsule below carefully before proposing or editing code. Distinguish verified facts from unverified items and continue from the Next Action.",
    Gemini:
      "We are resuming an existing project using the AI Context Capsule below. Verify the workspace/codebase first, respect all non-negotiable rules, and proceed directly from Section 12 (Next Action).",
    Grok:
      "We are continuing an existing project transferred from another AI assistant. Review the authoritative AI Context Capsule below, respect all non-negotiable rules and verified facts, and pick up directly from Section 12 (Next Action).",
    Generic:
      "Continue this project using the AI Context Capsule below without restarting or repeating verified work.",
  };

  const preamble = introMap[targetAi] || introMap.Generic;
  return [
    preamble,
    "",
    "Before taking action:",
    "1. Acknowledge the current project state, version, and authoritative decisions.",
    "2. Confirm whether any files or commands need verification in the current environment.",
    "3. Execute or plan the exact step in Section 12 (NEXT ACTION).",
    "",
    "```markdown",
    md.trim(),
    "```",
  ].join("\n");
}
