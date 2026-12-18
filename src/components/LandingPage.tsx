"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  Cpu,
  Database,
  Layers,
  Lock,
  Puzzle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { BrandMark } from "./BrandMark";

export function LandingPage() {
  const router = useRouter();
  const [demoLoading, setDemoLoading] = useState(false);

  async function handleExploreDemo() {
    setDemoLoading(true);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      if (res.ok) {
        router.push("/");
        router.refresh();
      }
    } finally {
      setDemoLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f8f9fa] text-slate-900">
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-semibold tracking-tight text-slate-900">CAPSULE</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleExploreDemo}
              disabled={demoLoading}
              className="px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {demoLoading ? "Launching..." : "Explore Demo"}
            </button>
            <Link
              href="/login"
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
            >
              Login
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-16 space-y-20">
        <section className="text-center max-w-3xl mx-auto space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-medium">
            Free Forever · Open Source · Privacy First
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-slate-900">
            One Platform. Many AI Systems. No Lock-in.
          </h1>
          <p className="text-lg text-slate-600">
            Your AI context, skills, workflows, and data should move with you. CAPSULE gives you
            control over your AI ecosystem.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 text-white font-medium text-sm hover:bg-slate-800"
            >
              Login to Workspace <ArrowRight className="w-4 h-4" />
            </Link>
            <button
              onClick={handleExploreDemo}
              disabled={demoLoading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-800 font-medium text-sm hover:bg-slate-50 disabled:opacity-50"
            >
              {demoLoading ? "Launching Demo..." : "Explore Isolated Demo"}
            </button>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              icon: Layers,
              title: "Context Portability",
              desc: "Capture, version, merge, and export structured Markdown & JSON capsules across AI sessions.",
            },
            {
              icon: Cpu,
              title: "Universal AI Integrations",
              desc: "Chrome MV3 adapters for ChatGPT, Claude, Gemini, Grok, and DeepSeek with honest capability reporting.",
            },
            {
              icon: Sparkles,
              title: "AI Skills Engine",
              desc: "Load public GitHub SKILL.md files ephemerally with security inspection and HMAC-signed risk approval.",
            },
            {
              icon: Activity,
              title: "Usage Intelligence",
              desc: "Track estimated token usage, context-window utilization, and quota-limit events.",
            },
            {
              icon: Layers,
              title: "Workflow Automation",
              desc: "Define and execute sequential multi-step AI procedures with audit logging.",
            },
            {
              icon: Database,
              title: "Database & Storage",
              desc: "Local-first SQLite and verified remote Turso/libSQL, with AES-256-GCM encrypted connection storage.",
            },
            {
              icon: Puzzle,
              title: "Browser Extension",
              desc: "Detect quota limits in-chat, capture conversations, and inject continuation prompts.",
            },
            {
              icon: ShieldCheck,
              title: "Security & Privacy",
              desc: "Admin-controlled onboarding, mandatory TOTP MFA, secret redaction, and permanent account deletion.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-2"
            >
              <item.icon className="w-5 h-5 text-teal-600" />
              <h2 className="font-semibold text-slate-900 text-sm">{item.title}</h2>
              <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </section>

        <section className="bg-white border border-slate-200 rounded-2xl p-8 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-2">
            <Lock className="w-5 h-5 text-slate-800" />
            <h3 className="font-semibold text-slate-900">Admin-Controlled Access</h3>
            <p className="text-xs text-slate-600">
              Public self-registration is disabled. Administrators invite users, who set a strong
              12+ character password and enroll an authenticator app (TOTP).
            </p>
          </div>
          <div className="space-y-2">
            <Database className="w-5 h-5 text-slate-800" />
            <h3 className="font-semibold text-slate-900">Your Data, Your Storage</h3>
            <p className="text-xs text-slate-600">
              Runs locally with SQLite or serverless with Turso/libSQL. Export your entire account
              as JSON or delete it permanently at any time.
            </p>
          </div>
          <div className="space-y-2">
            <ShieldCheck className="w-5 h-5 text-slate-800" />
            <h3 className="font-semibold text-slate-900">Free Forever</h3>
            <p className="text-xs text-slate-600">
              No subscriptions, no paywalls, and no mandatory paid third-party services. Self-host
              freely.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-8 text-center text-xs text-slate-500">
        CAPSULE — AI Context Portability · Free Forever · Open Source
      </footer>
    </div>
  );
}
