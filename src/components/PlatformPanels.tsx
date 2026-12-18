"use client";

import { useCallback, useEffect, useState } from "react";
import { ShieldAlert, Trash2, CheckCircle2, Database, Cpu, Activity, Sparkles } from "lucide-react";

interface SkillItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  version: string;
  compatibility: string;
  invocationMode: string;
  enabled: boolean;
  instructions: string;
  securityFindings: Array<{ severity: string; category: string; message: string }>;
}

export function SkillsPanel() {
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [category, setCategory] = useState("software-development");
  const [instructions, setInstructions] = useState("");
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editInstructions, setEditInstructions] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [loadingGithub, setLoadingGithub] = useState(false);
  const [targetPlatform, setTargetPlatform] = useState("chatgpt");
  const [ephemeralSession, setEphemeralSession] = useState<{
    sessionId: string;
    expiresAt: string;
    skill: {
      name: string;
      author: string;
      license: string;
      instructions: string;
      ref: { repoUrl: string };
      securityFindings: Array<{ severity: string; category: string; message: string }>;
      metrics: { fetchMs: number; scanMs: number; totalMs: number };
    };
  } | null>(null);
  const [activationResult, setActivationResult] = useState<{
    status: string;
    requiredApprovalHash?: string;
    preparedPrompt?: string;
    reason?: string;
  } | null>(null);

  const loadSkills = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/skills");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load skills");
      setSkills(data.skills || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load skills");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSkills();
  }, [loadSkills]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/skills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, slug, category, instructions }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create skill");
      setName("");
      setSlug("");
      setInstructions("");
      await loadSkills();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create skill");
    } finally {
      setSaving(false);
    }
  }

  async function toggleSkill(skill: SkillItem) {
    const res = await fetch(`/api/skills/${skill.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: !skill.enabled }),
    });
    if (res.ok) await loadSkills();
  }

  async function deleteSkill(id: string) {
    if (!confirm("Permanently delete this skill?")) return;
    const res = await fetch(`/api/skills/${id}`, { method: "DELETE" });
    if (res.ok) await loadSkills();
  }

  async function saveEdit(id: string) {
    const res = await fetch(`/api/skills/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ instructions: editInstructions }),
    });
    if (res.ok) {
      setEditingId(null);
      await loadSkills();
    }
  }

  function exportSkill(skill: SkillItem, format: "md" | "json") {
    const content =
      format === "json"
        ? JSON.stringify(skill, null, 2)
        : `---\nname: ${skill.name}\nslug: ${skill.slug}\ncategory: ${skill.category}\nversion: ${skill.version}\n---\n\n${skill.instructions}\n`;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${skill.slug}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleLoadGitHub(e: React.FormEvent) {
    e.preventDefault();
    setLoadingGithub(true);
    setError("");
    setActivationResult(null);
    try {
      const res = await fetch("/api/skills/load-github", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ githubUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load GitHub skill");
      setEphemeralSession(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load GitHub skill");
    } finally {
      setLoadingGithub(false);
    }
  }

  async function handleActivateEphemeral(approvalHash?: string) {
    if (!ephemeralSession) return;
    const res = await fetch("/api/skills/activate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: ephemeralSession.sessionId,
        platformId: targetPlatform,
        approvalHash,
      }),
    });
    const data = await res.json();
    setActivationResult(data);
  }

  async function handleEndEphemeralSession() {
    if (!ephemeralSession) return;
    await fetch(`/api/skills/sessions/${ephemeralSession.sessionId}`, { method: "DELETE" });
    setEphemeralSession(null);
    setActivationResult(null);
  }

  async function handleSaveEphemeralPermanently() {
    if (!ephemeralSession) return;
    const s = ephemeralSession.skill;
    const res = await fetch("/api/skills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: s.name,
        slug: s.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60) || "github-skill",
        description: `Imported from ${s.ref.repoUrl} (${s.license})`,
        instructions: s.instructions,
        sourceUrl: s.ref.repoUrl,
      }),
    });
    if (res.ok) await loadSkills();
  }

  const filteredSkills = searchQuery.trim()
    ? skills.filter(
        (s) =>
          s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          s.slug.toLowerCase().includes(searchQuery.toLowerCase()) ||
          s.category.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : skills;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-teal-600" /> AI Skills Library
        </h2>
        <p className="text-sm text-slate-500">
          Create, inspect security findings on untrusted instructions, enable/disable, or delete skills.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleLoadGitHub} className="bg-white border border-teal-200 rounded-xl p-4 space-y-3">
        <div className="text-sm font-medium text-teal-900">
          Load Public GitHub Skill (Ephemeral Session — Auto-Cleaned)
        </div>
        <div className="flex flex-col md:flex-row gap-2">
          <input
            required
            type="url"
            placeholder="https://github.com/anthropics/skills/tree/main/skills/pdf"
            value={githubUrl}
            onChange={(e) => setGithubUrl(e.target.value)}
            className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
          <button
            type="submit"
            disabled={loadingGithub}
            className="px-4 py-2 bg-teal-700 text-white rounded-lg text-sm font-medium hover:bg-teal-800 disabled:opacity-50"
          >
            {loadingGithub ? "Loading..." : "Load & Inspect"}
          </button>
        </div>

        {ephemeralSession && (
          <div className="border-t border-slate-100 pt-3 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <strong className="text-slate-900">{ephemeralSession.skill.name}</strong>{" "}
                <span className="text-slate-500">
                  by {ephemeralSession.skill.author} · {ephemeralSession.skill.license} ·{" "}
                  {ephemeralSession.skill.metrics.totalMs}ms
                </span>
              </div>
              <button
                type="button"
                onClick={handleEndEphemeralSession}
                className="px-2 py-1 rounded border border-slate-300 text-slate-600 hover:bg-slate-50"
              >
                End Session
              </button>
            </div>
            {ephemeralSession.skill.securityFindings.length > 0 && (
              <div className="p-2 rounded bg-amber-50 border border-amber-200 text-amber-800">
                {ephemeralSession.skill.securityFindings.map((f, i) => (
                  <div key={i}>[{f.severity}] {f.message}</div>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={targetPlatform}
                onChange={(e) => setTargetPlatform(e.target.value)}
                className="px-2 py-1.5 border border-slate-300 rounded bg-white"
              >
                <option value="chatgpt">ChatGPT</option>
                <option value="claude">Claude</option>
                <option value="gemini">Gemini</option>
                <option value="grok">Grok</option>
                <option value="deepseek">DeepSeek</option>
              </select>
              <button
                type="button"
                onClick={() => handleActivateEphemeral()}
                className="px-3 py-1.5 bg-slate-900 text-white rounded font-medium"
              >
                Activate Skill
              </button>
              <button
                type="button"
                onClick={handleSaveEphemeralPermanently}
                className="px-3 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
              >
                Save Permanently (Opt-In)
              </button>
            </div>
            {activationResult?.status === "waiting_for_approval" && (
              <div className="p-2 rounded bg-amber-50 border border-amber-300 space-y-2">
                <div className="text-amber-900">{activationResult.reason}</div>
                <button
                  type="button"
                  onClick={() => handleActivateEphemeral(activationResult.requiredApprovalHash)}
                  className="px-3 py-1 bg-amber-700 text-white rounded font-medium"
                >
                  Approve Risk & Activate
                </button>
              </div>
            )}
            {activationResult?.status === "applied" && activationResult.preparedPrompt && (
              <div className="p-2 rounded bg-emerald-50 border border-emerald-200 space-y-1">
                <div className="font-medium text-emerald-800">Prepared for {targetPlatform}</div>
                <pre className="whitespace-pre-wrap text-[11px] text-slate-700 max-h-32 overflow-y-auto">
                  {activationResult.preparedPrompt}
                </pre>
              </div>
            )}
          </div>
        )}
      </form>

      <form onSubmit={handleLoadGitHub} className="bg-white border border-teal-200 rounded-xl p-4 space-y-3">
        <div className="text-sm font-medium text-teal-900">
          Load Public GitHub Skill (Ephemeral Session — Auto-Cleaned)
        </div>
        <div className="flex flex-col md:flex-row gap-2">
          <input
            required
            type="url"
            placeholder="https://github.com/anthropics/skills/tree/main/skills/pdf"
            value={githubUrl}
            onChange={(e) => setGithubUrl(e.target.value)}
            className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
          <button
            type="submit"
            disabled={loadingGithub}
            className="px-4 py-2 bg-teal-700 text-white rounded-lg text-sm font-medium hover:bg-teal-800 disabled:opacity-50"
          >
            {loadingGithub ? "Loading..." : "Load & Inspect"}
          </button>
        </div>

        {ephemeralSession && (
          <div className="border-t border-slate-100 pt-3 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <strong className="text-slate-900">{ephemeralSession.skill.name}</strong>{" "}
                <span className="text-slate-500">
                  by {ephemeralSession.skill.author} · {ephemeralSession.skill.license} ·{" "}
                  {ephemeralSession.skill.metrics.totalMs}ms
                </span>
              </div>
              <button
                type="button"
                onClick={handleEndEphemeralSession}
                className="px-2 py-1 rounded border border-slate-300 text-slate-600 hover:bg-slate-50"
              >
                End Session
              </button>
            </div>
            {ephemeralSession.skill.securityFindings.length > 0 && (
              <div className="p-2 rounded bg-amber-50 border border-amber-200 text-amber-800">
                {ephemeralSession.skill.securityFindings.map((f, i) => (
                  <div key={i}>[{f.severity}] {f.message}</div>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={targetPlatform}
                onChange={(e) => setTargetPlatform(e.target.value)}
                className="px-2 py-1.5 border border-slate-300 rounded bg-white"
              >
                <option value="chatgpt">ChatGPT</option>
                <option value="claude">Claude</option>
                <option value="gemini">Gemini</option>
                <option value="grok">Grok</option>
                <option value="deepseek">DeepSeek</option>
              </select>
              <button
                type="button"
                onClick={() => handleActivateEphemeral()}
                className="px-3 py-1.5 bg-slate-900 text-white rounded font-medium"
              >
                Activate Skill
              </button>
              <button
                type="button"
                onClick={handleSaveEphemeralPermanently}
                className="px-3 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
              >
                Save Permanently (Opt-In)
              </button>
            </div>
            {activationResult?.status === "waiting_for_approval" && (
              <div className="p-2 rounded bg-amber-50 border border-amber-300 space-y-2">
                <div className="text-amber-900">{activationResult.reason}</div>
                <button
                  type="button"
                  onClick={() => handleActivateEphemeral(activationResult.requiredApprovalHash)}
                  className="px-3 py-1 bg-amber-700 text-white rounded font-medium"
                >
                  Approve Risk & Activate
                </button>
              </div>
            )}
            {activationResult?.status === "applied" && activationResult.preparedPrompt && (
              <div className="p-2 rounded bg-emerald-50 border border-emerald-200 space-y-1">
                <div className="font-medium text-emerald-800">Prepared for {targetPlatform}</div>
                <pre className="whitespace-pre-wrap text-[11px] text-slate-700 max-h-32 overflow-y-auto">
                  {activationResult.preparedPrompt}
                </pre>
              </div>
            )}
          </div>
        )}
      </form>

      <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="text-sm font-medium text-slate-800">Add / Import Skill</div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            required
            placeholder="Skill Name (e.g. Code Review)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
          <input
            required
            placeholder="Slug (e.g. code-review)"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
          <input
            placeholder="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>
        <textarea
          required
          rows={3}
          placeholder="Skill instructions (inspected for shell/credential/prompt-injection risks)..."
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
        />
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save Skill"}
        </button>
      </form>

      {loading ? (
        <div className="text-sm text-slate-500">Loading skills...</div>
      ) : (
        <div className="space-y-3">
          <input
            type="search"
            placeholder="Search skills by name, slug, or category..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
          />
          {filteredSkills.length === 0 ? (
            <div className="text-sm text-slate-500 bg-white border border-slate-200 rounded-xl p-6 text-center">
              No skills match your filter.
            </div>
          ) : (
            <div className="grid gap-3">
              {filteredSkills.map((s) => (
                <div key={s.id} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-slate-900">{s.name}</span>{" "}
                      <span className="text-xs text-slate-500">/{s.slug} · v{s.version} · {s.category}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => exportSkill(s, "md")}
                        className="px-2 py-1 rounded text-xs border border-slate-200 text-slate-600 hover:bg-slate-50"
                      >
                        .md
                      </button>
                      <button
                        onClick={() => exportSkill(s, "json")}
                        className="px-2 py-1 rounded text-xs border border-slate-200 text-slate-600 hover:bg-slate-50"
                      >
                        .json
                      </button>
                      <button
                        onClick={() => {
                          setEditingId(editingId === s.id ? null : s.id);
                          setEditInstructions(s.instructions);
                        }}
                        className="px-2 py-1 rounded text-xs border border-slate-200 text-slate-600 hover:bg-slate-50"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => toggleSkill(s)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                          s.enabled ? "bg-teal-50 text-teal-700 border border-teal-200" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {s.enabled ? "Enabled" : "Disabled"}
                      </button>
                      <button
                        onClick={() => deleteSkill(s.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600"
                        title="Delete skill"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {editingId === s.id && (
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <textarea
                        rows={3}
                        value={editInstructions}
                        onChange={(e) => setEditInstructions(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                      />
                      <button
                        onClick={() => saveEdit(s.id)}
                        className="px-3 py-1 bg-slate-900 text-white rounded text-xs font-medium"
                      >
                        Save Changes
                      </button>
                    </div>
                  )}
                  {s.securityFindings?.length > 0 && (
                    <div className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        {s.securityFindings.map((f, idx) => (
                          <div key={idx}>[{f.severity}] {f.message}</div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ProvidersPanel() {
  const [providers, setProviders] = useState<Array<{
    id: string;
    name: string;
    category: string;
    integrationMethods: string[];
    capabilities: Record<string, boolean>;
    notes?: string;
  }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/providers")
      .then((r) => r.json())
      .then((d) => setProviders(d.providers || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
          <Cpu className="w-5 h-5 text-teal-600" /> AI Integrations & Capabilities
        </h2>
        <p className="text-sm text-slate-500">
          Verified provider adapters and their declared capabilities.
        </p>
      </div>
      {loading ? (
        <div className="text-sm text-slate-500">Loading providers...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {providers.map((p) => (
            <div key={p.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">{p.name}</span>
                <span className="text-xs px-2 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200">
                  {p.integrationMethods.join(", ")}
                </span>
              </div>
              {p.notes && <p className="text-xs text-slate-500">{p.notes}</p>}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {Object.entries(p.capabilities).map(([k, v]) => (
                  <span
                    key={k}
                    className={`text-[11px] px-2 py-0.5 rounded ${
                      v ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    {k}: {v ? "yes" : "no"}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function UsagePanel() {
  const [events, setEvents] = useState<Array<{
    id: string;
    platform: string;
    model: string;
    messageCount: number;
    estimatedTokens: number;
    utilizationPercent: number;
    measurementType: string;
    limitReached: boolean;
    createdAt: string;
  }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/usage")
      .then((r) => r.json())
      .then((d) => setEvents(d.events || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
          <Activity className="w-5 h-5 text-teal-600" /> Usage & Quota Intelligence
        </h2>
        <p className="text-sm text-slate-500">
          Tracks measured vs. estimated token usage and context-window consumption.
        </p>
      </div>
      {loading ? (
        <div className="text-sm text-slate-500">Loading usage history...</div>
      ) : events.length === 0 ? (
        <div className="text-sm text-slate-500 bg-white border border-slate-200 rounded-xl p-6 text-center">
          No usage events recorded yet.
        </div>
      ) : (
        <div className="grid gap-2">
          {events.map((ev) => (
            <div key={ev.id} className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between text-sm">
              <div>
                <span className="font-medium text-slate-900">{ev.platform}</span>{" "}
                <span className="text-xs text-slate-500">({ev.model}) · {ev.messageCount} msgs · ~{ev.estimatedTokens} tokens</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                  {ev.measurementType}
                </span>
                <span className="text-xs font-medium text-slate-700">{ev.utilizationPercent}% ctx</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function StoragePanel() {
  const [data, setData] = useState<{
    backends: Array<{
      id: string;
      name: string;
      kind: string;
      isAuthoritative: boolean;
      status: string;
      capabilities: Record<string, boolean>;
    }>;
    primaryHealth?: { ok: boolean; latencyMs: number; error?: string };
  } | null>(null);
  const [connections, setConnections] = useState<Array<{
    id: string;
    name: string;
    kind: string;
    hostPreview: string;
    assignedResources: string;
    status: string;
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [connName, setConnName] = useState("");
  const [connKind, setConnKind] = useState("turso");
  const [connUri, setConnUri] = useState("");
  const [connError, setConnError] = useState("");
  const [testingId, setTestingId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, cRes] = await Promise.all([
        fetch("/api/storage"),
        fetch("/api/storage/connections"),
      ]);
      if (sRes.ok) setData(await sRes.json());
      if (cRes.ok) {
        const cData = await cRes.json();
        setConnections(cData.connections || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleAddConnection(e: React.FormEvent) {
    e.preventDefault();
    setConnError("");
    const res = await fetch("/api/storage/connections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: connName,
        kind: connKind,
        connectionUri: connUri,
      }),
    });
    const body = await res.json();
    if (!res.ok) {
      setConnError(body.error || "Failed to add connection");
      return;
    }
    setConnName("");
    setConnUri("");
    await loadAll();
  }

  async function handleTestConnection(id: string) {
    setTestingId(id);
    setConnError("");
    try {
      const res = await fetch(`/api/storage/connections/${id}/test`, { method: "POST" });
      const body = await res.json();
      if (!body.ok && body.error) setConnError(body.error);
      await loadAll();
    } finally {
      setTestingId(null);
    }
  }

  async function handleDeleteConnection(id: string) {
    if (!confirm("Delete this database connection and its encrypted credentials?")) return;
    await fetch(`/api/storage/connections/${id}`, { method: "DELETE" });
    await loadAll();
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
          <Database className="w-5 h-5 text-teal-600" /> Database & Storage Backends
        </h2>
        <p className="text-sm text-slate-500">
          Authoritative storage status, live health check, and encrypted external connections.
        </p>
      </div>
      {loading ? (
        <div className="text-sm text-slate-500">Checking storage health...</div>
      ) : (
        <div className="space-y-4">
          {data?.primaryHealth && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-2 text-sm">
              <CheckCircle2 className={`w-4 h-4 ${data.primaryHealth.ok ? "text-emerald-600" : "text-red-600"}`} />
              <span>
                Primary Health: <strong>{data.primaryHealth.ok ? "Connected" : "Error"}</strong> ({data.primaryHealth.latencyMs}ms)
              </span>
            </div>
          )}
          {(data?.backends || []).map((b) => (
            <div key={b.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">{b.name}</span>
                <span className="text-xs px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {b.status} · {b.isAuthoritative ? "Authoritative" : "Replica"}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(b.capabilities).map(([k, v]) => (
                  <span key={k} className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {k}: {v ? "yes" : "no"}
                  </span>
                ))}
              </div>
            </div>
          ))}

          <form onSubmit={handleAddConnection} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="text-sm font-medium text-slate-800">Add External Database Connection</div>
            {connError && (
              <div className="p-2 rounded bg-red-50 border border-red-200 text-xs text-red-700">
                {connError}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                required
                placeholder="Connection Name"
                value={connName}
                onChange={(e) => setConnName(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
              <select
                value={connKind}
                onChange={(e) => setConnKind(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                <option value="turso">Turso</option>
                <option value="libsql">libSQL</option>
                <option value="postgresql">PostgreSQL</option>
                <option value="sqlite">SQLite</option>
              </select>
              <input
                required
                type="password"
                placeholder="Connection URI (encrypted at rest)"
                value={connUri}
                onChange={(e) => setConnUri(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-medium hover:bg-slate-800"
            >
              Save Encrypted Connection
            </button>
          </form>

          {connections.length > 0 && (
            <div className="grid gap-2">
              {connections.map((c) => (
                <div key={c.id} className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-medium text-slate-900">{c.name}</span>{" "}
                    <span className="text-xs text-slate-500">({c.kind}) · {c.hostPreview}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs px-2 py-0.5 rounded ${
                      c.status === "connected"
                        ? "bg-emerald-50 text-emerald-700"
                        : c.status === "error"
                          ? "bg-red-50 text-red-700"
                          : "bg-slate-100 text-slate-600"
                    }`}>
                      {c.status}
                    </span>
                    <button
                      onClick={() => handleTestConnection(c.id)}
                      disabled={testingId === c.id}
                      className="px-2.5 py-1 rounded border border-slate-300 text-xs hover:bg-slate-50"
                    >
                      {testingId === c.id ? "Testing..." : "Test"}
                    </button>
                    <button
                      onClick={() => handleDeleteConnection(c.id)}
                      className="p-1 text-slate-400 hover:text-red-600"
                      title="Delete connection"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function WorkflowsPanel() {
  const [workflows, setWorkflows] = useState<Array<{
    id: string;
    name: string;
    description: string;
    steps: string[];
    enabled: boolean;
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [stepsText, setStepsText] = useState("");
  const [saving, setSaving] = useState(false);

  const loadWorkflows = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/workflows");
      const data = await res.json();
      if (res.ok) setWorkflows(data.workflows || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkflows();
  }, [loadWorkflows]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const steps = stepsText.split("\n").map((s) => s.trim()).filter(Boolean);
    if (steps.length === 0) return;
    setSaving(true);
    try {
      const res = await fetch("/api/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, steps }),
      });
      if (res.ok) {
        setName("");
        setStepsText("");
        await loadWorkflows();
      }
    } finally {
      setSaving(false);
    }
  }

  async function deleteWorkflow(id: string) {
    if (!confirm("Delete this workflow?")) return;
    const res = await fetch(`/api/workflows/${id}`, { method: "DELETE" });
    if (res.ok) await loadWorkflows();
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">Workflow Engine</h2>
        <p className="text-sm text-slate-500">
          Define reusable multi-step AI procedures combining skills and context handoffs.
        </p>
      </div>

      <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <input
          required
          placeholder="Workflow Name (e.g. Code Review -> Security Audit)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
        />
        <textarea
          required
          rows={3}
          placeholder="One step per line (e.g. Extract context&#10;Run /code-review&#10;Export capsule)"
          value={stepsText}
          onChange={(e) => setStepsText(e.target.value)}
          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
        />
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
        >
          {saving ? "Saving..." : "Create Workflow"}
        </button>
      </form>

      {loading ? (
        <div className="text-sm text-slate-500">Loading workflows...</div>
      ) : workflows.length === 0 ? (
        <div className="text-sm text-slate-500 bg-white border border-slate-200 rounded-xl p-6 text-center">
          No workflows defined yet.
        </div>
      ) : (
        <div className="grid gap-3">
          {workflows.map((wf) => (
            <div key={wf.id} className="bg-white border border-slate-200 rounded-xl p-4 flex items-start justify-between">
              <div className="space-y-1">
                <div className="font-semibold text-slate-900 text-sm">{wf.name}</div>
                <ol className="list-decimal list-inside text-xs text-slate-600 space-y-0.5">
                  {wf.steps.map((st, idx) => (
                    <li key={idx}>{st}</li>
                  ))}
                </ol>
              </div>
              <button
                onClick={() => deleteWorkflow(wf.id)}
                className="p-1.5 text-slate-400 hover:text-red-600"
                title="Delete workflow"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
