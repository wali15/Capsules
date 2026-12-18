import crypto from "node:crypto";
import type { LoadedGitHubSkill } from "./github-registry";

const DEFAULT_TTL_MS = 30 * 60 * 1000;

export interface EphemeralSkillSession {
  sessionId: string;
  userId: string;
  skill: LoadedGitHubSkill;
  createdAt: number;
  expiresAt: number;
}

const globalForEphemeral = globalThis as unknown as {
  ephemeralSkillSessions?: Map<string, EphemeralSkillSession>;
};

const sessionStore =
  globalForEphemeral.ephemeralSkillSessions ?? new Map<string, EphemeralSkillSession>();
if (process.env.NODE_ENV !== "production") {
  globalForEphemeral.ephemeralSkillSessions = sessionStore;
}

export function purgeExpiredSkillSessions(now = Date.now()): number {
  let removed = 0;
  for (const [id, entry] of sessionStore.entries()) {
    if (entry.expiresAt <= now) {
      sessionStore.delete(id);
      removed += 1;
    }
  }
  return removed;
}

export function createEphemeralSkillSession(
  userId: string,
  skill: LoadedGitHubSkill,
  ttlMs = DEFAULT_TTL_MS,
  now = Date.now()
): EphemeralSkillSession {
  purgeExpiredSkillSessions(now);
  const sessionId = `sksess_${crypto.randomUUID()}`;
  const entry: EphemeralSkillSession = {
    sessionId,
    userId,
    skill,
    createdAt: now,
    expiresAt: now + ttlMs,
  };
  sessionStore.set(sessionId, entry);
  return entry;
}

export function getEphemeralSkillSession(
  sessionId: string,
  userId: string,
  now = Date.now()
): EphemeralSkillSession | null {
  purgeExpiredSkillSessions(now);
  const entry = sessionStore.get(sessionId);
  if (!entry || entry.userId !== userId) return null;
  return entry;
}

export function terminateEphemeralSkillSession(sessionId: string, userId: string): boolean {
  const entry = sessionStore.get(sessionId);
  if (!entry || entry.userId !== userId) return false;
  return sessionStore.delete(sessionId);
}
