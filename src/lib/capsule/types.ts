import { z } from "zod";

export const AI_PLATFORMS = [
  "ChatGPT",
  "Claude",
  "Gemini",
  "Grok",
  "Cursor",
  "Antigravity",
  "Other",
] as const;

export type AiPlatform = (typeof AI_PLATFORMS)[number];

export const CAPSULE_STATUSES = [
  "in_progress",
  "blocked",
  "ready_for_review",
  "paused",
  "completed",
] as const;

export type CapsuleStatus = (typeof CAPSULE_STATUSES)[number];

export const completedWorkItemSchema = z.object({
  item: z.string().min(1),
  verified: z.boolean().default(false),
  evidence: z.string().optional().default(""),
});

export const fileChangeSchema = z.object({
  path: z.string().min(1),
  change: z.string().default(""),
  verified: z.boolean().default(false),
});

export const commandEntrySchema = z.object({
  command: z.string().min(1),
  result: z.string().default(""),
  status: z.enum(["passed", "failed", "unverified"]).default("unverified"),
});

export const errorEntrySchema = z.object({
  error: z.string().min(1),
  attemptedFix: z.string().default(""),
  resolved: z.boolean().default(false),
});

export const decisionEntrySchema = z.object({
  id: z.string().min(1),
  summary: z.string().min(1),
  rationale: z.string().default(""),
  status: z.enum(["authoritative", "superseded", "proposed"]).default("authoritative"),
  sourceAi: z.string().default("ChatGPT"),
  supersededBy: z.string().optional(),
  timestamp: z.string().default(() => new Date().toISOString().slice(0, 10)),
});

export const riskEntrySchema = z.object({
  risk: z.string().min(1),
  mitigation: z.string().optional().default(""),
  severity: z.enum(["low", "medium", "high"]).default("medium"),
});

export const pendingTaskSchema = z.object({
  task: z.string().min(1),
  priority: z.enum(["high", "medium", "low"]).default("medium"),
  kind: z.enum(["fact", "assumption", "proposed"]).default("fact"),
});

export const capsuleContentSchema = z.object({
  capsuleId: z.string().default("capsule-001"),
  projectName: z.string().min(1, "Project name is required"),
  version: z.string().default("0.1.0"),
  createdAt: z.string().default(() => new Date().toISOString().slice(0, 10)),
  sourceAi: z.enum(AI_PLATFORMS).default("ChatGPT"),
  status: z.enum(CAPSULE_STATUSES).default("in_progress"),
  capsuleVersion: z.string().default("1.0"),
  parentCapsuleId: z.string().nullable().optional(),
  captureMethod: z
    .enum([
      "manual",
      "extension_manual",
      "extension_limit_detected",
      "extension_sync",
      "checkpoint",
      "imported",
    ])
    .default("manual"),
  systemInstructions: z
    .string()
    .default(
      "You are continuing an existing project.\nDo not restart the project or repeat completed work.\nRead this capsule carefully before making changes.\nPreserve existing architecture and user requirements.\nNever assume an unverified feature is implemented."
    ),
  projectOverview: z
    .object({
      name: z.string().default(""),
      platform: z.string().default(""),
      type: z.string().default(""),
      mainObjective: z.string().default(""),
    })
    .default({ name: "", platform: "", type: "", mainObjective: "" }),
  nonNegotiableRules: z.array(z.string()).default([]),
  currentState: z
    .object({
      version: z.string().default("0.1.0"),
      statusSummary: z.string().default(""),
      implementationState: z.string().default("In progress"),
      productionApproval: z.string().default("Not granted"),
      whatWorks: z.array(z.string()).default([]),
      whatDoesNotWork: z.array(z.string()).default([]),
    })
    .default({
      version: "0.1.0",
      statusSummary: "",
      implementationState: "In progress",
      productionApproval: "Not granted",
      whatWorks: [],
      whatDoesNotWork: [],
    }),
  completedWork: z.array(completedWorkItemSchema).default([]),
  architecture: z
    .object({
      summary: z.string().default(""),
      filesModified: z.array(fileChangeSchema).default([]),
    })
    .default({ summary: "", filesModified: [] }),
  commandsAndVerification: z.array(commandEntrySchema).default([]),
  errorsAndFixes: z.array(errorEntrySchema).default([]),
  decisions: z.array(decisionEntrySchema).default([]),
  knownRisks: z.array(riskEntrySchema).default([]),
  pendingWork: z.array(pendingTaskSchema).default([]),
  assumptions: z.array(z.string()).default([]),
  nextAction: z.string().default(""),
  instructionsToNextAi: z
    .array(z.string())
    .default([
      "First acknowledge the project state.",
      "Identify the next implementation step.",
      "Ask before changing the agreed architecture.",
      "Do not repeat completed tasks.",
      "Do not invent test results.",
    ]),
});

export type CapsuleContent = z.infer<typeof capsuleContentSchema>;

export interface HealthCheckReport {
  score: number;
  grade: "ready" | "needs_review" | "incomplete";
  checks: Array<{
    id: string;
    label: string;
    passed: boolean;
    severity: "info" | "warning" | "critical";
    detail: string;
  }>;
  secretFindings: SecretFinding[];
  injectionWarnings: InjectionWarning[];
}

export interface SecretFinding {
  type: string;
  preview: string;
  section: string;
}

export interface InjectionWarning {
  pattern: string;
  excerpt: string;
  severity: "warning" | "high";
}

export function createEmptyCapsule(projectName = "Untitled Project"): CapsuleContent {
  const today = new Date().toISOString().slice(0, 10);
  return capsuleContentSchema.parse({
    capsuleId: `cap-${Date.now().toString(36)}`,
    projectName,
    version: "0.1.0",
    createdAt: today,
    sourceAi: "ChatGPT",
    status: "in_progress",
    capsuleVersion: "1.0",
    projectOverview: {
      name: projectName,
      platform: "",
      type: "",
      mainObjective: "",
    },
    currentState: {
      version: "0.1.0",
      statusSummary: "",
      implementationState: "Not started",
      productionApproval: "Not granted",
      whatWorks: [],
      whatDoesNotWork: [],
    },
  });
}
