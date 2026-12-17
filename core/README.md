# core (`unificamail-core`)

Biblioteca Rust central compartilhada do UnificaMail. Usada pelo host desktop Tauri (`desktop/`), pelo servidor auto-hospedado (`server/`) e pela ponte FFI mobile (`mobile-ffi/`).

O `core` contém a lógica de domínio, a persistência SQLite (`rusqlite` com chaves estrangeiras, WAL, sincronização FULL, migrações e bloqueio de instância), os protocolos de e-mail (IMAP, SMTP, POP3, Exchange EWS, Microsoft Graph), busca local de texto completo, rascunhos, anexos, imagens embutidas, tradução, OpenPGP, assistente de IA/resumos e as ferramentas MCP compartilhadas (`core/src/tools/`). Ele nunca deve depender de Tauri, Axum ou frameworks de UI.

## Convenções principais

- **Credenciais:** Gerenciadas exclusivamente pelo trait `SecretStore` injetado pelo host. Nunca exponha credenciais brutas ou referências internas de segredos por meio de APIs de leitura da aplicação. `SecretValue` oculta a saída de depuração e limpa a memória ao ser descartado.
- **Roteamento de rede:** IMAP, SMTP e a busca de imagens remotas seguem a rota configurada da conta; falhas de proxy personalizado nunca recorrem a conexões diretas.
- **Bloqueante vs. assíncrono:** Os pontos de entrada síncronos de armazenamento e serviços são executados em threads bloqueantes do host; a sincronização e o envio em segundo plano rodam no runtime assíncrono do host, sem manter bloqueios de armazenamento durante E/S de rede.
- **Geração de tipos:** Execute `bun run types:generate` a partir da raiz do repositório para regenerar os bindings TypeScript (`frontend/src/generated/`) e `bun run types:check` para verificar a paridade.

## Verificação

O `core` pode ser verificado e testado de forma independente, sem uma WebView desktop:

```sh
cargo check -p unificamail-core --locked
cargo test -p unificamail-core --locked
cargo clippy -p unificamail-core --all-targets --locked -- -D warnings
```
