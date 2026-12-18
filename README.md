# CAPSULE — Universal AI Context Portability

**Your AI work. Your context. Anywhere.**

AI Context Capsule lets you capture, structure, version, and transfer ongoing engineering context across AI platforms (**ChatGPT**, **Claude**, **Gemini**, **Cursor**, **Antigravity**, and more) so reaching a usage limit never forces you to restart from scratch.

## Features Implemented

- **Web Application (Next.js + TypeScript + Drizzle + libSQL/Turso)**
  - Private user accounts with scrypt password hashing, signed HTTP-only session cookies, and scoped Bearer API tokens (`cap_live_...`).
  - **13-Section Capsule Builder & Inspector**: Separates verified facts from unverified items, assumptions, and proposed changes.
  - **Bidirectional Markdown Engine**: Export downloadable `.md` files (e.g. `HAVEN-PLUGIN-2026-12-11-CAPSULE-HAVEN-001.md`) and `.json`, or import `.md` back with secret & prompt-injection scanning.
  - **Extract from Raw Transcript**: Deterministic parser turning pasted AI conversations into structured capsule drafts (no external LLM API key required).
  - **Cross-AI Continuation Tracker & Cumulative Merge**: Tracks authoritative versions per project, logs AI-to-AI handoffs, and merges capsules without erasing superseded decisions.
  - **Context Health Check & Secret Guard**: Live readiness score (0–100) + automatic API key/token redaction.
- **Chrome Extension (Manifest V3)** in `extension/`
  - Supports `chatgpt.com`, `chat.openai.com`, `claude.ai`, `gemini.google.com`, `grok.com`, and `x.com/i/grok`.
  - In-chat **Capsule** icon & Shadow DOM drawer with automatic quota-limit detection, one-click capture & sync, and automatic discovery of latest project capsules across platforms.
  - One-click **Paste into Chat** or **Copy Context**, plus offline local `.md` download fallback.

## Quick Start

```bash
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:3000` and click **Launch Demo Workspace** (seeds the `Haven WordPress Plugin` `haven-001` capsule) or create a new private account.

### Database Options

- **Default (Zero Setup)**: Local SQLite via `@libsql/client` (`TURSO_DATABASE_URL="file:./data/capsules.db"`).
- **Turso Cloud**: Set `TURSO_DATABASE_URL` (`libsql://...`) and `TURSO_AUTH_TOKEN` in `.env`, then run `npm run db:push`.
- **Future PostgreSQL + S3/Docker**: See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and `docker-compose.postgres.yml`.

### Load the Chrome Extension

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select `/home/syed/Projects/Capsules/extension`.
3. In the web app, go to **Chrome Extension & API** → **Generate Token**.
4. Paste your server URL (`http://localhost:3000`) and token in the extension **Settings** tab.

## Scripts

- `npm run dev` — Start development server
- `npm run build` — Production build
- `npm run typecheck` — TypeScript strict check
- `npm test` — Run unit tests (`tests/capsule.test.ts`)
- `npm run db:seed` — Seed demo workspace
