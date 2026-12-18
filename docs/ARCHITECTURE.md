# Architecture & Database Upgrade Path

## 1. Current Default Architecture (Zero-Setup Local SQLite + Turso Cloud Ready)

The web application is built on **Next.js (App Router) + TypeScript** using **Drizzle ORM** with `@libsql/client`:

- **Default Local Mode**: `TURSO_DATABASE_URL="file:./data/capsules.db"`
  - Runs immediately with zero external services or Docker containers.
  - Tables (`users`, `api_tokens`, `projects`, `capsules`, `continuation_logs`) are automatically bootstrapped on startup in `src/db/index.ts`.
- **Turso Cloud Mode**:
  1. Create a Turso database (`turso db create ai-capsules`).
  2. Set `TURSO_DATABASE_URL="libsql://<your-db>.turso.io"` and `TURSO_AUTH_TOKEN="<token>"` in `.env`.
  3. Push schema via `npm run db:push`.

## 2. Capsule Format & Security Model

- **Canonical Format**: YAML frontmatter + 13-section structured Markdown (`src/lib/capsule/markdown.ts`).
- **Fact vs Assumption Separation**: Completed work and file edits carry explicit `verified` flags; pending items carry `fact | assumption | proposed` tags; decisions carry `authoritative | superseded | proposed`.
- **Secret Redaction**: `src/lib/capsule/security.ts` automatically scans and redacts common API keys, bearer tokens, private keys, and inline secret assignments before persistence.
- **Prompt Injection Screening**: Imported Markdown is scanned for instruction-override or shell-pipe directives and surfaced as warnings before saving.

## 3. Chrome Extension (Manifest V3)

Located in `extension/`:

- `content.js`: Injects a floating **Save Capsule** button and watches for quota/rate-limit banners on ChatGPT, Claude, and Gemini. Extracts visible conversation turns only on explicit user action, and inserts continuation prompts into the active chat input box.
- `background.js`: Authenticates via Bearer token (`Authorization: Bearer cap_live_...`) against `/api/capsules/extract`, `/api/capsules`, and `/api/capsules/[id]/export`.
- `popup.html` / `popup.js`: Capture tab (sync to library or download local `.md`), Resume tab (search & inject into active AI chat), and Settings tab.

## 4. Future Upgrade Path: PostgreSQL + Docker + S3 Object Storage (Section 7)

When scaling to multi-tenant cloud hosting or a dedicated NestJS backend:

1. Start PostgreSQL & MinIO (S3-compatible storage) using `docker compose -f docker-compose.postgres.yml up -d`.
2. Switch `src/db/schema.ts` from `drizzle-orm/sqlite-core` (`sqliteTable`) to `drizzle-orm/pg-core` (`pgTable`) and `drizzle-orm/node-postgres`.
3. Offload large Markdown/attachment blobs to S3 using `@aws-sdk/client-s3` while keeping `capsules` metadata indexed in PostgreSQL.
