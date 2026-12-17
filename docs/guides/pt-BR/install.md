---
title: Instalar e atualizar
description: Instale o UnificaMail no macOS, Windows e Linux e mantenha o aplicativo atualizado.
---

Escolha o instalador para o seu computador na [página de download](/pt-BR/download/) e abra o arquivo para instalar.

## Instalando no seu sistema

### macOS

- **Apple silicon (série M)** e **Intel** usam instaladores diferentes. Não sabe qual é o seu? Clique no menu Apple no canto superior esquerdo → **Sobre Este Mac** e verifique **Chip** ou **Processador**.
- A compilação para macOS é autenticada (notarizada) pela Apple e abre normalmente após o download.
- Se você usa o [Homebrew](https://brew.sh/), também pode instalar o UnificaMail pelo terminal com `brew install --cask unificamail` (ele escolhe automaticamente Apple silicon ou Intel).

### Windows

- Desenvolvido para Windows de 64 bits. Execute o instalador e siga as instruções na tela.
- **x64** (Intel / AMD) e **ARM64** (Snapdragon e outros) têm instaladores separados. Não tem certeza de qual usar? Abra **Configurações** → **Sistema** → **Sobre** e verifique “Tipo de sistema”. Os instaladores ARM64 estão disponíveis a partir das versões mais recentes.
- Se o Windows exibir um aviso azul de segurança na primeira vez que você abrir o aplicativo, clique em **Mais informações** → **Executar assim mesmo**.

### Linux

Escolha **x64** para processadores de 64 bits Intel, AMD, Hygon ou Zhaoxin, e **ARM64** para processadores ARM de 64 bits (como Kunpeng ou Phytium). Execute `uname -m` no terminal para verificar: `x86_64` indica x64 e `aarch64` indica ARM64.

Consulte a página de download para ver os formatos disponíveis para sua arquitetura. As compilações para Linux oferecem suporte a Ubuntu 22.04, Debian 12, Deepin 23, openKylin 2.0 (Kylin V11) ou sistemas mais recentes:

- **AppImage**: executa diretamente e oferece atualizações automáticas dentro do aplicativo. Inclui seu próprio ambiente de renderização web, funcionando também em distribuições cujos repositórios não incluem esse pacote. Se nada acontecer ao abrir em sistemas sem FUSE 2, instale `libfuse2` ou inicie com `--appimage-extract-and-run`.
- **deb**: para Debian, Ubuntu, Deepin, openKylin e sistemas semelhantes. O gerenciador de pacotes verifica a versão mínima do sistema durante a instalação; o UnificaMail notifica quando há uma nova versão para que você possa instalá-la manualmente.
- **rpm**: para Fedora, openSUSE e distribuições RPM que fornecem bibliotecas modernas de webview para desktop (como openEuler 24.03 ou Anolis OS 23). O gerenciador de pacotes verifica as dependências durante a instalação; as atualizações são instaladas manualmente quando o UnificaMail notificar.

## Mantendo o UnificaMail atualizado

O UnificaMail verifica se há novas versões logo após iniciar e periodicamente enquanto está em execução. Gerencie as atualizações em **Configurações → Sobre**.

- **Fonte de atualização**: usa **GitHub** por padrão, com **CNB** disponível como espelho; o UnificaMail alterna automaticamente para a outra fonte se a selecionada estiver inacessível. Notas de versão e links do projeto permanecem sempre no GitHub.
- **Atualizações automáticas (padrão)**: após o download de uma atualização, escolha **Reiniciar agora** ou continue trabalhando para instalá-la na próxima vez que encerrar o UnificaMail completamente. O UnificaMail nunca reinicia sozinho.
- **Verificações manuais**: clique em **Verificar atualizações** a qualquer momento. Se você desativar as atualizações automáticas, poderá ler as notas de versão primeiro e escolher quando baixar.

:::note
Fechar a janela mantendo o UnificaMail em segundo plano não instala a atualização — encerre o aplicativo completamente para concluir a atualização. No macOS, atualizar de uma versão antiga não assinada para uma versão assinada solicita acesso às Chaves (Keychain) uma vez; escolha **Sempre Permitir**.
:::

Quer manter um backup antes de atualizar? Veja [como fazer backup dos seus dados locais](/pt-BR/docs/troubleshooting/#onde-meus-dados-ficam-armazenados-como-fazer-backup).
