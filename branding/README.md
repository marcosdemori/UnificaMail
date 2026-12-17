# Ativos de marca do UnificaMail

A fonte mestre dos gráficos da marca UnificaMail é o [logo.svg](logo.svg). Todos os ícones de aplicativo derivados (incluindo variantes claras, ícones de bandeja, ícones de desktop, favicons da web e ícones mobile) são gerados a partir deste arquivo.

Os logotipos de provedores de e-mail de terceiros são mantidos separadamente em [frontend/src/assets/providers/README.md](../frontend/src/assets/providers/README.md) e nunca são processados por `icons:generate`.

![Prévia da marca](preview.png)

## Estrutura de diretórios

| Local | Ativos | Finalidade |
| --- | --- | --- |
| `branding/logo.svg` | Logotipo mestre de 1024 × 1024 | Fonte única de verdade para os gráficos da marca |
| `branding/variants/` | Variante clara, marcas monocromáticas, wordmarks, composições horizontais/empilhadas, ícone MCP | Documentação, cabeçalhos, tela "Sobre" e materiais de divulgação |
| `branding/png/` | Ícones de aplicativo (16–2048 px), ícones claros, marcas, composições | Ambientes sem suporte a SVG |
| `branding/social/` | Prévias sociais Open Graph de 1200 × 630 e do GitHub de 1280 × 640 (claro/escuro), avatares | Prévias sociais do site e do repositório |
| `branding/mobile/android/` | Ícones adaptativos mdpi–xxxhdpi | Builds Android |
| `branding/mobile/ios/` | Tamanhos de ícone para App Store e iOS (RGB opaco) | Builds iOS |
| `branding/fonts/` | Fonte derivada da Inter incluída + licença OFL | Geração determinística e offline do wordmark em SVG |
| `desktop/icons/` | `.ico`, `.icns`, PNG, tamanhos para Windows Store, `.ico` do MCP | Aplicativo desktop Tauri e instaladores |
| `desktop/icons/tray/` | Ícones de bandeja monocromáticos e template do macOS | Bandeja do sistema / barra de menus |
| `frontend/public/` | Favicons, Apple Touch icon, máscara do Safari, manifesto Web, ícones PWA | Shell web e frontend |
| `branding/generated-assets.json` | Manifesto com caminhos de arquivos, tamanhos em bytes, hashes SHA-256 e dimensões | Verificação de integridade dos ativos gerados |

## Regeneração e verificação

Execute a partir da raiz do repositório:

```sh
bun install --frozen-lockfile
bun run icons:generate
bun run icons:check
```

Não edite manualmente os arquivos gerados em `desktop/icons/` ou `frontend/public/`.

Consulte [fonts/README.md](fonts/README.md), [fonts/OFL.txt](fonts/OFL.txt) e [TRADEMARKS.md](../TRADEMARKS.md) para detalhes de licenciamento e uso da marca.
