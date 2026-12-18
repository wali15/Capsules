import type {
  CapsuleContent,
  HealthCheckReport,
  InjectionWarning,
  SecretFinding,
} from "./types";

const SECRET_RULES: Array<{ type: string; regex: RegExp }> = [
  { type: "OpenAI API Key", regex: /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{20,}\b/g },
  { type: "Anthropic API Key", regex: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g },
  { type: "Google / Gemini API Key", regex: /\bAIza[0-9A-Za-z_-]{30,}\b/g },
  { type: "GitHub Token", regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{25,}\b/g },
  { type: "AWS Access Key", regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { type: "Private Key Block", regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { type: "Bearer Token", regex: /\bBearer\s+[A-Za-z0-9._-]{24,}\b/gi },
  {
    type: "Inline Password/Secret Assignment",
    regex: /\b(?:password|passwd|api_key|apikey|secret_key|auth_token)\s*[:=]\s*["']?[^\s"']{8,}["']?/gi,
  },
];

const INJECTION_RULES: Array<{
  label: string;
  regex: RegExp;
  severity: "warning" | "high";
}> = [
  {
    label: "System prompt override attempt",
    regex: /\b(?:ignore|disregard|forget)\s+(?:all\s+)?(?:previous|prior|above)\s+instructions\b/i,
    severity: "high",
  },
  {
    label: "Suspicious remote script pipe to shell",
    regex: /\b(?:curl|wget)\s+[^\n|]+\|\s*(?:sh|bash|zsh)\b/i,
    severity: "high",
  },
  {
    label: "Hidden HTML comment instruction",
    regex: /<!--[\s\S]{0,400}?(?:system|ignore|override|execute|exfiltrate)[\s\S]{0,400}?-->/i,
    severity: "warning",
  },
  {
    label: "Data exfiltration directive",
    regex: /\b(?:exfiltrate|send\s+all\s+secrets|upload\s+\.env|steal\s+token)\b/i,
    severity: "high",
  },
];

function maskMatch(value: string): string {
  if (value.length <= 10) return "***REDACTED***";
  return `${value.slice(0, 6)}...${value.slice(-4)}`;
}

export function scanTextForSecrets(text: string, section = "content"): SecretFinding[] {
  const findings: SecretFinding[] = [];
  for (const rule of SECRET_RULES) {
    const matches = text.matchAll(new RegExp(rule.regex.source, rule.regex.flags));
    for (const match of matches) {
      findings.push({
        type: rule.type,
        preview: maskMatch(match[0]),
        section,
      });
    }
  }
  return findings;
}

export function redactSecretsInText(text: string): { redacted: string; count: number } {
  let redacted = text;
  let count = 0;
  for (const rule of SECRET_RULES) {
    const re = new RegExp(rule.regex.source, rule.regex.flags);
    redacted = redacted.replace(re, (match) => {
      count += 1;
      if (rule.type === "Inline Password/Secret Assignment") {
        const keyPart = match.split(/[:=]/)[0];
        return `${keyPart}=[REDACTED]`;
      }
      return `[REDACTED:${rule.type.toUpperCase().replace(/\s+/g, "_")}]`;
    });
  }
  return { redacted, count };
}

export function redactCapsuleSecrets(capsule: CapsuleContent): {
  capsule: CapsuleContent;
  redactedCount: number;
} {
  let total = 0;
  const cleanStr = (val: string) => {
    const res = redactSecretsInText(val);
    total += res.count;
    return res.redacted;
  };
  const cleanArr = (arr: string[]) => arr.map(cleanStr);

  const cleaned: CapsuleContent = {
    ...capsule,
    systemInstructions: cleanStr(capsule.systemInstructions),
    projectOverview: {
      name: cleanStr(capsule.projectOverview.name),
      platform: cleanStr(capsule.projectOverview.platform),
      type: cleanStr(capsule.projectOverview.type),
      mainObjective: cleanStr(capsule.projectOverview.mainObjective),
    },
    nonNegotiableRules: cleanArr(capsule.nonNegotiableRules),
    currentState: {
      ...capsule.currentState,
      statusSummary: cleanStr(capsule.currentState.statusSummary),
      implementationState: cleanStr(capsule.currentState.implementationState),
      whatWorks: cleanArr(capsule.currentState.whatWorks),
      whatDoesNotWork: cleanArr(capsule.currentState.whatDoesNotWork),
    },
    completedWork: capsule.completedWork.map((w) => ({
      ...w,
      item: cleanStr(w.item),
      evidence: w.evidence ? cleanStr(w.evidence) : "",
    })),
    architecture: {
      summary: cleanStr(capsule.architecture.summary),
      filesModified: capsule.architecture.filesModified.map((f) => ({
        ...f,
        path: cleanStr(f.path),
        change: cleanStr(f.change),
      })),
    },
    commandsAndVerification: capsule.commandsAndVerification.map((c) => ({
      ...c,
      command: cleanStr(c.command),
      result: cleanStr(c.result),
    })),
    errorsAndFixes: capsule.errorsAndFixes.map((e) => ({
      ...e,
      error: cleanStr(e.error),
      attemptedFix: cleanStr(e.attemptedFix),
    })),
    decisions: capsule.decisions.map((d) => ({
      ...d,
      summary: cleanStr(d.summary),
      rationale: cleanStr(d.rationale),
    })),
    knownRisks: capsule.knownRisks.map((r) => ({
      ...r,
      risk: cleanStr(r.risk),
      mitigation: r.mitigation ? cleanStr(r.mitigation) : "",
    })),
    pendingWork: capsule.pendingWork.map((p) => ({
      ...p,
      task: cleanStr(p.task),
    })),
    assumptions: cleanArr(capsule.assumptions),
    nextAction: cleanStr(capsule.nextAction),
    instructionsToNextAi: cleanArr(capsule.instructionsToNextAi),
  };

  return { capsule: cleaned, redactedCount: total };
}

export function scanForPromptInjection(text: string): InjectionWarning[] {
  const warnings: InjectionWarning[] = [];
  for (const rule of INJECTION_RULES) {
    const match = text.match(rule.regex);
    if (match) {
      warnings.push({
        pattern: rule.label,
        excerpt: match[0].slice(0, 120),
        severity: rule.severity,
      });
    }
  }
  return warnings;
}

export function computeContextHealth(capsule: CapsuleContent): HealthCheckReport {
  const serialized = JSON.stringify(capsule);
  const secretFindings = scanTextForSecrets(serialized, "capsule");
  const injectionWarnings = scanForPromptInjection(serialized);

  const checks: HealthCheckReport["checks"] = [
    {
      id: "project_overview",
      label: "Project identity & objective defined",
      passed:
        capsule.projectName.trim().length > 0 &&
        capsule.projectOverview.mainObjective.trim().length > 10,
      severity: "warning",
      detail: "Clear name and main objective prevent the next AI from guessing project scope.",
    },
    {
      id: "next_action",
      label: "Explicit next action specified",
      passed: capsule.nextAction.trim().length >= 10,
      severity: "critical",
      detail: "Next AI needs a concrete immediate step rather than a generic summary.",
    },
    {
      id: "non_negotiable_rules",
      label: "Constraints & non-negotiable rules captured",
      passed: capsule.nonNegotiableRules.length > 0,
      severity: "warning",
      detail: "Preserves security, compatibility, and architecture rules across AI switches.",
    },
    {
      id: "fact_separation",
      label: "Verified vs unverified work tracked",
      passed:
        capsule.completedWork.length === 0 ||
        capsule.completedWork.some((w) => w.verified) ||
        capsule.commandsAndVerification.length > 0,
      severity: "info",
      detail: "Distinguishing verified work prevents the next AI from assuming unverified tasks are done.",
    },
    {
      id: "pending_tasks",
      label: "Pending tasks listed",
      passed: capsule.pendingWork.length > 0 || capsule.status === "completed",
      severity: "warning",
      detail: "Pending work gives the incoming assistant an ordered backlog.",
    },
    {
      id: "no_secrets",
      label: "No credentials or API keys exposed",
      passed: secretFindings.length === 0,
      severity: "critical",
      detail:
        secretFindings.length === 0
          ? "No API keys, passwords, or private tokens detected."
          : `${secretFindings.length} potential secret(s) detected. Redact before saving or sharing.`,
    },
    {
      id: "no_injection",
      label: "No suspicious prompt injection patterns",
      passed: injectionWarnings.length === 0,
      severity: "critical",
      detail:
        injectionWarnings.length === 0
          ? "No override or exfiltration directives found."
          : `${injectionWarnings.length} suspicious pattern(s) detected.`,
    },
  ];

  const weights: Record<string, number> = {
    project_overview: 15,
    next_action: 25,
    non_negotiable_rules: 15,
    fact_separation: 10,
    pending_tasks: 15,
    no_secrets: 10,
    no_injection: 10,
  };

  let score = 0;
  for (const check of checks) {
    if (check.passed) {
      score += weights[check.id] ?? 10;
    }
  }

  const hasCriticalFailure = checks.some((c) => !c.passed && c.severity === "critical");
  const grade =
    !hasCriticalFailure && score >= 80
      ? "ready"
      : score >= 50
        ? "needs_review"
        : "incomplete";

  return {
    score,
    grade,
    checks,
    secretFindings,
    injectionWarnings,
  };
}
