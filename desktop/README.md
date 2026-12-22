# desktop (`unificamail-desktop`)

Host desktop Tauri v2 do UnificaMail, construído sobre `unificamail-core`, `unificamail-host-rpc` e `unificamail-mcp-server`. Gerencia janelas nativas, IPC restrito, resolução do diretório de dados do usuário, armazenamento de credenciais do sistema operacional, bandeja do sistema, notificações, inicialização automática, atualizações no aplicativo e o sidecar da ponte MCP local.

## Desenvolvimento

Execute os comandos a partir da raiz do repositório:

```sh
bun install --frozen-lockfile
bun run desktop:dev           # inicia o aplicativo desktop em modo de desenvolvimento
bun run desktop:dev:isolated  # executa com diretório de dados e serviço de chaveiro isolados
```

Pré-requisitos: Bun, Rust e os [pré-requisitos de plataforma do Tauri](https://v2.tauri.app/start/prerequisites/).

## Destaques da arquitetura

- `src/storage_location.rs`: Resolve o diretório de dados do usuário (`UnificaMail` dentro da pasta de dados de aplicativos da plataforma, substituível via `UNIFICAMAIL_DATA_DIR`) e o nome do serviço de credenciais do sistema operacional (`UnificaMail` ou `UnificaMail.<dir>`).
- `src/state.rs`: Abre `UnificaMailCore` em uma thread bloqueante na inicialização, executa as migrações, recupera os diários de credenciais e inicia as tarefas de sincronização em segundo plano quando tudo está pronto.
- `src/secret_store.rs` / `src/secret_vault.rs`: Armazenamento nativo de credenciais do sistema operacional via `keyring` (cofre do Keychain no macOS, Gerenciador de Credenciais do Windows, Secret Service no Linux). Sem fallback em texto simples.
- `src/body_protocol.rs`: Serve corpos de mensagens sanitizados e imagens remotas por meio de um protocolo personalizado isolado e de um iframe opaco em sandbox, sem acesso ao IPC do Tauri.
- `capabilities/main.json` e `capabilities/composer.json`: Conjuntos de capacidades do Tauri v2 com privilégio mínimo, separando a janela principal das janelas de composição.
- `src/updater/`: Verificação de atualizações no aplicativo, downloads, verificação de assinatura e instalação ao sair.
- `icons/` e `tray/`: Gerados a partir de `branding/logo.svg` via `bun run icons:generate` (validado com `bun run icons:check`). Não edite manualmente os ícones derivados.

## Builds locais

Para gerar instaladores locais sem a chave privada de assinatura do atualizador:

```sh
bun tauri build --config '{"bundle":{"createUpdaterArtifacts":false}}'
```

## Teste do armazenamento nativo de credenciais

```sh
cargo test -p unificamail-desktop --locked native_secret_store_roundtrip -- --ignored
```

On macOS, text provided by the system and WebKit (input context menus, file dialogs, permission prompts) follows the **operating system** language, not the in-app language setting. `desktop/Info.plist` declares `CFBundleLocalizations` for `en` and `pt-BR`; unlisted system languages fall back to English (matching the UI fallback). Without this declaration macOS treats the whole bundle as English-only. Calendar and Reminders permission descriptions are localized by `desktop/InfoPlist/<language>.lproj/InfoPlist.strings` and copied to `Contents/Resources` through `bundle.macOS.files`.
