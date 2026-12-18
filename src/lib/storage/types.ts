export type StorageProviderKind =
  | "sqlite"
  | "libsql"
  | "turso"
  | "postgresql"
  | "redis";

export interface StorageCapabilities {
  supportsTransactions: boolean;
  supportsFullTextSearch: boolean;
  supportsReplication: boolean;
  isLocalFirst: boolean;
  durable: boolean;
}

export interface StorageBackendInfo {
  id: string;
  name: string;
  kind: StorageProviderKind;
  isAuthoritative: boolean;
  capabilities: StorageCapabilities;
  status: "connected" | "configured" | "unavailable";
}

export interface StorageAdapter {
  readonly info: StorageBackendInfo;
  healthCheck(): Promise<{ ok: boolean; latencyMs: number; error?: string }>;
}
