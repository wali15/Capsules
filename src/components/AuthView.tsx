"use client";

import { useState } from "react";
import { ArrowRight, KeyRound, ShieldCheck } from "lucide-react";
import { BrandMark } from "./BrandMark";

interface AuthViewProps {
  databaseInfo: { provider: string; urlPreview: string };
  onAuthenticated: () => void;
}

export function AuthView({ databaseInfo, onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email, password }
          : { email, name, password, seedSample: true };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed");
        return;
      }
      onAuthenticated();
    } catch {
      setError("Network error while connecting to local server.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin() {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error || "Could not launch demo workspace");
        return;
      }
      onAuthenticated();
    } catch {
      setError("Network error while starting demo workspace.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f8f9fa] flex flex-col justify-between">
      <header className="border-b border-slate-200 bg-white px-6 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <BrandMark size={24} />
          <span className="font-semibold tracking-tight text-slate-900">CAPSULE</span>
          <span className="text-xs font-mono text-slate-500 border border-slate-200 px-2 py-0.5 rounded">
            v1.0
          </span>
        </div>
        <div className="text-xs font-mono text-slate-500">
          Storage: <span className="text-slate-800">{databaseInfo.provider}</span>
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <section className="lg:col-span-7 space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-mono uppercase tracking-wider text-teal-800">
              AI Context Portability System
            </p>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900 leading-tight">
              Your AI work. Your context. Anywhere.
            </h1>
            <p className="text-slate-600 text-sm leading-relaxed max-w-xl">
              When one AI platform hits its usage limit mid-task, export a structured,
              continuation-ready Markdown capsule and resume immediately on ChatGPT,
              Claude, Gemini, or your local coding agent without restarting.
            </p>
          </div>

          <div className="border border-slate-200 bg-white rounded-md divide-y divide-slate-200">
            <div className="px-4 py-3 flex items-center justify-between text-xs font-mono text-slate-500 bg-slate-50">
              <span>CAPSULE PAYLOAD SPECIFICATION</span>
              <span>13 SECTIONS · YAML + MARKDOWN</span>
            </div>
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-700">
              <div className="border border-slate-200 rounded p-3 space-y-1">
                <div className="font-semibold text-slate-900">Verified vs Unverified</div>
                <p className="text-slate-600">
                  Separates tested facts from assumptions and proposed edits so the next AI
                  never hallucinates completion.
                </p>
              </div>
              <div className="border border-slate-200 rounded p-3 space-y-1">
                <div className="font-semibold text-slate-900">Decision Lineage</div>
                <p className="text-slate-600">
                  Marks superseded choices instead of erasing them, keeping one authoritative
                  capsule per project.
                </p>
              </div>
              <div className="border border-slate-200 rounded p-3 space-y-1">
                <div className="font-semibold text-slate-900">Chrome MV3 Extension</div>
                <p className="text-slate-600">
                  Captures visible turns and detects quota-limit notices on ChatGPT, Claude,
                  and Gemini with explicit permission.
                </p>
              </div>
              <div className="border border-slate-200 rounded p-3 space-y-1">
                <div className="font-semibold text-slate-900">Secret & Injection Guard</div>
                <p className="text-slate-600">
                  Redacts API keys/tokens automatically and flags suspicious directives when
                  importing external Markdown.
                </p>
              </div>
            </div>
          </div>

          <div className="border border-teal-800/20 bg-teal-50/60 rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-sm font-semibold text-slate-900">
                Try immediately with the Haven Plugin sample capsule
              </div>
              <p className="text-xs text-slate-600">
                Seeds a local demo account with <span className="font-mono">haven-001</span> (v0.3.7)
                ready to edit, export, and test with the Chrome extension.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={loading}
              className="shrink-0 inline-flex items-center gap-2 bg-teal-800 hover:bg-teal-900 text-white text-xs font-medium px-4 py-2.5 rounded transition-colors disabled:opacity-50 cursor-pointer"
            >
              Launch Demo Workspace
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        <section className="lg:col-span-5 border border-slate-200 bg-white rounded-md p-6 space-y-5">
          <div className="flex border-b border-slate-200 -mx-6 px-6 pb-3 gap-5 text-sm">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
              }}
              className={`pb-1 font-medium cursor-pointer ${
                mode === "login"
                  ? "text-slate-900 border-b-2 border-teal-800 -mb-[13px]"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
              }}
              className={`pb-1 font-medium cursor-pointer ${
                mode === "register"
                  ? "text-slate-900 border-b-2 border-teal-800 -mb-[13px]"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:outline-none focus:border-teal-700"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:outline-none focus:border-teal-700"
              />
            </div>

            {error && (
              <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium px-4 py-2.5 rounded transition-colors disabled:opacity-50 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              {loading
                ? "Please wait..."
                : mode === "login"
                  ? "Sign in to private library"
                  : "Create private account"}
            </button>
          </form>

          <div className="pt-2 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
            <span>Capsules are private to your account and stored in {databaseInfo.provider}.</span>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white px-6 py-3 text-xs text-slate-500 flex items-center justify-between">
        <span>CAPSULE · AI-independent context portability</span>
        <span className="font-mono">{databaseInfo.urlPreview}</span>
      </footer>
    </div>
  );
}
