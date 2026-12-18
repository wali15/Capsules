import fs from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

const url = (process.env.TURSO_DATABASE_URL || "").trim() || "file:./data/capsules.db";
const authToken = (process.env.TURSO_AUTH_TOKEN || "").trim() || undefined;

if (url.startsWith("file:")) {
  const filePath = url.replace(/^file:/, "");
  const dir = path.dirname(path.resolve(process.cwd(), filePath));
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

const globalForDb = globalThis as unknown as {
  libsqlClient?: Client;
  dbInitialized?: Promise<void>;
};

export const client =
  globalForDb.libsqlClient ??
  createClient({
    url,
    authToken,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.libsqlClient = client;
}

export const db = drizzle(client, { schema });

export async function ensureDbReady(): Promise<void> {
  if (!globalForDb.dbInitialized) {
    globalForDb.dbInitialized = (async () => {
      if (url.startsWith("file:")) {
        await client.execute("PRAGMA busy_timeout = 5000");
        await client.execute("PRAGMA foreign_keys = ON");
      }
      try {
        await client.execute("SELECT role, totp_enabled FROM users LIMIT 1");
        return;
      } catch {
        // Table or new columns do not exist yet; initialize/migrate schema below.
      }
      const pragmaPrefix = url.startsWith("file:")
        ? "PRAGMA busy_timeout = 5000;\nPRAGMA foreign_keys = ON;\n"
        : "";
      await client.executeMultiple(`
        ${pragmaPrefix}CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY NOT NULL,
          email TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS api_tokens (
          id TEXT PRIMARY KEY NOT NULL,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          label TEXT NOT NULL,
          token_hash TEXT NOT NULL UNIQUE,
          prefix TEXT NOT NULL,
          last_used_at TEXT,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS projects (
          id TEXT PRIMARY KEY NOT NULL,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          slug TEXT NOT NULL,
          name TEXT NOT NULL,
          platform TEXT NOT NULL DEFAULT '',
          project_type TEXT NOT NULL DEFAULT '',
          objective TEXT NOT NULL DEFAULT '',
          authoritative_capsule_id TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS capsules (
          id TEXT PRIMARY KEY NOT NULL,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          capsule_code TEXT NOT NULL,
          version TEXT NOT NULL DEFAULT '0.1.0',
          capsule_version TEXT NOT NULL DEFAULT '1.0',
          source_ai TEXT NOT NULL DEFAULT 'ChatGPT',
          status TEXT NOT NULL DEFAULT 'in_progress',
          capture_method TEXT NOT NULL DEFAULT 'manual',
          parent_capsule_id TEXT,
          is_authoritative INTEGER NOT NULL DEFAULT 1,
          content_json TEXT NOT NULL,
          markdown TEXT NOT NULL,
          health_score INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS continuation_logs (
          id TEXT PRIMARY KEY NOT NULL,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          capsule_id TEXT NOT NULL REFERENCES capsules(id) ON DELETE CASCADE,
          from_ai TEXT NOT NULL,
          to_ai TEXT NOT NULL DEFAULT '',
          event_type TEXT NOT NULL,
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS skills (
          id TEXT PRIMARY KEY NOT NULL,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          slug TEXT NOT NULL,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL DEFAULT 'software-development',
          version TEXT NOT NULL DEFAULT '1.0.0',
          compatibility TEXT NOT NULL DEFAULT 'prompt',
          invocation_mode TEXT NOT NULL DEFAULT 'user',
          enabled INTEGER NOT NULL DEFAULT 1,
          instructions TEXT NOT NULL,
          source_url TEXT NOT NULL DEFAULT '',
          security_findings_json TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS usage_events (
          id TEXT PRIMARY KEY NOT NULL,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          platform TEXT NOT NULL,
          model TEXT NOT NULL DEFAULT 'unknown',
          message_count INTEGER NOT NULL DEFAULT 0,
          estimated_tokens INTEGER NOT NULL DEFAULT 0,
          context_window_limit INTEGER NOT NULL DEFAULT 128000,
          measurement_type TEXT NOT NULL DEFAULT 'estimated',
          limit_reached INTEGER NOT NULL DEFAULT 0,
          reset_at TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS audit_logs (
          id TEXT PRIMARY KEY NOT NULL,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          action TEXT NOT NULL,
          resource_type TEXT NOT NULL,
          resource_id TEXT NOT NULL DEFAULT '',
          details TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS workflows (
          id TEXT PRIMARY KEY NOT NULL,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          steps_json TEXT NOT NULL DEFAULT '[]',
          enabled INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS database_connections (
          id TEXT PRIMARY KEY NOT NULL,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          kind TEXT NOT NULL,
          host_preview TEXT NOT NULL DEFAULT '',
          encrypted_uri TEXT NOT NULL DEFAULT '',
          assigned_resources TEXT NOT NULL DEFAULT 'capsules',
          status TEXT NOT NULL DEFAULT 'configured',
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS workflow_runs (
          id TEXT PRIMARY KEY NOT NULL,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          workflow_id TEXT NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
          status TEXT NOT NULL DEFAULT 'completed',
          step_results_json TEXT NOT NULL DEFAULT '[]',
          started_at TEXT NOT NULL,
          completed_at TEXT NOT NULL DEFAULT ''
        );
        CREATE INDEX IF NOT EXISTS idx_capsules_user_updated ON capsules(user_id, updated_at DESC);
        CREATE INDEX IF NOT EXISTS idx_projects_user_updated ON projects(user_id, updated_at DESC);
        CREATE INDEX IF NOT EXISTS idx_skills_user_updated ON skills(user_id, updated_at DESC);
        CREATE INDEX IF NOT EXISTS idx_usage_user_created ON usage_events(user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_audit_user_created ON audit_logs(user_id, created_at DESC);
      `);
      await client
        .execute("ALTER TABLE database_connections ADD COLUMN encrypted_uri TEXT NOT NULL DEFAULT ''")
        .catch(() => {});
      const userCols = [
        "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'",
        "ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active'",
        "ALTER TABLE users ADD COLUMN totp_secret_enc TEXT NOT NULL DEFAULT ''",
        "ALTER TABLE users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE users ADD COLUMN recovery_codes_json TEXT NOT NULL DEFAULT '[]'",
        "ALTER TABLE users ADD COLUMN invite_token_hash TEXT NOT NULL DEFAULT ''",
        "ALTER TABLE users ADD COLUMN invite_expires_at TEXT NOT NULL DEFAULT ''",
      ];
      for (const sql of userCols) {
        await client.execute(sql).catch(() => {});
      }
    })();
  }
  await globalForDb.dbInitialized;
}

export function getDatabaseTargetInfo() {
  const isTurso = url.startsWith("libsql://") || url.startsWith("https://");
  return {
    provider: isTurso ? "Turso Cloud (libSQL)" : "Local SQLite (libSQL)",
    urlPreview: isTurso ? url.replace(/\/\/.*@/, "//***@") : url,
  };
}
