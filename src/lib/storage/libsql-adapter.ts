import { client, getDatabaseTargetInfo } from "@/db";
import type { StorageAdapter, StorageBackendInfo } from "./types";

export class LibSqlStorageAdapter implements StorageAdapter {
  readonly info: StorageBackendInfo;

  constructor() {
    const target = getDatabaseTargetInfo();
    const isRemote = target.provider.toLowerCase().includes("turso");
    this.info = {
      id: isRemote ? "turso-primary" : "sqlite-local-primary",
      name: isRemote ? "Turso / libSQL Remote" : "SQLite / libSQL Local",
      kind: isRemote ? "turso" : "sqlite",
      isAuthoritative: true,
      capabilities: {
        supportsTransactions: true,
        supportsFullTextSearch: true,
        supportsReplication: isRemote,
        isLocalFirst: !isRemote,
        durable: true,
      },
      status: "connected",
    };
  }

  async healthCheck(): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
    const start = Date.now();
    try {
      await client.execute("SELECT 1");
      return { ok: true, latencyMs: Date.now() - start };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        error: err instanceof Error ? err.message : "Database health check failed",
      };
    }
  }
}
