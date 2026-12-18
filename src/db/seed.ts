import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db, ensureDbReady } from "./index";
import { users } from "./schema";
import { hashPassword } from "../lib/auth";
import { createCapsuleRecord } from "../lib/capsule/service";
import { capsuleContentSchema } from "../lib/capsule/types";

export async function seedDemoWorkspaceIfEmpty(targetUserId?: string) {
  await ensureDbReady();

  let userId = targetUserId;
  if (!userId) {
    const existingUsers = await db.select().from(users).limit(1);
    if (existingUsers[0]) {
      userId = existingUsers[0].id;
    } else {
      userId = `usr_${crypto.randomUUID().slice(0, 12)}`;
      await db.insert(users).values({
        id: userId,
        email: "demo@capsules.local",
        name: "Demo User",
        passwordHash: hashPassword("CapsuleDemo!2026"),
        createdAt: new Date().toISOString(),
      });
    }
  }

  const demo001 = capsuleContentSchema.parse({
    capsuleId: "demo-001",
    projectName: "Hello World",
    version: "0.1.0",
    createdAt: new Date().toISOString().slice(0, 10),
    sourceAi: "ChatGPT",
    status: "in_progress",
    capsuleVersion: "1.0",
    captureMethod: "manual",
    projectOverview: {
      name: "Hello World",
      platform: "Universal",
      type: "Demo Capsule",
      mainObjective: "Hello World!",
    },
    currentState: {
      version: "0.1.0",
      statusSummary: "Hello World!",
      implementationState: "Ready",
      productionApproval: "Not required",
      whatWorks: ["Hello World!"],
    },
    nextStep: {
      immediateNextAction: "Continue working with this capsule on any AI platform.",
    },
  });

  await createCapsuleRecord({
    userId,
    content: demo001,
    setAsAuthoritative: true,
    eventNotes: "Seeded Hello World demo capsule",
  });

  const userRow = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  return { user: userRow[0] ?? null };
}
