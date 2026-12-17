## What changed

<!-- Behaviour change, motivation and open limitations. Portuguese (Brazil) or English is fine. / Mudança de comportamento, motivação e limitações em aberto. Português (Brasil) ou inglês. Não inclua credenciais reais, conteúdo real de e-mails ou logs com endereços reais. -->

## Verification

<!-- Which checks ran; state honestly what did not run. / Quais verificações foram executadas; informe com clareza o que não foi executado. -->

- [ ] `git diff --check`
- [ ] Relevant frontend / Rust checks (`bun run check`, `bun run rust:test`, …)
- [ ] Shared domain RPC commands live in `host-rpc` + `CoreRpcClient` (no per-host duplication or fake desktop stubs; `bun run guardrails:check` passes)
- [ ] Hosts verified are stated clearly above (`Desktop`, `Browser mock`, `Self-hosted server`, `mobile-ffi`, …) and anything not verified is noted honestly
- [ ] Sync, sending, HTML, permission or migration changes include failure-path verification and updated docs
- [ ] `CHANGELOG.md` is untouched (regular PRs must not edit it; release notes are compiled in the release PR)
- [ ] Bilingual user guides updated together (`docs/guides/pt-BR/` and `docs/guides/en/`)
