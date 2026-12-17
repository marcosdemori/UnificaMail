# Contributing to UnificaMail

UnificaMail ships a Rust mail core (`core/`), a shared host-agnostic domain RPC layer (`host-rpc/`), a React + TypeScript + Vite + shadcn frontend (`frontend/`, consuming `CoreRpcClient`), a Tauri desktop host (`desktop/`), and a local MCP server. Desktop is the primary product, with receiving, reading, search, organizing, sending, built-in AI, and local MCP implemented. Self-hosted (`server/`) and mobile C-ABI bridge (`mobile-ffi/`) crates also live in the workspace, and are currently in testing / unreleased.

## How we work

1. Pick one independently verifiable task within a milestone and state the expected behaviour and the evidence that will show it works.
2. Send the implementation together with the matching architecture, contract and test notes. For interface changes, describe the callers and compatibility impact first.
3. Documentation separates initial sketches, later designs and implemented behaviour. A starting sketch can be replaced by a new design; later work is not required to follow it mechanically. Mark something implemented only once the code and the verification evidence both exist.
4. Before committing, run `git diff --check` and review relative links for sensitive information. Rust and cross-host RPC changes need formatting, Clippy, tests, guardrails (`bun run guardrails:check`) and the relevant build (`bun run check && bun run rust:test`).

## Multi-Host Priority & PR Scope

UnificaMail uses a shared-core, multi-host architecture, with Desktop as the primary product track:

- **Tier 1 (Required for feature PRs)**: `core` + `host-rpc` + `frontend` (`CoreRpcClient` + shared UI), verified on Desktop (plus automated checks). External contributors implementing mail domain features do **not** need to build mobile UI or self-hosted-only admin surfaces.
- **Tier 2 (Paused / Milestone-aligned)**: Self-hosted (`server`) and Mobile (`mobile-ffi` / future `mobile`) are currently unreleased / in testing and paused behind Desktop iteration. They must continue to compile and pass repository guardrails, and please open an Issue to align before submitting large standalone `server` or `mobile` feature PRs.
- **Architecture redlines (enforced by `bun run guardrails:check`)**:
  - Host-agnostic domain commands belong once in `host-rpc/` (`unificamail-host-rpc`) and `frontend/src/lib/core-rpc-client.ts` — never copy-paste `Args` structs or duplicate shared command dispatch arms into `server/` or `mobile-ffi/`.
  - Desktop-only OS capabilities (window chrome, tray, autostart, native pickers, updater, local MCP agents, native calendar) belong strictly in `desktop/` and are gated via `frontend/src/lib/host/capabilities.ts` — never add fake no-op stubs in `server/` or `mobile-ffi/`.
- **Conventional Commit / PR title scopes**: Use domain scopes (`mail`, `accounts`, `compose`, `sync`, `ai`, `mcp`, `ui`, `rpc`) for shared product work; use explicit host scopes (`desktop`, `server`, `web`, `mobile`) when a PR only affects a single host.

## Project conventions

- Rust uses Cargo and the toolchain pinned in the repository, and `Cargo.lock` is committed. The frontend uses a Bun workspace and the root `bun.lock`. The browser mock is for UI development; real mail and system features must be verified through the desktop host.
- The Rust core merges business and shared implementations (including the shared reader `BodySource` in `core/src/mail/body_source.rs`) and has no separate infra crate; it does not depend on Tauri or Axum. Shared host-agnostic domain RPC commands live once in `host-rpc` (`unificamail-host-rpc`) and are consumed by Desktop, `server`, and `mobile-ffi`; MCP and the built-in assistant reuse the core application services and shared tool layer.
- Rust uses `snake_case` internally and JSON crossing a boundary uses `camelCase`; structured errors and permissions are handled once in the core service.
- Never commit credentials, message bodies, real attachments, raw model prompts or local connection configuration, and keep them out of logs and test snapshots. Test mail uses synthetic data.
- Changes to sync, sending, HTML, permissions or migrations need failure-path verification; ordinary documentation edits do not need new tests.
- Reading comes first: when an add-on (quote folding, date and to-do detection, calendar invites, verification codes, translation, AI summaries, the assistant, …) fails, it may only disappear or fall back to doing nothing. The header, body, attachments and basic actions must keep working, and the failure goes to the diagnostic log. Add a test that the email stays readable when the add-on fails.
- The user guide keeps matching pages in `docs/guides/pt-BR/` and `docs/guides/en/`, with Portuguese (Brazil) as the default language.
- Commit messages follow Conventional Commits using the scopes above, for example `docs(architecture): define mailbox sync lifecycle` or `feat(mail): improve thread preview`.
- Do **not** edit `CHANGELOG.md` in regular pull requests (enforced by CI to avoid merge conflicts); release notes are compiled in the release PR from merged PRs since the previous tag. Put any steps users need to take when upgrading or rolling back in the user guide. Bump versions only through `bun run version:bump` or `bun run version:set`.

A PR description explains the behaviour change, the verification results and any open limitations.

## Open source and security

The repository is [marcosdemori/UnificaMail](https://github.com/marcosdemori/UnificaMail), licensed under the [Apache License 2.0](LICENSE). Contributions are licensed under the same terms. By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

- Report security issues privately as described in [SECURITY.md](SECURITY.md); do not open a public issue.
- Never paste real credentials, real mail content or full logs containing real addresses into issues, pull requests, logs or screenshots. Reproduce with synthetic data.
