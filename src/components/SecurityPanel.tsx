"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, ShieldCheck, Trash2 } from "lucide-react";

interface AuditEvent {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details: string;
  createdAt: string;
}

export function SecurityPanel({ onAccountDeleted }: { onAccountDeleted: () => void }) {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  const loadAudit = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/security/audit");
      const data = await res.json();
      if (res.ok) setEvents(data.events || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAudit();
  }, [loadAudit]);

  async function handleDeleteAccount() {
    if (
      !confirm(
        "Permanently delete your account and ALL capsules, projects, skills, tokens, and logs? This cannot be undone."
      )
    ) {
      return;
    }
    setDeleting(true);
    try {
      const res = await fetch("/api/security/account", { method: "DELETE" });
      if (res.ok) {
        onAccountDeleted();
      }
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-teal-600" /> Security & Privacy Center
        </h2>
        <p className="text-sm text-slate-500">
          Export all your data, review security audit events, or permanently delete your account.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="font-medium text-slate-900 text-sm">Full Account Data Export</div>
          <p className="text-xs text-slate-500">
            Download all projects, capsules, continuation logs, skills, and usage events as JSON.
          </p>
          <a
            href="/api/security/export"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" /> Export All Data (.json)
          </a>
        </div>

        <div className="bg-white border border-red-200 rounded-xl p-4 space-y-2">
          <div className="font-medium text-red-700 text-sm">Permanent Account Deletion</div>
          <p className="text-xs text-slate-500">
            Permanently deletes your account and cascades across all capsules, versions, skills, and tokens.
          </p>
          <button
            onClick={handleDeleteAccount}
            disabled={deleting}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" /> {deleting ? "Deleting..." : "Delete Account Permanently"}
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="font-medium text-slate-900 text-sm">Recent Security Audit Events</div>
        {loading ? (
          <div className="text-xs text-slate-500">Loading audit log...</div>
        ) : events.length === 0 ? (
          <div className="text-xs text-slate-500">No audit events recorded yet.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {events.map((ev) => (
              <div key={ev.id} className="py-2 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-medium text-slate-800">{ev.action}</span>{" "}
                  <span className="text-slate-500">({ev.resourceType})</span>
                  {ev.details && <div className="text-slate-500">{ev.details}</div>}
                </div>
                <span className="text-slate-400">{new Date(ev.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
