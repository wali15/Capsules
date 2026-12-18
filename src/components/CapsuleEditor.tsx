"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  GitBranch,
  History,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  AI_PLATFORMS,
  CAPSULE_STATUSES,
  type AiPlatform,
  type CapsuleContent,
} from "@/lib/capsule/types";
import {
  buildResumePrompt,
  buildSuggestedFilename,
  serializeCapsuleToMarkdown,
} from "@/lib/capsule/markdown";
import { computeContextHealth, redactCapsuleSecrets } from "@/lib/capsule/security";

export interface VersionSummary {
  id: string;
  capsuleCode: string;
  version: string;
  sourceAi: string;
  status: string;
  isAuthoritative: boolean;
  healthScore: number;
  createdAt: string;
}

export interface ContinuationLogRow {
  id: string;
  fromAi: string;
  toAi: string;
  eventType: string;
  notes: string;
  createdAt: string;
}

interface CapsuleEditorProps {
  recordId?: string;
  initialContent: CapsuleContent;
  isAuthoritative?: boolean;
  versions?: VersionSummary[];
  logs?: ContinuationLogRow[];
  onBack: () => void;
  onSelectVersion?: (id: string) => void;
  onSaved: (savedId: string) => void;
  onDeleted?: () => void;
}

export function CapsuleEditor({
  recordId,
  initialContent,
  isAuthoritative = true,
  versions = [],
  logs = [],
  onBack,
  onSelectVersion,
  onSaved,
  onDeleted,
}: CapsuleEditorProps) {
  const [content, setContent] = useState<CapsuleContent>(initialContent);
  const [activeTab, setActiveTab] = useState<"editor" | "markdown" | "health" | "lineage">(
    "editor"
  );
  const [targetAi, setTargetAi] = useState<AiPlatform | "Generic">("Claude");
  const [saving, setSaving] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [conflictLatestId, setConflictLatestId] = useState<string | null>(null);

  const markdown = useMemo(() => serializeCapsuleToMarkdown(content), [content]);
  const health = useMemo(() => computeContextHealth(content), [content]);
  const filename = useMemo(() => buildSuggestedFilename(content), [content]);

  function flashCopy(label: string) {
    setCopiedMsg(label);
    setTimeout(() => setCopiedMsg(""), 2200);
  }

  async function copyMarkdown() {
    await navigator.clipboard.writeText(markdown);
    flashCopy("Copied Markdown");
  }

  async function copyResumePrompt() {
    const prompt = buildResumePrompt(content, targetAi);
    await navigator.clipboard.writeText(prompt);
    if (recordId) {
      await fetch(`/api/capsules/${recordId}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toAi: targetAi,
          eventType: "exported",
          notes: `Copied resume prompt for ${targetAi}`,
        }),
      }).catch(() => {});
    }
    flashCopy(`Copied ${targetAi} prompt`);
  }

  function downloadMarkdown() {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadJson() {
    const blob = new Blob([JSON.stringify(content, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename.replace(/\.md$/, ".json");
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleRedactSecrets() {
    const res = redactCapsuleSecrets(content);
    setContent(res.capsule);
    setStatusMsg(
      res.redactedCount > 0
        ? `Redacted ${res.redactedCount} secret pattern(s) locally.`
        : "No secret patterns required redaction."
    );
  }

  async function saveExistingOrNew(asNewCheckpoint = false, forceOverwrite = false) {
    setErrorMsg("");
    setStatusMsg("");
    setConflictLatestId(null);
    setSaving(true);
    try {
      if (recordId && !asNewCheckpoint) {
        const res = await fetch(`/api/capsules/${recordId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content,
            redactSecrets: true,
            expectedAuthoritativeId: isAuthoritative ? recordId : undefined,
            force: forceOverwrite,
          }),
        });
        const data = await res.json();
        if (res.status === 409) {
          setConflictLatestId(data.latestAuthoritativeId || null);
          throw new Error(data.error || "Newer authoritative capsule exists.");
        }
        if (!res.ok) throw new Error(data.error || "Save failed");
        setContent(data.content);
        setStatusMsg(
          data.redactedCount > 0
            ? `Saved (${data.redactedCount} secret pattern(s) automatically redacted).`
            : "Saved capsule changes."
        );
        onSaved(recordId);
      } else {
        const nextPayload: CapsuleContent = asNewCheckpoint
          ? {
              ...content,
              capsuleId: "",
              parentCapsuleId: content.capsuleId,
              createdAt: new Date().toISOString().slice(0, 10),
              captureMethod: "checkpoint",
            }
          : content;

        const res = await fetch("/api/capsules", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: nextPayload,
            redactSecrets: true,
            setAsAuthoritative: true,
            eventNotes: asNewCheckpoint
              ? `Checkpoint branched from ${content.capsuleId}`
              : "Created via structured capsule builder",
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Create failed");
        setStatusMsg(`Saved new capsule ${data.capsuleCode}.`);
        onSaved(data.id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save capsule");
    } finally {
      setSaving(false);
    }
  }

  async function markAuthoritative() {
    if (!recordId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/capsules/${recordId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setAsAuthoritative: true }),
      });
      if (res.ok) {
        setStatusMsg("Marked this version as authoritative for the project.");
        onSaved(recordId);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!recordId || !onDeleted) return;
    if (!window.confirm(`Permanently delete capsule ${content.capsuleId}?`)) return;
    await fetch(`/api/capsules/${recordId}`, { method: "DELETE" });
    onDeleted();
  }

  return (
    <div className="space-y-4">
      {/* Top Action Header */}
      <div className="border border-slate-200 bg-white rounded-md p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 px-2.5 py-1.5 rounded cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Library
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold text-slate-900">
                  {content.projectName || "Untitled Project"}
                </h1>
                <span className="font-mono text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200">
                  {content.capsuleId || "new"}
                </span>
                <span className="font-mono text-xs text-slate-600">v{content.version}</span>
                {recordId && isAuthoritative && (
                  <span className="text-[11px] font-medium bg-teal-50 text-teal-800 border border-teal-200 px-2 py-0.5 rounded">
                    Authoritative
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 font-mono mt-0.5">{filename}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center border border-slate-200 rounded overflow-hidden">
              <select
                value={targetAi}
                onChange={(e) => setTargetAi(e.target.value as AiPlatform | "Generic")}
                className="text-xs bg-slate-50 px-2.5 py-1.5 border-r border-slate-200 text-slate-700 focus:outline-none"
                aria-label="Target AI platform"
              >
                <option value="Claude">Resume in Claude</option>
                <option value="ChatGPT">Resume in ChatGPT</option>
                <option value="Gemini">Resume in Gemini</option>
                <option value="Grok">Resume in Grok</option>
                <option value="Generic">Generic Prompt</option>
              </select>
              <button
                type="button"
                onClick={copyResumePrompt}
                className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium px-3 py-1.5 cursor-pointer"
              >
                {copiedMsg ? <Check className="w-3.5 h-3.5 text-teal-700" /> : <Sparkles className="w-3.5 h-3.5 text-teal-700" />}
                {copiedMsg || "Copy Resume Prompt"}
              </button>
            </div>

            <button
              type="button"
              onClick={downloadMarkdown}
              className="inline-flex items-center gap-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium px-3 py-1.5 rounded cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              .md
            </button>

            {recordId && (
              <button
                type="button"
                onClick={() => saveExistingOrNew(true)}
                disabled={saving}
                className="inline-flex items-center gap-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium px-3 py-1.5 rounded cursor-pointer disabled:opacity-50"
              >
                <GitBranch className="w-3.5 h-3.5" />
                New Checkpoint
              </button>
            )}

            <button
              type="button"
              onClick={() => saveExistingOrNew(false)}
              disabled={saving}
              className="inline-flex items-center gap-1.5 bg-teal-800 hover:bg-teal-900 text-white text-xs font-medium px-3.5 py-1.5 rounded cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "Saving..." : recordId ? "Save Changes" : "Save Capsule"}
            </button>

            {recordId && (
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex items-center gap-1 border border-slate-200 hover:border-rose-300 hover:text-rose-700 text-slate-500 text-xs px-2.5 py-1.5 rounded cursor-pointer"
                title="Delete capsule permanently"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Sub-tabs + Health indicator */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-2.5">
          <div className="flex items-center gap-4 text-xs">
            {(
              [
                ["editor", "Structured Sections"],
                ["markdown", "Markdown Preview"],
                ["health", `Health Check (${health.score}/100)`],
                ["lineage", `Lineage & Tracker (${versions.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`pb-1 font-medium cursor-pointer ${
                  activeTab === key
                    ? "text-slate-900 border-b-2 border-teal-800"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs">
            {health.secretFindings.length > 0 && (
              <button
                type="button"
                onClick={handleRedactSecrets}
                className="inline-flex items-center gap-1 text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                {health.secretFindings.length} secret(s) found — Redact now
              </button>
            )}
            <span
              className={`font-mono px-2 py-0.5 rounded border ${
                health.grade === "ready"
                  ? "bg-teal-50 text-teal-800 border-teal-200"
                  : health.grade === "needs_review"
                    ? "bg-amber-50 text-amber-800 border-amber-200"
                    : "bg-rose-50 text-rose-800 border-rose-200"
              }`}
            >
              Readiness: {health.score}%
            </span>
          </div>
        </div>

        {errorMsg && (
          <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <span>{errorMsg}</span>
            {conflictLatestId && (
              <div className="flex items-center gap-2">
                {onSelectVersion && (
                  <button
                    type="button"
                    onClick={() => onSelectVersion(conflictLatestId)}
                    className="bg-white border border-rose-300 text-rose-800 px-2.5 py-1 rounded font-medium cursor-pointer"
                  >
                    Load Latest Authoritative
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => saveExistingOrNew(false, true)}
                  className="bg-rose-700 text-white px-2.5 py-1 rounded font-medium cursor-pointer"
                >
                  Force Save Anyway
                </button>
              </div>
            )}
          </div>
        )}
        {statusMsg && (
          <div className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded px-3 py-2">
            {statusMsg}
          </div>
        )}
      </div>

      {/* TAB 1: STRUCTURED EDITOR */}
      {activeTab === "editor" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Metadata & Project Overview */}
          <div className="border border-slate-200 bg-white rounded-md p-4 space-y-3">
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-500">
              1–2. Metadata & Project Overview
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Project Name</label>
                <input
                  value={content.projectName}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      projectName: e.target.value,
                      projectOverview: { ...content.projectOverview, name: e.target.value },
                    })
                  }
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Version</label>
                <input
                  value={content.version}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      version: e.target.value,
                      currentState: { ...content.currentState, version: e.target.value },
                    })
                  }
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Source AI</label>
                <select
                  value={content.sourceAi}
                  onChange={(e) =>
                    setContent({ ...content, sourceAi: e.target.value as AiPlatform })
                  }
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm bg-white"
                >
                  {AI_PLATFORMS.map((ai) => (
                    <option key={ai} value={ai}>
                      {ai}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                <select
                  value={content.status}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      status: e.target.value as CapsuleContent["status"],
                    })
                  }
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm bg-white"
                >
                  {CAPSULE_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Platform</label>
                <input
                  value={content.projectOverview.platform}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      projectOverview: { ...content.projectOverview, platform: e.target.value },
                    })
                  }
                  placeholder="WordPress / Next.js / Python"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
                <input
                  value={content.projectOverview.type}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      projectOverview: { ...content.projectOverview, type: e.target.value },
                    })
                  }
                  placeholder="Custom plugin / SaaS API"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Main Objective</label>
              <textarea
                rows={2}
                value={content.projectOverview.mainObjective}
                onChange={(e) =>
                  setContent({
                    ...content,
                    projectOverview: { ...content.projectOverview, mainObjective: e.target.value },
                  })
                }
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
              />
            </div>
          </div>

          {/* Next Action & Current State */}
          <div className="border border-slate-200 bg-white rounded-md p-4 space-y-3">
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-500">
              4 & 12. Current State & Next Action
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Exact Next Action (for next AI)
              </label>
              <textarea
                rows={3}
                value={content.nextAction}
                onChange={(e) => setContent({ ...content, nextAction: e.target.value })}
                placeholder="Inspect docs/safe-history-spec.md before editing..."
                className="w-full border border-teal-700/40 bg-teal-50/20 rounded px-2.5 py-1.5 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Implementation State
                </label>
                <input
                  value={content.currentState.implementationState}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      currentState: {
                        ...content.currentState,
                        implementationState: e.target.value,
                      },
                    })
                  }
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Production Approval
                </label>
                <input
                  value={content.currentState.productionApproval}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      currentState: {
                        ...content.currentState,
                        productionApproval: e.target.value,
                      },
                    })
                  }
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Status Summary
              </label>
              <input
                value={content.currentState.statusSummary}
                onChange={(e) =>
                  setContent({
                    ...content,
                    currentState: { ...content.currentState, statusSummary: e.target.value },
                  })
                }
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
              />
            </div>
          </div>

          {/* Non-Negotiable Rules */}
          <div className="border border-slate-200 bg-white rounded-md p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono uppercase tracking-wider text-slate-500">
                3. Non-Negotiable Rules
              </h2>
              <button
                type="button"
                onClick={() =>
                  setContent({
                    ...content,
                    nonNegotiableRules: [...content.nonNegotiableRules, ""],
                  })
                }
                className="inline-flex items-center gap-1 text-xs text-teal-800 hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add rule
              </button>
            </div>
            <div className="space-y-2">
              {content.nonNegotiableRules.length === 0 && (
                <p className="text-xs text-slate-400">No constraints added yet.</p>
              )}
              {content.nonNegotiableRules.map((rule, idx) => (
                <div key={idx} className="flex gap-2">
                  <input
                    value={rule}
                    onChange={(e) => {
                      const next = [...content.nonNegotiableRules];
                      next[idx] = e.target.value;
                      setContent({ ...content, nonNegotiableRules: next });
                    }}
                    className="flex-1 border border-slate-300 rounded px-2.5 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setContent({
                        ...content,
                        nonNegotiableRules: content.nonNegotiableRules.filter((_, i) => i !== idx),
                      })
                    }
                    className="text-slate-400 hover:text-rose-600 px-1.5 cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Completed Work (Verified vs Unverified) */}
          <div className="border border-slate-200 bg-white rounded-md p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono uppercase tracking-wider text-slate-500">
                5. Completed Work (Verified vs Unverified)
              </h2>
              <button
                type="button"
                onClick={() =>
                  setContent({
                    ...content,
                    completedWork: [
                      ...content.completedWork,
                      { item: "", verified: false, evidence: "" },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 text-xs text-teal-800 hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add item
              </button>
            </div>
            <div className="space-y-2">
              {content.completedWork.map((work, idx) => (
                <div key={idx} className="border border-slate-200 rounded p-2.5 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <input
                      value={work.item}
                      placeholder="Feature or task completed"
                      onChange={(e) => {
                        const next = [...content.completedWork];
                        next[idx] = { ...next[idx], item: e.target.value };
                        setContent({ ...content, completedWork: next });
                      }}
                      className="flex-1 border border-slate-300 rounded px-2 py-1 text-xs"
                    />
                    <label className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={work.verified}
                        onChange={(e) => {
                          const next = [...content.completedWork];
                          next[idx] = { ...next[idx], verified: e.target.checked };
                          setContent({ ...content, completedWork: next });
                        }}
                      />
                      Verified
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setContent({
                          ...content,
                          completedWork: content.completedWork.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-slate-400 hover:text-rose-600 px-1 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                  <input
                    value={work.evidence || ""}
                    placeholder="Verification evidence (test command, HTTP check, file path)"
                    onChange={(e) => {
                      const next = [...content.completedWork];
                      next[idx] = { ...next[idx], evidence: e.target.value };
                      setContent({ ...content, completedWork: next });
                    }}
                    className="w-full border border-slate-200 rounded px-2 py-1 text-[11px] font-mono text-slate-600"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Architecture & Files Modified */}
          <div className="border border-slate-200 bg-white rounded-md p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono uppercase tracking-wider text-slate-500">
                6. Architecture & Code Changes
              </h2>
              <button
                type="button"
                onClick={() =>
                  setContent({
                    ...content,
                    architecture: {
                      ...content.architecture,
                      filesModified: [
                        ...content.architecture.filesModified,
                        { path: "", change: "", verified: false },
                      ],
                    },
                  })
                }
                className="inline-flex items-center gap-1 text-xs text-teal-800 hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add file
              </button>
            </div>
            <textarea
              rows={2}
              value={content.architecture.summary}
              placeholder="Core architecture notes, save paths, contracts..."
              onChange={(e) =>
                setContent({
                  ...content,
                  architecture: { ...content.architecture, summary: e.target.value },
                })
              }
              className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
            />
            <div className="space-y-2">
              {content.architecture.filesModified.map((file, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    value={file.path}
                    placeholder="src/file.ts"
                    onChange={(e) => {
                      const next = [...content.architecture.filesModified];
                      next[idx] = { ...next[idx], path: e.target.value };
                      setContent({
                        ...content,
                        architecture: { ...content.architecture, filesModified: next },
                      });
                    }}
                    className="col-span-5 border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                  <input
                    value={file.change}
                    placeholder="What changed"
                    onChange={(e) => {
                      const next = [...content.architecture.filesModified];
                      next[idx] = { ...next[idx], change: e.target.value };
                      setContent({
                        ...content,
                        architecture: { ...content.architecture, filesModified: next },
                      });
                    }}
                    className="col-span-5 border border-slate-300 rounded px-2 py-1 text-xs"
                  />
                  <label className="col-span-1 inline-flex items-center justify-center" title="Verified">
                    <input
                      type="checkbox"
                      checked={file.verified}
                      onChange={(e) => {
                        const next = [...content.architecture.filesModified];
                        next[idx] = { ...next[idx], verified: e.target.checked };
                        setContent({
                          ...content,
                          architecture: { ...content.architecture, filesModified: next },
                        });
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setContent({
                        ...content,
                        architecture: {
                          ...content.architecture,
                          filesModified: content.architecture.filesModified.filter(
                            (_, i) => i !== idx
                          ),
                        },
                      })
                    }
                    className="col-span-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Commands & Errors */}
          <div className="border border-slate-200 bg-white rounded-md p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono uppercase tracking-wider text-slate-500">
                7–8. Commands & Errors
              </h2>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setContent({
                      ...content,
                      commandsAndVerification: [
                        ...content.commandsAndVerification,
                        { command: "", result: "", status: "passed" },
                      ],
                    })
                  }
                  className="text-xs text-teal-800 hover:underline cursor-pointer"
                >
                  + Command
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setContent({
                      ...content,
                      errorsAndFixes: [
                        ...content.errorsAndFixes,
                        { error: "", attemptedFix: "", resolved: false },
                      ],
                    })
                  }
                  className="text-xs text-amber-700 hover:underline cursor-pointer"
                >
                  + Error
                </button>
              </div>
            </div>
            <div className="space-y-2">
              {content.commandsAndVerification.map((cmd, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                  <input
                    value={cmd.command}
                    placeholder="npm test"
                    onChange={(e) => {
                      const next = [...content.commandsAndVerification];
                      next[idx] = { ...next[idx], command: e.target.value };
                      setContent({ ...content, commandsAndVerification: next });
                    }}
                    className="col-span-5 border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                  <input
                    value={cmd.result}
                    placeholder="Result"
                    onChange={(e) => {
                      const next = [...content.commandsAndVerification];
                      next[idx] = { ...next[idx], result: e.target.value };
                      setContent({ ...content, commandsAndVerification: next });
                    }}
                    className="col-span-4 border border-slate-300 rounded px-2 py-1 text-xs"
                  />
                  <select
                    value={cmd.status}
                    onChange={(e) => {
                      const next = [...content.commandsAndVerification];
                      next[idx] = {
                        ...next[idx],
                        status: e.target.value as "passed" | "failed" | "unverified",
                      };
                      setContent({ ...content, commandsAndVerification: next });
                    }}
                    className="col-span-2 border border-slate-300 rounded px-1 py-1 text-[11px] bg-white"
                  >
                    <option value="passed">passed</option>
                    <option value="failed">failed</option>
                    <option value="unverified">unverified</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      setContent({
                        ...content,
                        commandsAndVerification: content.commandsAndVerification.filter(
                          (_, i) => i !== idx
                        ),
                      })
                    }
                    className="col-span-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              ))}
              {content.errorsAndFixes.map((err, idx) => (
                <div key={idx} className="border border-amber-200 bg-amber-50/40 rounded p-2 space-y-1">
                  <div className="flex gap-2 items-center">
                    <input
                      value={err.error}
                      placeholder="Exact error message"
                      onChange={(e) => {
                        const next = [...content.errorsAndFixes];
                        next[idx] = { ...next[idx], error: e.target.value };
                        setContent({ ...content, errorsAndFixes: next });
                      }}
                      className="flex-1 border border-slate-300 bg-white rounded px-2 py-1 text-xs font-mono"
                    />
                    <label className="text-[11px] inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={err.resolved}
                        onChange={(e) => {
                          const next = [...content.errorsAndFixes];
                          next[idx] = { ...next[idx], resolved: e.target.checked };
                          setContent({ ...content, errorsAndFixes: next });
                        }}
                      />
                      Resolved
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setContent({
                          ...content,
                          errorsAndFixes: content.errorsAndFixes.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                  <input
                    value={err.attemptedFix}
                    placeholder="Attempted fix or workaround"
                    onChange={(e) => {
                      const next = [...content.errorsAndFixes];
                      next[idx] = { ...next[idx], attemptedFix: e.target.value };
                      setContent({ ...content, errorsAndFixes: next });
                    }}
                    className="w-full border border-slate-200 bg-white rounded px-2 py-1 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Decisions & Known Risks */}
          <div className="border border-slate-200 bg-white rounded-md p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono uppercase tracking-wider text-slate-500">
                9–10. Decisions & Security Risks
              </h2>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setContent({
                      ...content,
                      decisions: [
                        ...content.decisions,
                        {
                          id: `dec-${content.decisions.length + 1}`,
                          summary: "",
                          rationale: "",
                          status: "authoritative",
                          sourceAi: content.sourceAi,
                          timestamp: new Date().toISOString().slice(0, 10),
                        },
                      ],
                    })
                  }
                  className="text-xs text-teal-800 hover:underline cursor-pointer"
                >
                  + Decision
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setContent({
                      ...content,
                      knownRisks: [
                        ...content.knownRisks,
                        { risk: "", mitigation: "", severity: "medium" },
                      ],
                    })
                  }
                  className="text-xs text-rose-700 hover:underline cursor-pointer"
                >
                  + Risk
                </button>
              </div>
            </div>
            <div className="space-y-2">
              {content.decisions.map((dec, idx) => (
                <div key={idx} className="border border-slate-200 rounded p-2.5 space-y-1.5">
                  <div className="flex gap-2 items-center">
                    <select
                      value={dec.status}
                      onChange={(e) => {
                        const next = [...content.decisions];
                        next[idx] = {
                          ...next[idx],
                          status: e.target.value as "authoritative" | "superseded" | "proposed",
                        };
                        setContent({ ...content, decisions: next });
                      }}
                      className="border border-slate-300 rounded px-1.5 py-1 text-[11px] font-mono bg-white"
                    >
                      <option value="authoritative">authoritative</option>
                      <option value="superseded">superseded</option>
                      <option value="proposed">proposed</option>
                    </select>
                    <input
                      value={dec.summary}
                      placeholder="Decision summary"
                      onChange={(e) => {
                        const next = [...content.decisions];
                        next[idx] = { ...next[idx], summary: e.target.value };
                        setContent({ ...content, decisions: next });
                      }}
                      className="flex-1 border border-slate-300 rounded px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setContent({
                          ...content,
                          decisions: content.decisions.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                  <input
                    value={dec.rationale}
                    placeholder="Why was this chosen?"
                    onChange={(e) => {
                      const next = [...content.decisions];
                      next[idx] = { ...next[idx], rationale: e.target.value };
                      setContent({ ...content, decisions: next });
                    }}
                    className="w-full border border-slate-200 rounded px-2 py-1 text-xs text-slate-600"
                  />
                </div>
              ))}
              {content.knownRisks.map((risk, idx) => (
                <div key={idx} className="border border-rose-200 bg-rose-50/30 rounded p-2 space-y-1">
                  <div className="flex gap-2 items-center">
                    <select
                      value={risk.severity}
                      onChange={(e) => {
                        const next = [...content.knownRisks];
                        next[idx] = {
                          ...next[idx],
                          severity: e.target.value as "low" | "medium" | "high",
                        };
                        setContent({ ...content, knownRisks: next });
                      }}
                      className="border border-slate-300 rounded px-1.5 py-1 text-[11px] font-mono bg-white"
                    >
                      <option value="high">high</option>
                      <option value="medium">medium</option>
                      <option value="low">low</option>
                    </select>
                    <input
                      value={risk.risk}
                      placeholder="Vulnerability or architectural risk"
                      onChange={(e) => {
                        const next = [...content.knownRisks];
                        next[idx] = { ...next[idx], risk: e.target.value };
                        setContent({ ...content, knownRisks: next });
                      }}
                      className="flex-1 border border-slate-300 bg-white rounded px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setContent({
                          ...content,
                          knownRisks: content.knownRisks.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                  <input
                    value={risk.mitigation || ""}
                    placeholder="Mitigation"
                    onChange={(e) => {
                      const next = [...content.knownRisks];
                      next[idx] = { ...next[idx], mitigation: e.target.value };
                      setContent({ ...content, knownRisks: next });
                    }}
                    className="w-full border border-slate-200 bg-white rounded px-2 py-1 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Pending Tasks & Instructions */}
          <div className="border border-slate-200 bg-white rounded-md p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono uppercase tracking-wider text-slate-500">
                11 & 13. Pending Tasks & Instructions to Next AI
              </h2>
              <button
                type="button"
                onClick={() =>
                  setContent({
                    ...content,
                    pendingWork: [
                      ...content.pendingWork,
                      { task: "", priority: "medium", kind: "fact" },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 text-xs text-teal-800 hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add task
              </button>
            </div>
            <div className="space-y-2">
              {content.pendingWork.map((item, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                  <select
                    value={item.priority}
                    onChange={(e) => {
                      const next = [...content.pendingWork];
                      next[idx] = {
                        ...next[idx],
                        priority: e.target.value as "high" | "medium" | "low",
                      };
                      setContent({ ...content, pendingWork: next });
                    }}
                    className="col-span-2 border border-slate-300 rounded px-1 py-1 text-[11px] font-mono bg-white"
                  >
                    <option value="high">high</option>
                    <option value="medium">med</option>
                    <option value="low">low</option>
                  </select>
                  <select
                    value={item.kind}
                    onChange={(e) => {
                      const next = [...content.pendingWork];
                      next[idx] = {
                        ...next[idx],
                        kind: e.target.value as "fact" | "assumption" | "proposed",
                      };
                      setContent({ ...content, pendingWork: next });
                    }}
                    className="col-span-3 border border-slate-300 rounded px-1 py-1 text-[11px] font-mono bg-white"
                  >
                    <option value="fact">fact</option>
                    <option value="proposed">proposed</option>
                    <option value="assumption">assumption</option>
                  </select>
                  <input
                    value={item.task}
                    placeholder="Remaining work item"
                    onChange={(e) => {
                      const next = [...content.pendingWork];
                      next[idx] = { ...next[idx], task: e.target.value };
                      setContent({ ...content, pendingWork: next });
                    }}
                    className="col-span-6 border border-slate-300 rounded px-2 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setContent({
                        ...content,
                        pendingWork: content.pendingWork.filter((_, i) => i !== idx),
                      })
                    }
                    className="col-span-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Instructions to Next AI (one per line)
              </label>
              <textarea
                rows={4}
                value={content.instructionsToNextAi.join("\n")}
                onChange={(e) =>
                  setContent({
                    ...content,
                    instructionsToNextAi: e.target.value.split(/\r?\n/).filter(Boolean),
                  })
                }
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MARKDOWN PREVIEW */}
      {activeTab === "markdown" && (
        <div className="border border-slate-200 bg-white rounded-md overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-mono text-slate-600">{filename}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={copyMarkdown}
                className="inline-flex items-center gap-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-xs px-2.5 py-1 rounded cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> Copy .md
              </button>
              <button
                type="button"
                onClick={downloadMarkdown}
                className="inline-flex items-center gap-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-xs px-2.5 py-1 rounded cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Download .md
              </button>
              <button
                type="button"
                onClick={downloadJson}
                className="inline-flex items-center gap-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-xs px-2.5 py-1 rounded cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> .json
              </button>
            </div>
          </div>
          <pre className="p-4 text-xs font-mono text-slate-800 whitespace-pre-wrap overflow-x-auto leading-relaxed bg-white">
            {markdown}
          </pre>
        </div>
      )}

      {/* TAB 3: HEALTH & SECURITY */}
      {activeTab === "health" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="border border-slate-200 bg-white rounded-md p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Context Readiness Checks</h2>
              <span className="font-mono text-sm font-semibold text-teal-800">
                {health.score}/100
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {health.checks.map((c) => (
                <div key={c.id} className="py-2.5 flex items-start gap-2.5">
                  {c.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        c.severity === "critical" ? "text-rose-600" : "text-amber-600"
                      }`}
                    />
                  )}
                  <div>
                    <div className="text-xs font-medium text-slate-900">{c.label}</div>
                    <div className="text-xs text-slate-500">{c.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-slate-200 bg-white rounded-md p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Secret & Prompt-Injection Guard
              </h2>
              <button
                type="button"
                onClick={handleRedactSecrets}
                className="text-xs bg-slate-900 text-white px-3 py-1.5 rounded hover:bg-slate-800 cursor-pointer"
              >
                Run Secret Redaction
              </button>
            </div>
            {health.secretFindings.length === 0 ? (
              <p className="text-xs text-slate-600">
                No exposed API keys, passwords, or private tokens detected in this capsule.
              </p>
            ) : (
              <div className="space-y-2">
                {health.secretFindings.map((f, i) => (
                  <div
                    key={i}
                    className="text-xs border border-rose-200 bg-rose-50 text-rose-800 rounded px-3 py-2 flex justify-between"
                  >
                    <span>{f.type}</span>
                    <span className="font-mono">{f.preview}</span>
                  </div>
                ))}
              </div>
            )}

            {health.injectionWarnings.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="text-xs font-medium text-rose-700">
                  Suspicious Directive Warnings
                </div>
                {health.injectionWarnings.map((w, i) => (
                  <div
                    key={i}
                    className="text-xs border border-amber-200 bg-amber-50 text-amber-900 rounded px-3 py-2"
                  >
                    <div className="font-medium">{w.pattern}</div>
                    <div className="font-mono text-[11px] mt-0.5">{w.excerpt}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: LINEAGE & TRACKER */}
      {activeTab === "lineage" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="border border-slate-200 bg-white rounded-md p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-teal-700" />
              Project Capsule Versions
            </h2>
            {versions.length === 0 ? (
              <p className="text-xs text-slate-500">Save this capsule to start tracking versions.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {versions.map((v) => (
                  <div
                    key={v.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-medium text-slate-900">
                          {v.capsuleCode}
                        </span>
                        <span className="font-mono text-slate-500">v{v.version}</span>
                        <span className="text-slate-600">{v.sourceAi}</span>
                        {v.isAuthoritative && (
                          <span className="bg-teal-50 text-teal-800 border border-teal-200 px-1.5 py-0.5 rounded text-[10px]">
                            Authoritative
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {v.createdAt.slice(0, 16).replace("T", " ")} · Health {v.healthScore}%
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {!v.isAuthoritative && v.id === recordId && (
                        <button
                          type="button"
                          onClick={markAuthoritative}
                          className="text-[11px] border border-teal-700 text-teal-800 px-2 py-1 rounded cursor-pointer"
                        >
                          Set Authoritative
                        </button>
                      )}
                      {v.id !== recordId && onSelectVersion && (
                        <button
                          type="button"
                          onClick={() => onSelectVersion(v.id)}
                          className="text-[11px] border border-slate-200 hover:bg-slate-50 px-2.5 py-1 rounded cursor-pointer"
                        >
                          Open
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border border-slate-200 bg-white rounded-md p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <History className="w-4 h-4 text-slate-700" />
              Cross-AI Continuation Tracker
            </h2>
            {logs.length === 0 ? (
              <p className="text-xs text-slate-500">No continuation events recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <div key={log.id} className="py-2.5 text-xs space-y-0.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-medium text-slate-800">
                        {log.fromAi}
                        {log.toAi ? ` → ${log.toAi}` : ""} · {log.eventType}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {log.createdAt.slice(0, 16).replace("T", " ")}
                      </span>
                    </div>
                    <p className="text-slate-600">{log.notes}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
