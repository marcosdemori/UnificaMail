<div align="center">

<img src="branding/logo.svg" alt="Logo do UnificaMail" width="112" />

# UnificaMail

Cliente de e-mail local-first e nativo em IA — leve, rápido e feito para unificar todas as suas caixas de entrada sem esforço.

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue?style=flat-square&labelColor=1f1f22)](LICENSE)
[![Versão](https://img.shields.io/badge/version-0.1.0-informational?style=flat-square&labelColor=1f1f22)](CHANGELOG.md)
[![Plataforma: Windows | macOS | Linux](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey?style=flat-square&labelColor=1f1f22)](https://github.com/marcosdemori/UnificaMail/releases)
<br />

**Português (Brasil)** | [English](README.en.md)

[Guia do Usuário (PT-BR)](docs/guides/pt-BR/index.md) · [User Guide (EN)](docs/guides/en/index.md) · [Changelog](CHANGELOG.md) · [Releases](https://github.com/marcosdemori/UnificaMail/releases)

</div>

> Projeto de código aberto e sem fins comerciais, mantido em [`marcosdemori/UnificaMail`](https://github.com/marcosdemori/UnificaMail).

## Recursos

### Caixa de Entrada Unificada e Envio Confiável

- **Todas as contas em um só lugar** — Adicione quantas caixas de e-mail quiser e leia tudo junto. Suporte nativo para Gmail, iCloud, Outlook, Microsoft 365, Exchange auto-hospedado, Yahoo, Yandex e outros provedores; qualquer servidor IMAP/SMTP ou POP3 pode ser adicionado manualmente.
- **Leve e rápido** — Construído sobre um núcleo em Rust (`unificamail-core`) e o WebView nativo do sistema (Tauri v2), sem embutir um navegador inteiro. Abre direto nos e-mails em cache local, sem esperar pela rede.
- **Escrita e envio confiáveis** — Janela dedicada de redação com texto rico, anexos, capturas de tela coladas e salvamento contínuo de rascunhos. O envio passa por uma fila com opção de desfazer, retentativas automáticas e proteção contra reenvio duplicado.
- **Integrado ao seu sistema** — IMAP IDLE para atualizações rápidas, notificações nativas, contador de não lidos no ícone, execução em segundo plano, inicialização no login, atualizações no app, temas claro/escuro e interface em **Português (Brasil)** e **Inglês**.

### IA Integrada e Tradução

- **Nativo em IA** — O assistente integrado ajuda a encontrar o que precisa de resposta, resumir mensagens, redigir rascunhos e organizar sua caixa de entrada. Ele cita as mensagens de origem e pede confirmação antes de agir — ou você pode conectar suas próprias ferramentas via servidor MCP local.
- **Tradução no local** — Traduza mensagens sem perder a formatação, usando IA ou sua própria chave do DeepL, Microsoft ou Google. Nada é enviado sem sua autorização.

### Local-First e Leitura Segura

- **Local-first** — E-mails, rascunhos e anexos ficam armazenados no seu computador, com busca local em texto completo e sem contas do UnificaMail, intermediários em nuvem ou telemetria.
- **Leitura isolada** — O corpo das mensagens é renderizado em um sandbox isolado sem acesso à IPC do Tauri, e imagens remotas permanecem bloqueadas até você autorizar.

## Provedores Suportados

- **Login pelo navegador (OAuth):** Outlook, Microsoft 365
- **Senha / senha de aplicativo:** Gmail, iCloud Mail, Exchange (auto-hospedado), Yahoo Mail, Yandex Mail e outros provedores IMAP/SMTP ou POP3 configurados manualmente.

Consulte o [guia de configuração de contas](docs/guides/pt-BR/add-account.md) para detalhes de cada serviço.

<sub>Nomes e logotipos de provedores são marcas registradas de seus respectivos proprietários e são exibidos apenas para identificação do serviço.</sub>

## Compilar a partir do código-fonte

Pré-requisitos:

- [Bun](https://bun.sh/) (versão fixada em [package.json](package.json))
- Rust via `rustup` (toolchain fixada em [rust-toolchain.toml](rust-toolchain.toml))
- [Dependências de plataforma do Tauri](https://v2.tauri.app/start/prerequisites/)

```sh
bun install --frozen-lockfile
bun run desktop:dev           # executa o app desktop em modo de desenvolvimento
bun run desktop:dev:isolated  # idem, com diretório de dados e credenciais isolados
# Gerar instaladores locais sem chave de assinatura do updater:
bun tauri build --config '{"bundle":{"createUpdaterArtifacts":false}}'
bun run check                 # executa validações de versão, i18n, guardrails, tipos, lint, testes, build e Rust
```

## Auto-hospedagem (UnificaMail Server)

É possível compilar o servidor (`server/`) a partir deste repositório para usar o UnificaMail no navegador, com suporte a múltiplos usuários, login local ou OIDC e MCP remoto opcional. Veja o [guia de auto-hospedagem](docs/guides/pt-BR/self-hosting.md).

## Privacidade e Dados

| Dado | Onde fica ou para onde vai | Controle |
| --- | --- | --- |
| E-mails, rascunhos e anexos | Banco de dados e arquivos locais | Sem conta UnificaMail, sem nuvem intermediária e sem telemetria |
| Senhas e chaves de API | Cofre de credenciais do sistema (Keychain / Credential Manager / Secret Service) | Nunca exibidas de volta na interface |
| Conexões de e-mail e atualizações | Seus servidores de e-mail e GitHub Releases (verificação de atualizações) | Suporte a proxy SOCKS5/HTTP padrão ou por conta/recurso (sem fallback direto) |
| Imagens remotas e avatares | Servidores externos de imagem | Imagens remotas perguntam antes; avatares desativados por padrão |
| Chaves OpenPGP | Domínio do endereço e `keys.openpgp.org` | Apenas quando você solicita busca; respeita o proxy da conta |
| Tradução | Provedor de tradução escolhido (apenas assunto e texto) | Enviado somente após confirmação; traduções salvas ficam locais |
| Sync e backup criptografados (E2EE) | Backend escolhido (WebDAV / S3 / GitHub Gist / Gitea / GitLab) ou arquivo local `.unificamailbak` | Desativado por padrão; criptografado no dispositivo antes do envio |
| Assistente de IA e resumos | Provedor de modelo configurado (ou Ollama local) | Enviado apenas após consentimento inicial; anexos nunca são enviados |
| Servidor MCP local | Clientes MCP locais conectados | Desativado por padrão; mover para Lixeira exige confirmação separada |

Veja todos os detalhes no [guia de privacidade](docs/guides/pt-BR/privacy.md).

Em uma instância self-hosted, e-mails e configurações ficam no disco da instância. As credenciais das caixas são criptografadas por usuário. O administrador da instância controla o provedor de autenticação, as conexões de saída e os backups. Por padrão, o servidor também consulta os endereços de releases do UnificaMail para anunciar novas versões, sem baixar nem instalar nada; ele nunca usa credenciais de caixas nem proxies de contas, e o administrador pode desativar isso com `UNIFICAMAIL_UPDATE_CHECK=off`. Veja o [guia de privacidade](docs/guides/pt-BR/privacy.md) para o detalhamento completo.

## Documentação

A documentação do usuário está disponível em **Português (Brasil)** (padrão) e **Inglês**:

| Público | Documentos |
| --- | --- |
| **Usuários** | [Guia em Português (Brasil)](docs/guides/pt-BR/index.md) · [User Guide (English)](docs/guides/en/index.md) · [Privacidade](docs/guides/pt-BR/privacy.md) · [Solução de problemas](docs/guides/pt-BR/troubleshooting.md) |
| **Desenvolvedores** | [Guia de contribuição](CONTRIBUTING.md) · [Segurança](SECURITY.md) · [Código de conduta](CODE_OF_CONDUCT.md) · [Core](core/README.md) · [Desktop](desktop/README.md) · [Frontend](frontend/README.md) · [Server](server/README.md) |

## Licença

O UnificaMail é licenciado sob a [Apache License 2.0](LICENSE).

Copyright 2026 marcosdemori e contribuidores do UnificaMail.
