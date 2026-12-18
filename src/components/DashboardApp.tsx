"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Copy,
  Cpu,
  Database,
  Download,
  FileUp,
  FolderKanban,
  GitMerge,
  Layers,
  LogOut,
  Plus,
  Puzzle,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AdminUsersPanel } from "./AdminUsersPanel";
import { SecurityPanel } from "./SecurityPanel";
import {
  ProvidersPanel,
  SkillsPanel,
  StoragePanel,
  UsagePanel,
  WorkflowsPanel,
} from "./PlatformPanels";
import { BrandMark } from "./BrandMark";
import { LandingPage } from "./LandingPage";
import {
  CapsuleEditor,
  type ContinuationLogRow,
  type VersionSummary,
} from "./CapsuleEditor";
import {
  ExtensionAndTokensTool,
  ImportMarkdownTool,
  MergeCapsulesTool,
  TranscriptExtractorTool,
  type ApiTokenItem,
  type CapsuleListItem,
} from "./WorkspaceTools";
import { buildResumePrompt } from "@/lib/capsule/markdown";
import {
  AI_PLATFORMS,
  createEmptyCapsule,
  type CapsuleContent,
} from "@/lib/capsule/types";

interface UserInfo {
  id: string;
  email: string;
  name: string;
  role?: string;
  isDemo?: boolean;
}

interface ProjectSummary {
  id: string;
  slug: string;
  name: string;
  capsuleCount: number;
  platforms: string[];
  latestVersion: string;
}

type ActiveView =
  | "library"
  | "editor"
  | "extract"
  | "import"
  | "merge"
  | "extension"
  | "skills"
  | "providers"
  | "usage"
  | "storage"
  | "security"
  | "workflows"
  | "admin";

interface DashboardAppProps {
  initialUser: UserInfo | null;
  initialDatabaseInfo: { provider: string; urlPreview: string };
}

export function DashboardApp({
  initialUser,
  initialDatabaseInfo,
}: DashboardAppProps) {
  const [user, setUser] = useState<UserInfo | null>(initialUser);
  const [databaseInfo, setDatabaseInfo] = useState(initialDatabaseInfo);
  const [tokens, setTokens] = useState<ApiTokenItem[]>([]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [capsules, setCapsules] = useState<CapsuleListItem[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [activeView, setActiveView] = useState<ActiveView>("library");
  const [loadingList, setLoadingList] = useState(false);
  const [copiedId, setCopiedId] = useState("");

  // Active editor state
  const [editorState, setEditorState] = useState<{
    recordId?: string;
    content: CapsuleContent;
    isAuthoritative: boolean;
    versions: VersionSummary[];
    logs: ContinuationLogRow[];
  } | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoadingList(true);
    try {
      const meRes = await fetch("/api/auth/me");
      const meData = await meRes.json();
      setDatabaseInfo(meData.database);
      if (!meData.user) {
        setUser(null);
        return;
      }
      setUser(meData.user);
      setTokens(meData.tokens || []);

      const params = new URLSearchParams();
      if (selectedProjectId) params.set("projectId", selectedProjectId);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (sourceFilter !== "ALL") params.set("sourceAi", sourceFilter);

      const [projRes, capRes] = await Promise.all([
        fetch("/api/projects"),
        fetch(`/api/capsules?${params.toString()}`),
      ]);
      if (projRes.ok) {
        const pData = await projRes.json();
        setProjects(pData.projects || []);
      }
      if (capRes.ok) {
        const cData = await capRes.json();
        setCapsules(cData.capsules || []);
      }
    } finally {
      setLoadingList(false);
    }
  }, [selectedProjectId, searchQuery, sourceFilter]);

  const userId = user?.id;

  useEffect(() => {
    if (userId) {
      loadWorkspace();
    }
  }, [userId, loadWorkspace]);

  async function openCapsule(id: string) {
    const res = await fetch(`/api/capsules/${id}`);
    if (!res.ok) return;
    const data = await res.json();
    setEditorState({
      recordId: data.capsule.id,
      content: data.capsule.content,
      isAuthoritative: Boolean(data.capsule.isAuthoritative),
      versions: data.versions || [],
      logs: data.logs || [],
    });
    setActiveView("editor");
  }

  function startNewCapsule() {
    setEditorState({
      content: createEmptyCapsule("New Project"),
      isAuthoritative: true,
      versions: [],
      logs: [],
    });
    setActiveView("editor");
  }

  async function copyQuickPrompt(item: CapsuleListItem) {
    const res = await fetch(`/api/capsules/${item.id}`);
    if (!res.ok) return;
    const data = await res.json();
    const prompt = buildResumePrompt(data.capsule.content, "Generic");
    await navigator.clipboard.writeText(prompt);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(""), 1800);
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setCapsules([]);
    setProjects([]);
    setEditorState(null);
  }

  if (!user) {
    return <LandingPage />;
  }

  const totalAuthoritative = capsules.filter((c) => c.isAuthoritative).length;
  const avgHealth =
    capsules.length > 0
      ? Math.round(capsules.reduce((acc, c) => acc + c.healthScore, 0) / capsules.length)
      : 0;

  return (
    <div className="min-h-screen bg-[#f8f9fa] flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-64 shrink-0 bg-white border-b md:border-b-0 md:border-r border-slate-200 flex flex-col justify-between">
        <div className="p-4 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <BrandMark size={22} />
              <div>
                <div className="text-sm font-semibold tracking-tight text-slate-900">
                  CAPSULE
                </div>
                <div className="text-[10px] font-mono text-slate-500">
                  {databaseInfo.provider}
                </div>
              </div>
            </div>
          </div>

          <nav className="space-y-1 text-xs">
            <button
              type="button"
              onClick={() => setActiveView("library")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded font-medium cursor-pointer ${
                activeView === "library"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Capsule Library
            </button>
            <button
              type="button"
              onClick={startNewCapsule}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded font-medium cursor-pointer ${
                activeView === "editor" && !editorState?.recordId
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              New Capsule Builder
            </button>
            <button
              type="button"
              onClick={() => setActiveView("extract")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded font-medium cursor-pointer ${
                activeView === "extract"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Extract from Transcript
            </button>
            <button
              type="button"
              onClick={() => setActiveView("import")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded font-medium cursor-pointer ${
                activeView === "import"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <FileUp className="w-3.5 h-3.5" />
              Import Markdown (.md)
            </button>
            <button
              type="button"
              onClick={() => setActiveView("merge")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded font-medium cursor-pointer ${
                activeView === "merge"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <GitMerge className="w-3.5 h-3.5" />
              Merge Versions
            </button>
            <button
              type="button"
              onClick={() => setActiveView("extension")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded font-medium cursor-pointer ${
                activeView === "extension"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Puzzle className="w-3.5 h-3.5" />
              Chrome Extension & API
            </button>
            <button
              type="button"
              onClick={() => setActiveView("skills")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded font-medium cursor-pointer ${
                activeView === "skills"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Skills Library
            </button>
            <button
              type="button"
              onClick={() => setActiveView("providers")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded font-medium cursor-pointer ${
                activeView === "providers"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              AI Integrations
            </button>
            <button
              type="button"
              onClick={() => setActiveView("usage")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded font-medium cursor-pointer ${
                activeView === "usage"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              Usage Intelligence
            </button>
            <button
              type="button"
              onClick={() => setActiveView("storage")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded font-medium cursor-pointer ${
                activeView === "storage"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              Database & Storage
            </button>
            <button
              type="button"
              onClick={() => setActiveView("security")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded font-medium cursor-pointer ${
                activeView === "security"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Security & Privacy
            </button>
            <button
              type="button"
              onClick={() => setActiveView("workflows")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded font-medium cursor-pointer ${
                activeView === "workflows"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Workflows
            </button>
            {user.role === "admin" && !user.isDemo && (
              <button
                type="button"
                onClick={() => setActiveView("admin")}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded font-medium cursor-pointer ${
                  activeView === "admin"
                    ? "bg-slate-100 text-slate-900"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Admin Users
              </button>
            )}
          </nav>

          {/* Projects filter */}
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400 px-1">
              <span className="flex items-center gap-1">
                <FolderKanban className="w-3 h-3" /> Projects
              </span>
              {selectedProjectId && (
                <button
                  type="button"
                  onClick={() => setSelectedProjectId("")}
                  className="text-teal-700 hover:underline normal-case cursor-pointer"
                >
                  All
                </button>
              )}
            </div>
            <div className="space-y-1">
              {projects.length === 0 ? (
                <p className="text-xs text-slate-400 px-2">No projects yet</p>
              ) : (
                projects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedProjectId(p.id === selectedProjectId ? "" : p.id);
                      setActiveView("library");
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded text-xs flex items-center justify-between cursor-pointer ${
                      selectedProjectId === p.id
                        ? "bg-teal-50 text-teal-900 font-medium"
                        : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <span className="truncate pr-2">{p.name}</span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {p.capsuleCount}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Account footer */}
        <div className="p-4 border-t border-slate-200 flex items-center justify-between text-xs">
          <div className="min-w-0">
            <div className="font-medium text-slate-900 truncate">{user.name}</div>
            <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="text-slate-400 hover:text-slate-800 p-1.5 rounded cursor-pointer"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="flex-1 min-w-0 p-5 md:p-6 space-y-5">
        {activeView === "library" && (
          <>
            {/* Top summary strip (quiet, typographic, no slop cards) */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h1 className="text-lg font-semibold text-slate-900">
                  Private Capsule Library
                </h1>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 mt-1 font-mono">
                  <span>
                    Projects: <strong className="text-slate-900">{projects.length}</strong>
                  </span>
                  <span>
                    Capsules: <strong className="text-slate-900">{capsules.length}</strong>
                  </span>
                  <span>
                    Authoritative: <strong className="text-teal-800">{totalAuthoritative}</strong>
                  </span>
                  <span>
                    Avg Readiness: <strong className="text-slate-900">{avgHealth}%</strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveView("extract")}
                  className="inline-flex items-center gap-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium px-3 py-2 rounded cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-teal-700" />
                  Extract Transcript
                </button>
                <button
                  type="button"
                  onClick={startNewCapsule}
                  className="inline-flex items-center gap-1.5 bg-teal-800 hover:bg-teal-900 text-white text-xs font-medium px-3.5 py-2 rounded cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Capsule
                </button>
              </div>
            </div>

            {/* Search & Filters */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search capsules by project, ID, decision, error, or file..."
                  className="w-full bg-white border border-slate-300 rounded pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-teal-700"
                />
              </div>
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="bg-white border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-700"
              >
                <option value="ALL">All AI Sources</option>
                {AI_PLATFORMS.map((ai) => (
                  <option key={ai} value={ai}>
                    {ai}
                  </option>
                ))}
              </select>
            </div>

            {/* Capsule Table */}
            <div className="border border-slate-200 bg-white rounded-md overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-mono uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-3.5 font-medium">Capsule</th>
                    <th className="py-2.5 px-3.5 font-medium">Project</th>
                    <th className="py-2.5 px-3.5 font-medium">Source AI</th>
                    <th className="py-2.5 px-3.5 font-medium">Capture</th>
                    <th className="py-2.5 px-3.5 font-medium text-right">Readiness</th>
                    <th className="py-2.5 px-3.5 font-medium">Updated</th>
                    <th className="py-2.5 px-3.5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingList && capsules.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        Loading capsules...
                      </td>
                    </tr>
                  ) : capsules.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500 space-y-2">
                        <div>No capsules match the current filter.</div>
                        <button
                          type="button"
                          onClick={startNewCapsule}
                          className="text-teal-800 hover:underline font-medium cursor-pointer"
                        >
                          Create your first capsule
                        </button>
                      </td>
                    </tr>
                  ) : (
                    capsules.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3.5 font-mono">
                          <button
                            type="button"
                            onClick={() => openCapsule(c.id)}
                            className="font-medium text-slate-900 hover:text-teal-800 hover:underline cursor-pointer"
                          >
                            {c.capsuleCode}
                          </button>
                          <div className="text-[11px] text-slate-500">v{c.version}</div>
                        </td>
                        <td className="py-2.5 px-3.5">
                          <div className="font-medium text-slate-900">{c.projectName}</div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[11px] font-mono text-slate-500">
                              {c.status}
                            </span>
                            {c.isAuthoritative && (
                              <span className="text-[10px] font-medium bg-teal-50 text-teal-800 border border-teal-200 px-1.5 py-0.2 rounded">
                                Authoritative
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3.5 text-slate-700">{c.sourceAi}</td>
                        <td className="py-2.5 px-3.5 font-mono text-[11px] text-slate-600">
                          {c.captureMethod}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono">
                          <span
                            className={
                              c.healthScore >= 80
                                ? "text-teal-800 font-medium"
                                : c.healthScore >= 50
                                  ? "text-amber-700"
                                  : "text-rose-700"
                            }
                          >
                            {c.healthScore}%
                          </span>
                        </td>
                        <td className="py-2.5 px-3.5 font-mono text-[11px] text-slate-500">
                          {c.updatedAt.slice(0, 10)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => copyQuickPrompt(c)}
                            className="inline-flex items-center gap-1 border border-slate-200 bg-white hover:bg-slate-50 px-2 py-1 rounded text-[11px] text-slate-700 cursor-pointer"
                            title="Copy continuation prompt"
                          >
                            <Copy className="w-3 h-3" />
                            {copiedId === c.id ? "Copied" : "Prompt"}
                          </button>
                          <a
                            href={`/api/capsules/${c.id}/export?format=md`}
                            className="inline-flex items-center gap-1 border border-slate-200 bg-white hover:bg-slate-50 px-2 py-1 rounded text-[11px] text-slate-700"
                            title="Download Markdown"
                          >
                            <Download className="w-3 h-3" />
                            .md
                          </a>
                          <button
                            type="button"
                            onClick={() => openCapsule(c.id)}
                            className="inline-flex items-center border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1 rounded text-[11px] font-medium text-slate-900 cursor-pointer"
                          >
                            Open
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {activeView === "editor" && editorState && (
          <CapsuleEditor
            key={editorState.recordId || editorState.content.capsuleId}
            recordId={editorState.recordId}
            initialContent={editorState.content}
            isAuthoritative={editorState.isAuthoritative}
            versions={editorState.versions}
            logs={editorState.logs}
            onBack={() => {
              setActiveView("library");
              loadWorkspace();
            }}
            onSelectVersion={openCapsule}
            onSaved={(savedId) => {
              loadWorkspace();
              openCapsule(savedId);
            }}
            onDeleted={() => {
              setEditorState(null);
              setActiveView("library");
              loadWorkspace();
            }}
          />
        )}

        {activeView === "extract" && (
          <TranscriptExtractorTool
            onExtracted={(extracted) => {
              setEditorState({
                content: extracted,
                isAuthoritative: true,
                versions: [],
                logs: [],
              });
              setActiveView("editor");
            }}
          />
        )}

        {activeView === "import" && (
          <ImportMarkdownTool
            onImported={(savedId) => {
              loadWorkspace();
              openCapsule(savedId);
            }}
          />
        )}

        {activeView === "merge" && (
          <MergeCapsulesTool
            capsules={capsules}
            onMerged={(savedId) => {
              loadWorkspace();
              openCapsule(savedId);
            }}
          />
        )}

        {activeView === "extension" && (
          <ExtensionAndTokensTool
            tokens={tokens}
            databaseInfo={databaseInfo}
            onTokensChanged={loadWorkspace}
          />
        )}

        {activeView === "skills" && <SkillsPanel />}
        {activeView === "providers" && <ProvidersPanel />}
        {activeView === "usage" && <UsagePanel />}
        {activeView === "storage" && <StoragePanel />}
        {activeView === "security" && <SecurityPanel onAccountDeleted={handleLogout} />}
        {activeView === "workflows" && <WorkflowsPanel />}
        {activeView === "admin" && user.role === "admin" && !user.isDemo && <AdminUsersPanel />}
      </main>
    </div>
  );
}
