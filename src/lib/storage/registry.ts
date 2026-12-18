import { LibSqlStorageAdapter } from "./libsql-adapter";
import type { StorageAdapter, StorageBackendInfo } from "./types";

export function getPrimaryStorageAdapter(): StorageAdapter {
  return new LibSqlStorageAdapter();
}

export function listConfiguredStorageBackends(): StorageBackendInfo[] {
  return [getPrimaryStorageAdapter().info];
}
