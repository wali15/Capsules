"use client";

import type { CapsuleContent } from "@/lib/capsule/types";

interface ConflictModalProps {
  localContent: CapsuleContent;
  serverContent: CapsuleContent;
  onKeepLocal: () => void;
  onKeepServer: () => void;
  onMerge: () => void;
  onClose: () => void;
}

export function ConflictModal({
  localContent,
  serverContent,
  onKeepLocal,
  onKeepServer,
  onMerge,
  onClose,
}: ConflictModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full p-5 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Capsule Version Conflict</h3>
            <p className="text-xs text-slate-500">
              A newer authoritative version exists on the server. Choose how to reconcile without losing work.
            </p>
          </div>
          <button onClick={onClose} className="text-xs text-slate-500 hover:text-slate-900">
            Close
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="border border-slate-200 rounded-lg p-3 space-y-2 bg-slate-50">
            <div className="font-semibold text-slate-900">
              Local Version (v{localContent.version} · {localContent.sourceAi})
            </div>
            <div>
              <span className="text-slate-500">Decisions:</span> {localContent.decisions.length}
            </div>
            <div>
              <span className="text-slate-500">Completed:</span> {localContent.completedWork.length}
            </div>
            <div>
              <span className="text-slate-500">Pending:</span> {localContent.pendingWork.length}
            </div>
            <div>
              <span className="text-slate-500">Objective:</span>{" "}
              {localContent.projectOverview?.mainObjective || "—"}
            </div>
          </div>

          <div className="border border-teal-200 rounded-lg p-3 space-y-2 bg-teal-50/40">
            <div className="font-semibold text-teal-900">
              Server Authoritative (v{serverContent.version} · {serverContent.sourceAi})
            </div>
            <div>
              <span className="text-slate-500">Decisions:</span> {serverContent.decisions.length}
            </div>
            <div>
              <span className="text-slate-500">Completed:</span> {serverContent.completedWork.length}
            </div>
            <div>
              <span className="text-slate-500">Pending:</span> {serverContent.pendingWork.length}
            </div>
            <div>
              <span className="text-slate-500">Objective:</span>{" "}
              {serverContent.projectOverview?.mainObjective || "—"}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            onClick={onKeepServer}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Keep Server
          </button>
          <button
            onClick={onKeepLocal}
            className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-xs font-medium text-amber-800 hover:bg-amber-100"
          >
            Keep Local
          </button>
          <button
            onClick={onMerge}
            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
          >
            Cumulative Merge (Recommended)
          </button>
        </div>
      </div>
    </div>
  );
}
