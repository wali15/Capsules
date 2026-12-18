import { z } from "zod";
import { AI_PLATFORMS } from "@/lib/capsule/types";

export const MEASUREMENT_TYPES = ["measured", "estimated"] as const;

export const usageEventInputSchema = z.object({
  platform: z.enum(AI_PLATFORMS),
  model: z.string().max(80).default("unknown"),
  messageCount: z.number().int().min(0).default(0),
  estimatedTokens: z.number().int().min(0).default(0),
  contextWindowLimit: z.number().int().min(1000).default(128000),
  measurementType: z.enum(MEASUREMENT_TYPES).default("estimated"),
  limitReached: z.boolean().default(false),
  resetAt: z.string().optional().default(""),
});

export type UsageEventInput = z.infer<typeof usageEventInputSchema>;

export function estimateTokensFromTurns(
  turns: Array<{ role: string; content: string }>
): { messageCount: number; estimatedTokens: number; measurementType: "estimated" } {
  let totalChars = 0;
  for (const turn of turns) {
    totalChars += (turn.content || "").length;
  }
  return {
    messageCount: turns.length,
    estimatedTokens: Math.ceil(totalChars / 4),
    measurementType: "estimated",
  };
}

export function computeContextUtilization(estimatedTokens: number, contextWindowLimit: number): number {
  if (contextWindowLimit <= 0) return 0;
  return Math.min(100, Math.round((estimatedTokens / contextWindowLimit) * 100));
}
