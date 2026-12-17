# UnificaMail Repository Guidelines

UnificaMail is a local-first, AI-native email client. The workspace contains the `core` Rust library, `host-rpc` (`unificamail-host-rpc` shared domain RPC layer), React + TypeScript + Vite + shadcn frontend (`frontend/` consuming `CoreRpcClient`), `desktop` Tauri host, local MCP server and stdio bridge, plus the `server` and `mobile-ffi` / `mobile` crates (currently in MVP / testing).

## Languages

- Supported languages across the app, user guides, and website are **Portuguese (Brazil) (`pt-BR`, default)** and **English (`en`)**.
- Keep `locales/pt-BR/` and `locales/en/` in sync and validate with `bun run i18n:check`.
- Keep user guides in `docs/guides/pt-BR/` and `docs/guides/en/` in sync.

## Architecture & Conventions

- `core` contains storage, protocol, shared utilities, and shared body source (`core/src/mail/body_source.rs`); `core` must not depend on Tauri, Axum, or UI.
- Host-agnostic domain RPC commands live in `host-rpc/` (`unificamail-host-rpc`) and `frontend/src/lib/core-rpc-client.ts` (enforced by `bun run guardrails:check`). Do not duplicate shared RPC dispatch arms or `Args` structs in `server/` or `mobile-ffi/`, and do not add fake no-op stubs for desktop-only OS capabilities.
- Protocol connections must follow the account route; custom proxy failures must not fall back to direct connections.
- Email HTML, model outputs, and MCP inputs are untrusted; email bodies must never receive Tauri IPC privileges.
- Reading first: auxiliary features (quote folding, date/task detection, calendar invites, verification codes, translation, AI summaries, assistant) must degrade gracefully without blocking headers, body, attachments, or core actions.
- Credentials are managed by backend `SecretStore`; never expose an API to read raw credentials back.
- Files use UTF-8 / LF. Rust uses Cargo; frontend/website use Bun workspaces.
- Brand graphics source of truth is `branding/logo.svg`; after updating, run `bun run icons:generate` and `bun run icons:check`.
- Version numbers are updated via `bun run version:bump` / `bun run version:set`.

## Checks

Available checks: `bun run version:check`, `bun run version:test`, `bun run i18n:check`, `bun run guardrails:check`, `bun run types:check`, `bun run typecheck`, `bun run lint`, `bun run frontend:test`, `bun run build`, `bun run check`, `bun run site:check`, `bun run site:build`, `bun run rust:check`, `bun run rust:fmt`, `bun run rust:clippy`, `bun run rust:test`, `git diff --check`.
