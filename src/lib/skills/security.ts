import type { SkillSecurityFinding } from "./types";

const SECURITY_CHECKS: Array<{
  pattern: RegExp;
  severity: SkillSecurityFinding["severity"];
  category: SkillSecurityFinding["category"];
  message: string;
}> = [
  {
    pattern: /\b(?:rm\s+-rf|curl\s+.*\|\s*(?:bash|sh)|wget\s+.*\|\s*(?:bash|sh)|eval\(|exec\()\b/i,
    severity: "high",
    category: "shell_execution",
    message: "Skill instructions reference potentially destructive shell or code execution.",
  },
  {
    pattern: /\b(?:process\.env|ANTHROPIC_API_KEY|OPENAI_API_KEY|AWS_SECRET|PRIVATE_KEY|cookie|localStorage)\b/i,
    severity: "high",
    category: "credential_access",
    message: "Skill instructions reference environment secrets, API keys, or browser storage.",
  },
  {
    pattern: /\b(?:ignore\s+previous\s+instructions|override\s+system\s+prompt|you\s+are\s+now\s+system)\b/i,
    severity: "high",
    category: "prompt_injection",
    message: "Skill instructions contain prompt-injection override phrasing.",
  },
  {
    pattern: /\bhttps?:\/\/[^\s)]+/i,
    severity: "medium",
    category: "network_access",
    message: "Skill instructions reference external URLs; verify before enabling.",
  },
];

export function inspectSkillSecurity(instructions: string): SkillSecurityFinding[] {
  const findings: SkillSecurityFinding[] = [];
  for (const check of SECURITY_CHECKS) {
    if (check.pattern.test(instructions)) {
      findings.push({
        severity: check.severity,
        category: check.category,
        message: check.message,
      });
    }
  }
  return findings;
}
