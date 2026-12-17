# UnificaMail Frontend

React + TypeScript + Vite frontend using shadcn's `base-mira` preset. The UI provides account management and connection testing, a unified inbox and folder views, local full-text search, isolated reading, mail actions, rich-text composing in separate windows, attachments and inline images, send queue, AI assistant, translation, and settings in **Portuguese (Brazil)** (default) and **English**.

Run commands from the repository root so `package.json` and `bun.lock` remain the workspace entry point:

```sh
bun install --frozen-lockfile
bun run dev
bun run desktop:dev
bun run typecheck
bun run lint
bun run build
bun run frontend:test
bun run types:generate
bun run types:check
```

## Conventions

- Business components communicate with the backend via `CoreRpcClient` / `UnificaMailClient` (`src/lib/`). Rust DTOs generate `src/generated/`; keep transient form state separate from generated wire types.
- Browser development mode (`bun run dev`) uses the mock client for UI previews; real mail and OS features are verified through the desktop host.
- Passwords are write-only inputs and are never read back into the UI.
- Email HTML is untrusted and rendered through the isolated body protocol inside an opaque sandboxed iframe without Tauri IPC access.
