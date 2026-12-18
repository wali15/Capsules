import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db, ensureDbReady } from "./index";
import { continuationLogs, users } from "./schema";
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
        name: "Demo Engineer",
        passwordHash: hashPassword("capsule-demo-123"),
        createdAt: new Date().toISOString(),
      });
    }
  }

  const haven001 = capsuleContentSchema.parse({
    capsuleId: "haven-001",
    projectName: "Haven WordPress Plugin",
    version: "0.3.7",
    createdAt: "2026-12-11",
    sourceAi: "ChatGPT",
    status: "in_progress",
    capsuleVersion: "1.0",
    captureMethod: "extension_limit_detected",
    projectOverview: {
      name: "Haven",
      platform: "WordPress",
      type: "Custom page builder plugin",
      mainObjective: "Build a secure, lightweight, professional WordPress page builder.",
    },
    nonNegotiableRules: [
      "Security first.",
      "No copied proprietary competitor code.",
      "No unnecessary dependencies.",
      "No breaking existing functionality.",
      "Preserve backward compatibility.",
      "Test changes before declaring completion.",
    ],
    currentState: {
      version: "0.3.7",
      statusSummary: "Specified and planned.",
      implementationState: "Not started.",
      productionApproval: "Not granted.",
      whatWorks: [
        "Existing _haven_document and _haven_revision save path works.",
        "Stale save token reliably returns HTTP 409.",
      ],
      whatDoesNotWork: [
        "Private server-side draft recovery is not yet implemented.",
      ],
    },
    completedWork: [
      { item: "0.3.4: Layout testing.", verified: true, evidence: "Manual layout regression suite" },
      { item: "0.3.5: Submission security improvements.", verified: true, evidence: "Nonce + capability checks verified" },
      { item: "0.3.6: Additional submission guards.", verified: true, evidence: "Sanitization unit assertions" },
    ],
    architecture: {
      summary:
        "Existing editor save path uses _haven_document and _haven_revision post meta. Revision history stores up to 10 saved copies; stale save token returns HTTP 409.",
      filesModified: [
        { path: "includes/editor/save-handler.php", change: "Added stale token HTTP 409 guard", verified: true },
        { path: "docs/safe-history-spec.md", change: "Authored safe-history specification", verified: true },
      ],
    },
    commandsAndVerification: [
      { command: "composer test", result: "42 assertions passed", status: "passed" },
      { command: "wp plugin check haven", result: "0 critical errors", status: "passed" },
    ],
    errorsAndFixes: [
      {
        error: "Concurrent tab save overwrote newer revision meta",
        attemptedFix: "Introduced optimistic revision token check returning HTTP 409",
        resolved: true,
      },
    ],
    decisions: [
      {
        id: "dec-1",
        summary: "Private server draft approach selected; no live autosave.",
        rationale: "Avoids race conditions and excessive DB writes on shared WordPress hosts.",
        status: "authoritative",
        sourceAi: "ChatGPT",
        timestamp: "2026-12-11",
      },
      {
        id: "dec-2",
        summary: "Drafts are user-specific and existing save path must remain unchanged.",
        rationale: "Preserves backward compatibility with v0.3.6 revisions.",
        status: "authoritative",
        sourceAi: "ChatGPT",
        timestamp: "2026-12-11",
      },
    ],
    knownRisks: [
      {
        risk: "Later same-priority filters may bypass certain submission protections.",
        mitigation: "Audit hook priorities and enforce final validation inside persistence layer.",
        severity: "medium",
      },
      {
        risk: "Direct SQL operations can bypass WordPress-level guards.",
        mitigation: "Use prepared WPDB helpers and capability checks before DB writes.",
        severity: "high",
      },
    ],
    pendingWork: [
      { task: "Implement safe history.", priority: "high", kind: "fact" },
      { task: "Add undo/redo.", priority: "medium", kind: "fact" },
      { task: "Add private server-side drafts.", priority: "high", kind: "fact" },
      { task: "Add recovery notification.", priority: "medium", kind: "fact" },
      { task: "Test stale draft handling.", priority: "high", kind: "fact" },
    ],
    assumptions: ["Safe-history specification in docs/safe-history-spec.md matches current plugin hooks."],
    nextAction:
      "Read the existing safe-history specification and implementation plan. Inspect the current codebase before editing. Do not implement anything until the existing architecture has been verified.",
  });

  const saved = await createCapsuleRecord({
    userId,
    content: haven001,
    setAsAuthoritative: true,
    eventNotes: "ChatGPT free-tier quota limit reached mid-sprint; exported authoritative capsule.",
  });

  await db.insert(continuationLogs).values({
    id: `log_${crypto.randomUUID().slice(0, 12)}`,
    userId,
    projectId: saved.projectId,
    capsuleId: saved.id,
    fromAi: "ChatGPT",
    toAi: "Claude",
    eventType: "exported",
    notes: "Prepared continuation prompt for Claude to inspect docs/safe-history-spec.md.",
    createdAt: new Date().toISOString(),
  });

  const existingUser = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  return { user: existingUser[0], capsule: saved };
}

if (require.main === module) {
  seedDemoWorkspaceIfEmpty()
    .then((res) => {
      console.log("Seeded demo workspace:", res.user?.email, res.capsule.capsuleCode);
      process.exit(0);
    })
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    });
}
