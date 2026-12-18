"use client";

import { useCallback, useEffect, useState } from "react";
import { Shield, Trash2, UserPlus } from "lucide-react";

interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  totpEnabled: boolean;
  createdAt: string;
}

export function AdminUsersPanel() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"user" | "admin">("user");
  const [inviteResult, setInviteResult] = useState<{ email: string; inviteToken: string } | null>(
    null
  );

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/users");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load users");
      setUsers(data.users || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInviteResult(null);
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, name, role }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to invite user");
      return;
    }
    setInviteResult({ email: data.email, inviteToken: data.inviteToken });
    setEmail("");
    setName("");
    await loadUsers();
  }

  async function updateUser(id: string, patch: Record<string, unknown>) {
    const res = await fetch(`/api/admin/users/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) await loadUsers();
  }

  async function deleteUser(id: string) {
    if (!confirm("Permanently delete this user and all their data?")) return;
    const res = await fetch(`/api/admin/users/${id}`, { method: "DELETE" });
    if (res.ok) await loadUsers();
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
          <Shield className="w-5 h-5 text-teal-600" /> Admin User Management
        </h2>
        <p className="text-sm text-slate-500">
          Invite users, enforce authenticator MFA, suspend/reactivate accounts, or delete users.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleInvite} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="text-sm font-medium text-slate-800 flex items-center gap-1.5">
          <UserPlus className="w-4 h-4" /> Invite New User
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            required
            type="email"
            placeholder="user@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
          <input
            required
            placeholder="Full Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as "user" | "admin")}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
          >
            <option value="user">User</option>
            <option value="admin">Administrator</option>
          </select>
        </div>
        <button
          type="submit"
          className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-medium hover:bg-slate-800"
        >
          Generate Invite Token
        </button>

        {inviteResult && (
          <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs space-y-1">
            <div className="font-medium text-teal-900">
              Invite created for {inviteResult.email} (share securely):
            </div>
            <div className="font-mono bg-white p-2 rounded border border-teal-200 break-all">
              {inviteResult.inviteToken}
            </div>
          </div>
        )}
      </form>

      {loading ? (
        <div className="text-sm text-slate-500">Loading users...</div>
      ) : (
        <div className="grid gap-2">
          {users.map((u) => (
            <div
              key={u.id}
              className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div>
                <span className="font-semibold text-slate-900">{u.name}</span>{" "}
                <span className="text-slate-500">({u.email})</span>
                <div className="text-slate-400">
                  Role: {u.role} · Status: {u.status} · MFA: {u.totpEnabled ? "Enabled" : "Pending"}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() =>
                    updateUser(u.id, { status: u.status === "suspended" ? "active" : "suspended" })
                  }
                  className="px-2.5 py-1 rounded border border-slate-300 hover:bg-slate-50"
                >
                  {u.status === "suspended" ? "Reactivate" : "Suspend"}
                </button>
                <button
                  onClick={() => updateUser(u.id, { resetMfa: true })}
                  className="px-2.5 py-1 rounded border border-slate-300 hover:bg-slate-50"
                >
                  Reset MFA
                </button>
                <button
                  onClick={() => deleteUser(u.id)}
                  className="p-1 text-slate-400 hover:text-red-600"
                  title="Delete user"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
