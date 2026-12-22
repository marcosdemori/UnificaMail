---
title: Contatos e catálogo de endereços
description: Gerencie o catálogo de endereços local, correspondentes, grupos, mesclagem de duplicados, sugestões de assinatura, importação e exportação em vCard/CSV e o contexto de e-mail durante a leitura.
---

Seus contatos ficam neste computador e funcionam junto com as contas e os e-mails que você já tem, sem precisar de conexão com um servidor adicional.

## Abrir os Contatos

Clique em **Contatos** no topo da barra lateral para abrir o catálogo de endereços, em dois painéis redimensionáveis:

- **Cabeçalho da lista**: clique em **Contatos ▾** para filtrar ou gerenciar **grupos** personalizados (criar, renomear, excluir ou escrever para um grupo). À direita, use **Selecionar** para ações em lote, **Mais ações** para importar ou exportar arquivos vCard e CSV e **Novo contato**.
- **Busca e ordenação**: filtre por nome (inclusive pelas iniciais em Pinyin de nomes chineses), notas, e-mail, empresa, telefone ou grupo (pressione `/` para focar a busca). Alterne entre **Todos os contatos**, **Favoritos** e **Correspondentes** e ordene por **Nome (A–Z)**, **Atividade recente**, **Mais frequentes** ou **Empresa / domínio**.
- **Painel de detalhes**: o cartão de perfil no topo entra em modo de edição no próprio lugar (clique em **Editar** ou pressione `E`), mantendo visíveis abaixo as regras, as pessoas da mesma organização, a correspondência e os anexos.

## Contatos salvos, correspondentes e ações em lote

- **Contatos salvos**: clique em **Novo contato** para informar nome, um ou mais endereços de e-mail (com rótulos Trabalho, Pessoal, Outro ou personalizados e um endereço principal), empresa, cargo, telefone, notas, favorito e grupos (você também pode digitar o nome de um novo grupo direto no seletor de grupos). Cada endereço de e-mail pertence a no máximo um contato.
- **Correspondentes**: são coletados automaticamente dos e-mails armazenados neste dispositivo, sem encher o catálogo de contatos salvos. Seus próprios endereços, endereços do tipo `noreply`, contatos salvos e remetentes bloqueados ficam de fora. Selecione um para **Salvar como contato**, **Mostrar correspondência** ou **Não sugerir novamente**. Os endereços ocultos ficam no fim da lista de Correspondentes, onde você pode restaurá-los quando quiser.
- **Seleção múltipla e mesclagem de duplicados**: clique em **Selecionar** ou no avatar de um contato (ou use `Cmd/Ctrl` / `Shift` + clique) para adicionar contatos a um grupo, exportar os selecionados, excluí-los ou usar **Mesclar contatos** para juntá-los em um só (mantendo todos os endereços e grupos). Ao ver um contato com um provável duplicado, um aviso discreto permite revisar e mesclar em um passo.

## Sugestões de assinatura e pessoas da mesma organização

- **Sugestões de assinatura**: quando um contato salvo não tem empresa, cargo ou telefone, o UnificaMail examina offline os e-mails recentes desse remetente armazenados neste dispositivo e sugere preencher os dados com um clique; você pode dispensar a sugestão. Ao editar um contato, se o assistente de IA integrado estiver ativado, você também pode clicar em **Extrair com IA de e-mails recentes** para preencher os campos do rascunho antes de salvar.
- **Mesma organização**: outros contatos salvos e correspondentes frequentes com o mesmo domínio de empresa ou de trabalho (exceto domínios públicos, como Gmail, Outlook, iCloud, QQ ou 163) são agrupados automaticamente no painel de detalhes do contato e no painel de contexto da leitura.

## Grupos e importação / exportação (vCard e CSV)

- **Grupos**: gerencie os grupos e inicie mensagens para um grupo pelo menu **Contatos ▾** no cabeçalho da lista, ou digite o nome do grupo direto no editor para incluir todos os membros de uma vez.
- **Importação e exportação**: abra o menu **···** no cabeçalho da lista para importar ou exportar arquivos **vCard (`.vcf`)** e **CSV (`.csv`)** (cabeçalhos de coluna comuns em inglês e chinês são reconhecidos automaticamente). Reimportar um e-mail já existente mescla e preenche os campos que faltam, sem criar duplicados; no modo de seleção múltipla, você também pode exportar apenas os contatos selecionados.

## Contexto relacionado durante a leitura e navegação

- **Painel de contexto relacionado**: ao ler qualquer mensagem, clique no ícone **Contexto relacionado** na barra de ferramentas do leitor (ou pressione `I`) para abrir o inspetor lateral (que flutua automaticamente em janelas estreitas), ancorado na mensagem atual:
  - **Pessoas nesta mensagem**: reúne remetentes e destinatários com nomes, cargos, empresas e notas pessoais salvos localmente, para você salvar contatos ou alternar o foco entre os participantes;
  - **Discussões do mesmo grupo**: mostra outras mensagens recentes compartilhadas pelo mesmo grupo de pessoas;
  - **Correspondência e arquivos compartilhados recentes**: filtre entre Todos, Deles e Enviados por você, e pré-visualize, abra ou salve anexos diretamente.
  - Clicar em uma mensagem relacionada a abre no leitor sem perder sua posição na lista, com o botão **Voltar à âncora** no topo do painel para retornar.
- **Nomes e navegação de volta**: os nomes dos contatos salvos aparecem nas listas de e-mail, nos cabeçalhos, nos cartões de conversa, em **Agora** e na paleta de comandos (`Cmd/Ctrl+K`), mantendo os endereços reais visíveis para evitar falsificação. Ao abrir a correspondência pelos detalhes de um contato, o cabeçalho da lista mostra o botão **← Contato: Nome** para voltar direto ao cartão.

## Adicionar novos destinatários automaticamente

Em **Configurações → Envio**, você pode ativar **Adicionar automaticamente novos destinatários aos contatos após o envio** (desativado por padrão):

- Com a opção ativada, depois que você envia pelo editor e a contagem para desfazer o envio termina, os destinatários que não estão no catálogo são adicionados aos contatos locais quando a entrega começa; desfazer o envio não grava nada. Seus próprios endereços e endereços do tipo `noreply` são ignorados. E-mails enviados por IA ou ferramentas externas nunca acionam essa adição.
- Com a opção desativada, ao escrever para um endereço novo aparece abaixo do cabeçalho um aviso que não bloqueia nada, com as opções **Ativar** e **Não mostrar novamente**. Ele nunca impede o envio.

## Regras, criptografia e sincronização

- O cartão **Regras e criptografia**, nos detalhes de cada contato, permite alternar no próprio lugar o remetente prioritário, a categoria, as notificações, o agrupamento e o bloqueio do remetente, verificar a chave pública OpenPGP e ir direto para as configurações de criptografia. As listas completas de regras por remetente continuam em **Configurações → Regras**.
- Com a categoria **Etiquetas e regras de remetentes** ativada na sincronização criptografada de preferências, seus contatos locais, grupos e mesclagens são sincronizados de forma criptografada com seus outros dispositivos; os correspondentes são recalculados a partir dos e-mails armazenados em cada dispositivo e não são sincronizados.
