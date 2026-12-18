import type { CapsuleContent } from "./types";

/**
 * Cumulative, non-blind capsule merge:
 * Preserves superseded decisions while promoting newer authoritative decisions,
 * keeps verified work intact, and merges files, errors, and pending work.
 */
export function mergeCapsules(base: CapsuleContent, incoming: CapsuleContent): CapsuleContent {
  const mergedDecisions = [...base.decisions];

  for (const incDec of incoming.decisions) {
    const existingIdx = mergedDecisions.findIndex(
      (d) =>
        d.summary.toLowerCase() === incDec.summary.toLowerCase() ||
        (d.id === incDec.id && d.status === "authoritative" && incDec.status === "authoritative")
    );
    if (existingIdx >= 0) {
      const prev = mergedDecisions[existingIdx];
      if (prev.summary !== incDec.summary || prev.rationale !== incDec.rationale) {
        mergedDecisions[existingIdx] = {
          ...prev,
          status: "superseded",
          supersededBy: incDec.id,
        };
        mergedDecisions.push(incDec);
      }
    } else {
      mergedDecisions.push(incDec);
    }
  }

  const completedMap = new Map(
    base.completedWork.map((w) => [w.item.toLowerCase(), w])
  );
  for (const w of incoming.completedWork) {
    const prev = completedMap.get(w.item.toLowerCase());
    if (!prev) {
      completedMap.set(w.item.toLowerCase(), w);
    } else if (!prev.verified && w.verified) {
      completedMap.set(w.item.toLowerCase(), w);
    }
  }

  const fileMap = new Map(
    base.architecture.filesModified.map((f) => [f.path, f])
  );
  for (const f of incoming.architecture.filesModified) {
    fileMap.set(f.path, f);
  }

  const pendingMap = new Map(
    base.pendingWork.map((p) => [p.task.toLowerCase(), p])
  );
  for (const p of incoming.pendingWork) {
    pendingMap.set(p.task.toLowerCase(), p);
  }

  const dedupStrings = (a: string[], b: string[]) => Array.from(new Set([...a, ...b]));

  return {
    ...incoming,
    capsuleId: `cap-${Date.now().toString(36)}`,
    parentCapsuleId: base.capsuleId,
    nonNegotiableRules: dedupStrings(base.nonNegotiableRules, incoming.nonNegotiableRules),
    completedWork: Array.from(completedMap.values()),
    architecture: {
      summary: [base.architecture.summary, incoming.architecture.summary].filter(Boolean).join("\n\n"),
      filesModified: Array.from(fileMap.values()),
    },
    commandsAndVerification: [...base.commandsAndVerification, ...incoming.commandsAndVerification],
    errorsAndFixes: [...base.errorsAndFixes, ...incoming.errorsAndFixes],
    decisions: mergedDecisions,
    knownRisks: [...base.knownRisks, ...incoming.knownRisks],
    pendingWork: Array.from(pendingMap.values()),
    assumptions: dedupStrings(base.assumptions, incoming.assumptions),
    nextAction: incoming.nextAction || base.nextAction,
    instructionsToNextAi: dedupStrings(base.instructionsToNextAi, incoming.instructionsToNextAi),
  };
}
