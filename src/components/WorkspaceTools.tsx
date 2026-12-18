"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  FileUp,
  GitMerge,
  Key,
  Puzzle,
  Sparkles,
  Trash2,
} from "lucide-react";
import { AI_PLATFORMS, type AiPlatform, type CapsuleContent } from "@/lib/capsule/types";

export interface CapsuleListItem {
  id: string;
  projectId: string;
  projectName: string;
  capsuleCode: string;
  version: string;
  sourceAi: string;
  status: string;
  captureMethod: string;
  isAuthoritative: boolean;
  healthScore: number;
  updatedAt: string;
}

export interface ApiTokenItem {
  id: string;
  label: string;
  prefix: string;
  lastUsedAt: string | null;
  createdAt: string;
}

export function TranscriptExtractorTool({
  onExtracted,
}: {
  onExtracted: (content: CapsuleContent) => void;
}) {
  const [projectName, setProjectName] = useState("New Project");
  const [sourceAi, setSourceAi] = useState<AiPlatform>("ChatGPT");
  const [version, setVersion] = useState("0.1.0");
  const [rawText, setRawText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleExtract(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/capsules/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectName, sourceAi, version, rawText, save: false }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Extraction failed");
      onExtracted(data.content);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Extraction failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleExtract}
      className="border border-slate-200 bg-white rounded-md p-5 space-y-4"
    >
      <div>
        <h2 className="text-base font-semibold text-slate-900">
          Extract Capsule from Raw AI Conversation
        </h2>
        <p className="text-xs text-slate-600 mt-0.5">
          Paste a transcript from ChatGPT, Claude, or Gemini. The extractor parses file
          paths, commands, errors, rules, decisions, and pending tasks into a reviewable
          draft—marked unverified until you confirm them.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Project Name</label>
          <input
            required
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Source AI</label>
          <select
            value={sourceAi}
            onChange={(e) => setSourceAi(e.target.value as AiPlatform)}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm bg-white"
          >
            {AI_PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Version</label>
          <input
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm font-mono"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1">
          Conversation Transcript
        </label>
        <textarea
          required
          rows={12}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder={`User: We are building Haven WordPress Plugin. Never break backward compatibility.\nAssistant: Updated includes/editor/save-handler.php and ran composer test...\nError: HTTP 409 on stale revision token.\nNext step: Implement private server-side drafts.`}
          className="w-full border border-slate-300 rounded p-3 text-xs font-mono"
        />
      </div>

      {error && (
        <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded px-3 py-2">
          {error}
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 bg-teal-800 hover:bg-teal-900 text-white text-xs font-medium px-4 py-2 rounded cursor-pointer disabled:opacity-50"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {loading ? "Extracting..." : "Extract into Capsule Builder"}
        </button>
      </div>
    </form>
  );
}

export function ImportMarkdownTool({
  onImported,
}: {
  onImported: (savedId: string) => void;
}) {
  const [markdown, setMarkdown] = useState("");
  const [preview, setPreview] = useState<{
    content: CapsuleContent;
    injectionWarnings: Array<{ pattern: string; excerpt: string; severity: string }>;
    secretFindings: Array<{ type: string; preview: string }>;
    health: { score: number };
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setMarkdown(text);
    setPreview(null);
  }

  async function inspectMarkdown() {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/capsules/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markdown, save: false }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to parse Markdown");
      setPreview({
        content: data.preview,
        injectionWarnings: data.injectionWarnings,
        secretFindings: data.secretFindings,
        health: data.health,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Parse error");
    } finally {
      setLoading(false);
    }
  }

  async function saveImported() {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/capsules/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markdown, save: true, redactSecrets: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import failed");
      onImported(data.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="border border-slate-200 bg-white rounded-md p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Import Markdown Capsule (.md)</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Upload or paste an existing capsule. Security checks inspect for embedded secrets
            and prompt-injection directives before saving.
          </p>
        </div>
        <label className="inline-flex items-center gap-1.5 border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-medium px-3 py-1.5 rounded cursor-pointer">
          <FileUp className="w-3.5 h-3.5" />
          Upload .md file
          <input type="file" accept=".md,.markdown,.txt" className="hidden" onChange={handleFileUpload} />
        </label>
      </div>

      <textarea
        rows={11}
        value={markdown}
        onChange={(e) => {
          setMarkdown(e.target.value);
          setPreview(null);
        }}
        placeholder="Paste Markdown capsule starting with --- YAML frontmatter --- ..."
        className="w-full border border-slate-300 rounded p-3 text-xs font-mono"
      />

      {error && (
        <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded px-3 py-2">
          {error}
        </div>
      )}

      {preview && (
        <div className="border border-slate-200 bg-slate-50 rounded p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-900">
              Parsed: {preview.content.projectName} ({preview.content.capsuleId} · v
              {preview.content.version})
            </span>
            <span className="font-mono text-teal-800">Health: {preview.health.score}%</span>
          </div>
          {preview.injectionWarnings.length > 0 && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded p-2 space-y-1">
              <div className="font-medium flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                Prompt Injection Warning(s) Detected
              </div>
              {preview.injectionWarnings.map((w, i) => (
                <div key={i} className="font-mono text-[11px]">
                  {w.pattern}: &ldquo;{w.excerpt}&rdquo;
                </div>
              ))}
            </div>
          )}
          {preview.secretFindings.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded p-2">
              {preview.secretFindings.length} secret pattern(s) found — will be automatically
              redacted on import.
            </div>
          )}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={inspectMarkdown}
          disabled={loading || markdown.trim().length < 10}
          className="border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium px-3.5 py-2 rounded cursor-pointer disabled:opacity-50"
        >
          Scan & Preview
        </button>
        <button
          type="button"
          onClick={saveImported}
          disabled={loading || markdown.trim().length < 10}
          className="bg-teal-800 hover:bg-teal-900 text-white text-xs font-medium px-4 py-2 rounded cursor-pointer disabled:opacity-50"
        >
          Import & Save Capsule
        </button>
      </div>
    </div>
  );
}

export function MergeCapsulesTool({
  capsules,
  onMerged,
}: {
  capsules: CapsuleListItem[];
  onMerged: (savedId: string) => void;
}) {
  const [baseId, setBaseId] = useState(capsules[0]?.id || "");
  const [incomingId, setIncomingId] = useState(capsules[1]?.id || capsules[0]?.id || "");
  const [newVersion, setNewVersion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleMerge(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/capsules/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseCapsuleId: baseId,
          incomingCapsuleId: incomingId,
          newVersion: newVersion.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Merge failed");
      onMerged(data.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Merge failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleMerge}
      className="border border-slate-200 bg-white rounded-md p-5 space-y-4"
    >
      <div>
        <h2 className="text-base font-semibold text-slate-900">
          Cumulative Cross-AI Capsule Merge
        </h2>
        <p className="text-xs text-slate-600 mt-0.5">
          Combines updates from two capsules without blindly overwriting history: conflicting
          previous decisions are preserved as <span className="font-mono">[SUPERSEDED]</span>{" "}
          while newer decisions become authoritative.
        </p>
      </div>

      {capsules.length < 2 ? (
        <p className="text-xs text-slate-500">
          Save at least two capsules to merge versions across AI sessions.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Base Capsule (Earlier)
              </label>
              <select
                value={baseId}
                onChange={(e) => setBaseId(e.target.value)}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
              >
                {capsules.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.projectName} · {c.capsuleCode} (v{c.version}, {c.sourceAi})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Incoming Capsule (Newer)
              </label>
              <select
                value={incomingId}
                onChange={(e) => setIncomingId(e.target.value)}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
              >
                {capsules.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.projectName} · {c.capsuleCode} (v{c.version}, {c.sourceAi})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Merged Version (optional)
              </label>
              <input
                value={newVersion}
                onChange={(e) => setNewVersion(e.target.value)}
                placeholder="0.3.8"
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
          </div>

          {error && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded px-3 py-2">
              {error}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={loading || baseId === incomingId}
              className="inline-flex items-center gap-2 bg-teal-800 hover:bg-teal-900 text-white text-xs font-medium px-4 py-2 rounded cursor-pointer disabled:opacity-50"
            >
              <GitMerge className="w-3.5 h-3.5" />
              {loading ? "Merging..." : "Merge & Create Authoritative Capsule"}
            </button>
          </div>
        </>
      )}
    </form>
  );
}

export function ExtensionAndTokensTool({
  tokens,
  databaseInfo,
  onTokensChanged,
}: {
  tokens: ApiTokenItem[];
  databaseInfo: { provider: string; urlPreview: string };
  onTokensChanged: () => void;
}) {
  const [label, setLabel] = useState("Chrome Extension (Local)");
  const [newRawToken, setNewRawToken] = useState("");
  const [copied, setCopied] = useState(false);

  async function createToken(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label }),
    });
    const data = await res.json();
    if (res.ok && data.token?.rawToken) {
      setNewRawToken(data.token.rawToken);
      onTokensChanged();
    }
  }

  async function revokeToken(id: string) {
    await fetch(`/api/tokens?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    onTokensChanged();
  }

  return (
    <div className="space-y-4">
      <div className="border border-slate-200 bg-white rounded-md p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Puzzle className="w-4 h-4 text-teal-700" />
              Chrome MV3 Extension Setup
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Captures active conversations from ChatGPT, Claude, Gemini, and Grok with explicit
              permission, detects quota-limit notices automatically, and synchronizes a central
              authoritative capsule across platforms.
            </p>
          </div>
          <span className="text-[11px] font-mono bg-slate-100 border border-slate-200 px-2 py-1 rounded">
            Manifest V3
          </span>
        </div>

        <ol className="text-xs text-slate-700 space-y-1.5 list-decimal list-inside bg-slate-50 border border-slate-200 rounded p-3.5">
          <li>
            Open <span className="font-mono">chrome://extensions</span> and enable{" "}
            <strong>Developer mode</strong>.
          </li>
          <li>
            Click <strong>Load unpacked</strong> and select the{" "}
            <span className="font-mono">/home/syed/Projects/Capsules/extension</span> folder.
          </li>
          <li>
            Generate an API token below, open the extension popup, and paste your Server URL (
            <span className="font-mono">
              {typeof window !== "undefined" ? window.location.origin : "http://localhost:3000"}
            </span>
            ) + Bearer token.
          </li>
          <li>
            Open ChatGPT, Claude, Gemini, or Grok: click the floating <strong>Capsule</strong>{" "}
            icon in the chat interface to capture updates or paste your latest project capsule
            with one click.
          </li>
        </ol>
      </div>

      <div className="border border-slate-200 bg-white rounded-md p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <Key className="w-4 h-4 text-slate-700" />
          Extension & CLI API Tokens
        </h3>

        <form onSubmit={createToken} className="flex flex-wrap gap-2">
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Token label"
            className="flex-1 min-w-[200px] border border-slate-300 rounded px-3 py-1.5 text-xs"
          />
          <button
            type="submit"
            className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium px-3.5 py-1.5 rounded cursor-pointer"
          >
            Generate Token
          </button>
        </form>

        {newRawToken && (
          <div className="border border-teal-300 bg-teal-50 rounded p-3 space-y-1.5">
            <div className="text-xs font-medium text-teal-900">
              Copy this token now — it will not be shown again:
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-xs font-mono bg-white border border-teal-200 px-2.5 py-1.5 rounded select-all">
                {newRawToken}
              </code>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(newRawToken);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
                className="inline-flex items-center gap-1 border border-teal-700 text-teal-800 bg-white text-xs px-2.5 py-1.5 rounded cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </div>
        )}

        <div className="divide-y divide-slate-100">
          {tokens.length === 0 ? (
            <p className="text-xs text-slate-500">No API tokens generated yet.</p>
          ) : (
            tokens.map((t) => (
              <div key={t.id} className="py-2 flex items-center justify-between text-xs">
                <div>
                  <div className="font-medium text-slate-800">{t.label}</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {t.prefix}... · Created {t.createdAt.slice(0, 10)}
                    {t.lastUsedAt ? ` · Last used ${t.lastUsedAt.slice(0, 10)}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => revokeToken(t.id)}
                  className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                  title="Revoke token"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="border border-slate-200 bg-white rounded-md p-5 space-y-2 text-xs">
        <div className="font-semibold text-slate-900">Storage Backend Configuration</div>
        <div className="text-slate-600">
          Active driver: <span className="font-mono text-slate-900">{databaseInfo.provider}</span>{" "}
          (<span className="font-mono">{databaseInfo.urlPreview}</span>)
        </div>
        <p className="text-slate-500">
          To switch to Turso Cloud, set <span className="font-mono">TURSO_DATABASE_URL</span> and{" "}
          <span className="font-mono">TURSO_AUTH_TOKEN</span> in <span className="font-mono">.env</span>.
          See <span className="font-mono">docs/ARCHITECTURE.md</span> for PostgreSQL + Docker + S3 upgrade steps.
        </p>
      </div>
    </div>
  );
}
