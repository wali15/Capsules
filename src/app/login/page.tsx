"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "activate">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);

  const [inviteToken, setInviteToken] = useState("");
  const [totpSecret, setTotpSecret] = useState("");
  const [otpauthUri, setOtpauthUri] = useState("");
  const [issuedRecoveryCodes, setIssuedRecoveryCodes] = useState<string[]>([]);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          totpCode: totpCode || undefined,
          recoveryCode: recoveryCode || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.mfaRequired) setMfaRequired(true);
        setError(data.error || "Invalid credentials.");
        return;
      }
      router.push("/");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function handleActivate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inviteToken,
          password,
          totpSecret: totpSecret || undefined,
          totpCode: totpCode || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Activation failed.");
        return;
      }
      if (data.step === "mfa_enrollment") {
        setTotpSecret(data.totpSecret);
        setOtpauthUri(data.otpauthUri);
        return;
      }
      if (data.recoveryCodes) {
        setIssuedRecoveryCodes(data.recoveryCodes);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f8f9fa] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BrandMark />
            <span className="font-semibold text-slate-900">CAPSULE</span>
          </div>
          <Link href="/" className="text-xs text-slate-500 hover:text-slate-900">
            ← Back to Home
          </Link>
        </div>

        <div className="flex gap-2 border-b border-slate-100 pb-3 text-xs font-medium">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
            }}
            className={`px-3 py-1.5 rounded-lg ${
              mode === "login" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("activate");
              setError("");
            }}
            className={`px-3 py-1.5 rounded-lg ${
              mode === "activate" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Activate Invite
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        {issuedRecoveryCodes.length > 0 ? (
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-medium">
              Account activated & MFA enabled. Save these single-use recovery codes now:
            </div>
            <div className="grid grid-cols-2 gap-1.5 font-mono bg-slate-50 p-3 rounded-lg border border-slate-200">
              {issuedRecoveryCodes.map((c) => (
                <div key={c}>{c}</div>
              ))}
            </div>
            <button
              onClick={() => {
                router.push("/");
                router.refresh();
              }}
              className="w-full py-2 rounded-lg bg-slate-900 text-white font-medium"
            >
              Continue to Dashboard
            </button>
          </div>
        ) : mode === "login" ? (
          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
              <div className="relative">
                <input
                  required
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mfaRequired && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800">
                  <ShieldCheck className="w-4 h-4 text-teal-600" /> Authenticator Verification
                </div>
                <input
                  placeholder="6-digit authenticator code"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                />
                <input
                  placeholder="Or single-use recovery code"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleActivate} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Administrator Invite Token
              </label>
              <input
                required
                placeholder="inv_..."
                value={inviteToken}
                onChange={(e) => setInviteToken(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                New Strong Password (12+ chars, upper/lower/number/symbol)
              </label>
              <div className="relative">
                <input
                  required
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm pr-9"
                />
                <button
                  type="button"
                  aria-label="Toggle password visibility"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {password.length > 0 && (
                <div className="mt-1.5 flex items-center gap-2 text-[11px]">
                  <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        password.length >= 12 &&
                        /[A-Z]/.test(password) &&
                        /[a-z]/.test(password) &&
                        /[0-9]/.test(password) &&
                        /[^A-Za-z0-9]/.test(password)
                          ? "w-full bg-emerald-600"
                          : password.length >= 8
                            ? "w-2/3 bg-amber-500"
                            : "w-1/3 bg-red-500"
                      }`}
                    />
                  </div>
                  <span className="text-slate-500 tabular-nums">{password.length}/12+</span>
                </div>
              )}
            </div>
            {totpSecret && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div className="font-medium text-slate-800 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-teal-600" /> Enroll Authenticator App
                </div>
                <div className="text-slate-600">
                  Add this manual setup key in Google Authenticator, Aegis, or 1Password:
                </div>
                <div className="font-mono bg-white p-2 rounded border border-slate-200 break-all">
                  {totpSecret}
                </div>
                <div className="text-[11px] text-slate-400 break-all">{otpauthUri}</div>
                <input
                  required
                  placeholder="Enter 6-digit code to verify"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono bg-white"
                />
              </div>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
            >
              {loading
                ? "Processing..."
                : totpSecret
                  ? "Verify MFA & Activate Account"
                  : "Continue to MFA Setup"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
