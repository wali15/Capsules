# CAPSULE — Provider Compatibility & Verification Matrix

## Production Storage Policy
- **SQLite (Local-First Default)**: **VERIFIED** — default authoritative storage (`data/capsules.db`).
- **Turso / libSQL (Remote)**: **VERIFIED** — verified against live Turso instance (`SELECT 1 AS ok`, `{ ok: true, latencyMs: 1315 }`, invalid-token rejection, HTTPS/TLS, SSRF protection).
- **PostgreSQL**: **PARTIAL** — must not be automatically selected as a production storage backend until TLS and production API verification are completed in the next phase.

| Provider | Overall Status | Protocol | Authentication | `SELECT 1` | TLS | Production API | SSRF Protection | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **SQLite (Primary Local)** | **VERIFIED** | VERIFIED (`@libsql/client`) | N/A (local file) | VERIFIED | N/A (local file) | VERIFIED (`/api/storage`) | VERIFIED (restricted to `data/`) | Default authoritative local-first store. |
| **Turso / libSQL (Remote)** | **VERIFIED** | VERIFIED (`@libsql/client`) | VERIFIED (live token + invalid-token 400/401) | VERIFIED (`{ ok: true, latencyMs: 1315 }`) | VERIFIED (HTTPS/TLS) | PARTIAL — connection tester verified; production API route verification evidence required. | VERIFIED (`resolveAndValidateHost`) | Credentials encrypted at rest; never logged. |
| **PostgreSQL** | **PARTIAL** | VERIFIED (`pg.Client`) | VERIFIED (live PG 17, `127.0.0.1:5433`) | VERIFIED (`{ ok: true, latencyMs: 19 }`, `sslmode=disable`) | **DEFERRED — next phase** | **DEFERRED — next phase** | VERIFIED (`resolveAndValidateHost` + pinned IP) | Local PG 17 test used `sslmode=disable` + test-only `allowLoopbackForTest=true` (never exposed via API). |
