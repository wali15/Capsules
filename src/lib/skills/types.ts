import { z } from "zod";

export const SKILL_COMPATIBILITIES = [
  "native",
  "prompt",
  "mcp",
  "api",
  "manual",
] as const;

export const SKILL_INVOCATION_MODES = ["user", "ai_auto"] as const;

export const skillInputSchema = z.object({
  slug: z.string().min(2).max(80).regex(/^[a-z0-9-]+$/i),
  name: z.string().min(2).max(120),
  description: z.string().max(500).default(""),
  category: z.string().min(2).max(60).default("software-development"),
  version: z.string().min(1).max(32).default("1.0.0"),
  compatibility: z.enum(SKILL_COMPATIBILITIES).default("prompt"),
  invocationMode: z.enum(SKILL_INVOCATION_MODES).default("user"),
  enabled: z.boolean().default(true),
  instructions: z.string().min(1).max(50000),
  sourceUrl: z.string().url().optional().or(z.literal("")),
});

export type SkillInput = z.infer<typeof skillInputSchema>;

export interface SkillSecurityFinding {
  severity: "high" | "medium";
  category: "shell_execution" | "network_access" | "credential_access" | "prompt_injection";
  message: string;
}
