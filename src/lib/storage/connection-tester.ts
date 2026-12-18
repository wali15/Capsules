import path from "node:path";
import { createClient } from "@libsql/client";
import { Client as PgClient } from "pg";
import { extractHostname, resolveAndValidateHost } from "@/lib/security/ssrf";

export interface ConnectionTestResult {
  ok: boolean;
  latencyMs: number;
  error?: string;
}

export async function testDatabaseConnection(params: {
  kind: string;
  connectionUri: string;
  authToken?: string;
  allowLoopbackForTest?: boolean;
}): Promise<ConnectionTestResult> {
  const start = Date.now();
  const uri = params.connectionUri.trim();
  if (!uri) {
    return { ok: false, latencyMs: 0, error: "Connection URI is required." };
  }

  if (params.kind === "sqlite") {
    const dataDir = path.resolve(process.cwd(), "data");
    const filePath = path.resolve(process.cwd(), uri.replace(/^file:/, ""));
    if (!filePath.startsWith(dataDir + path.sep)) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        error: "Local SQLite paths must reside inside the application data/ directory.",
      };
    }
  } else {
    const ssrf = params.allowLoopbackForTest
      ? { ok: true, resolvedIps: ["127.0.0.1"] }
      : await resolveAndValidateHost(uri);
    if (!ssrf.ok || !ssrf.resolvedIps?.length) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        error: ssrf.reason || "Blocked or unresolvable host.",
      };
    }

    if (params.kind === "postgresql") {
      const parsed = new URL(uri);
      const port = parsed.port ? Number(parsed.port) : 5432;
      const hostname = extractHostname(uri).hostname || parsed.hostname;
      const requireTls = parsed.searchParams.get("sslmode") !== "disable";
      const pgClient = new PgClient({
        host: ssrf.resolvedIps[0],
        port,
        user: decodeURIComponent(parsed.username || "postgres"),
        password: decodeURIComponent(parsed.password || ""),
        database: parsed.pathname.replace(/^\//, "") || "postgres",
        ssl: requireTls ? { rejectUnauthorized: true, servername: hostname } : false,
        connectionTimeoutMillis: 5000,
        query_timeout: 5000,
      });

      try {
        await pgClient.connect();
        const res = await pgClient.query("SELECT 1 AS ok");
        if (!res.rows || res.rows.length === 0) {
          return { ok: false, latencyMs: Date.now() - start, error: "SELECT 1 returned no rows." };
        }
        return { ok: true, latencyMs: Date.now() - start };
      } catch (err) {
        return {
          ok: false,
          latencyMs: Date.now() - start,
          error: err instanceof Error ? err.message : "PostgreSQL connection failed",
        };
      } finally {
        await pgClient.end().catch(() => {});
      }
    }
  }

  try {
    if (params.kind === "turso" || params.kind === "libsql" || params.kind === "sqlite") {
      let authToken = params.authToken;
      let cleanUrl = uri;
      if (uri.includes("://")) {
        const parsed = new URL(uri);
        const qpToken = parsed.searchParams.get("authToken");
        if (qpToken) {
          authToken = authToken || qpToken;
          parsed.searchParams.delete("authToken");
          cleanUrl = parsed.toString();
        }
      }
      const client = createClient({ url: cleanUrl, authToken });
      const res = await Promise.race([
        client.execute("SELECT 1 AS ok"),
        new Promise<never>((_, rej) =>
          setTimeout(() => rej(new Error("Connection timed out")), 5000)
        ),
      ]);
      client.close();
      if (!res.rows || res.rows.length === 0) {
        return { ok: false, latencyMs: Date.now() - start, error: "SELECT 1 returned no rows." };
      }
      return { ok: true, latencyMs: Date.now() - start };
    }

    return {
      ok: false,
      latencyMs: Date.now() - start,
      error: `Unsupported provider kind: ${params.kind}`,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : "Connection test failed",
    };
  }
}
