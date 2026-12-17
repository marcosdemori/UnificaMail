<div align="center">

<img src="branding/logo.svg" alt="UnificaMail logo" width="112" />

# UnificaMail

The local-first, AI-native email client—lightweight, fast, and built to unite all your inboxes effortlessly.

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue?style=flat-square&labelColor=1f1f22)](LICENSE)
[![Version](https://img.shields.io/badge/version-0.1.0-informational?style=flat-square&labelColor=1f1f22)](CHANGELOG.md)
[![Platform: Windows | macOS | Linux](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey?style=flat-square&labelColor=1f1f22)](https://github.com/marcosdemori/UnificaMail/releases)
<br />

[Português (Brasil)](README.md) | **English**

[Guia do Usuário (PT-BR)](docs/guides/pt-BR/index.md) · [User Guide (EN)](docs/guides/en/index.md) · [Changelog](CHANGELOG.md) · [Releases](https://github.com/marcosdemori/UnificaMail/releases)

</div>

> Non-commercial open-source project maintained at [`marcosdemori/UnificaMail`](https://github.com/marcosdemori/UnificaMail).

## Features

### Unified Inbox & Reliable Sending

- **Every account, one inbox** — Add as many mailboxes as you like and read them together. Built-in setup for Gmail, iCloud, Outlook, Microsoft 365, self-hosted Exchange, Yahoo, Yandex, and more; any other IMAP/SMTP or POP3 server can be added manually.
- **Fast and light** — Built on a Rust core (`unificamail-core`) and the system WebView (Tauri v2), with no bundled browser engine. Opens straight into locally cached mail without waiting on the network.
- **Writing and sending you can trust** — A dedicated composer window supports rich text, attachments, pasted screenshots, and continuous draft saving. Sends go through a queue with optional undo, automatic retries, and protection against duplicate sends.
- **At home on your desktop** — IMAP IDLE for prompt inbox updates, native notifications, unread icon badge, background operation, launch at login, in-app updates, light/dark themes, and a **Portuguese (Brazil)** and **English** interface.

### Built-in AI & Translation

- **AI native** — The built-in assistant finds what needs a reply across all accounts, summarizes threads, drafts responses, and helps tidy your inbox. It cites source messages and asks before making changes—or connect your own tools via the local MCP server.
- **Translate in place** — Translate messages without disturbing their layout, using AI or your own DeepL, Microsoft, or Google key. Nothing is sent until you agree.

### Local-First & Safe Reading

- **Local first** — Mail, drafts, and attachments live on your computer, with local full-text search and zero UnificaMail accounts, cloud relays, or telemetry.
- **Safe reading** — Message bodies render in an isolated sandbox without Tauri IPC access, and remote images stay blocked until you allow them.

## Supported Mailboxes

- **Browser sign-in (OAuth):** Outlook, Microsoft 365
- **Password / app-specific password:** Gmail, iCloud Mail, Exchange (self-hosted), Yahoo Mail, Yandex Mail, and any standard IMAP/SMTP or POP3 mailbox configured manually.

Setup details for each service are in the [account setup guide](docs/guides/en/add-account.md).

<sub>Provider names and logos are trademarks of their respective owners and are shown only to identify the service.</sub>

## Build from source

Prerequisites:

- [Bun](https://bun.sh/) (version pinned in [package.json](package.json))
- Rust via `rustup` (toolchain pinned in [rust-toolchain.toml](rust-toolchain.toml))
- [Tauri platform dependencies](https://v2.tauri.app/start/prerequisites/)

```sh
bun install --frozen-lockfile
bun run desktop:dev           # run the desktop app in development mode
bun run desktop:dev:isolated  # same, with isolated data directory and credentials
# Build unsigned local installers without the updater signing key:
bun tauri build --config '{"bundle":{"createUpdaterArtifacts":false}}'
bun run check                 # run version, i18n, guardrails, types, typecheck, lint, test, build and Rust checks
```

## Self-host UnificaMail Server

Build the server (`server/`) from this repository to use UnificaMail in a browser, with multi-user support, local sign-in or OIDC, and optional remote MCP. See the [self-hosting guide](docs/guides/en/self-hosting.md).

## Privacy & Data

| Data | Where it lives or goes | Control |
| --- | --- | --- |
| Mail, drafts & attachments | Local database & files | No UnificaMail account, cloud relay, or telemetry |
| Passwords & API keys | System keychain (Keychain / Credential Manager / Secret Service) | Never displayed back in the app |
| Mail connections & updates | Your mail servers and GitHub Releases (update checks) | Default and per-account/per-feature SOCKS5/HTTP proxy (no direct fallback) |
| Remote images & avatars | External image hosts | Remote images ask first; avatars are off by default |
| OpenPGP key lookup | Address mail domain and `keys.openpgp.org` | Only when you search; uses the account proxy |
| Translation | Your chosen translation service (subject & text only) | Sent only after you agree; saved translations stay local |
| End-to-end encrypted sync & backup | Your chosen storage backend (WebDAV / S3 / GitHub Gist / Gitea / GitLab) or local `.unificamailbak` file | Off by default; encrypted on-device before upload |
| AI assistant & summaries | Your configured model provider (or local Ollama) | Sent only after consent; attachments are never sent |
| Local MCP server | Connected local MCP clients | Off by default; moving to Trash requires separate confirmation |

See the [privacy guide](docs/guides/en/privacy.md) for the full breakdown.

## Documentation

User guides are available in **Portuguese (Brazil)** (default) and **English**:

| Audience | Documents |
| --- | --- |
| **Users** | [Guia em Português (Brasil)](docs/guides/pt-BR/index.md) · [User Guide (English)](docs/guides/en/index.md) · [Privacy](docs/guides/en/privacy.md) · [Troubleshooting](docs/guides/en/troubleshooting.md) |
| **Contributors** | [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Code of Conduct](CODE_OF_CONDUCT.md) · [Core](core/README.md) · [Desktop](desktop/README.md) · [Frontend](frontend/README.md) · [Server](server/README.md) |

## License

UnificaMail is licensed under the [Apache License 2.0](LICENSE).

Copyright 2026 marcosdemori and UnificaMail contributors.
