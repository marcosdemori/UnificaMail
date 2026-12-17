---
title: Conectar outras ferramentas de IA
description: Permita que outras ferramentas de IA no seu computador (como Claude Code, Cursor ou Codex) leiam e gerenciem seus e-mails localmente.
---

Além do assistente integrado, o UnificaMail pode expor uma conexão local (MCP) para que outras ferramentas de IA no seu computador — como Claude Code, Codex, Cursor, OpenCode, Hermes, Trae, Kimi Code ou ZCode — possam buscar seus e-mails, organizar mensagens, preparar rascunhos ou enviar e-mails.

Este recurso vem **desativado por padrão**.

:::caution[Leia antes de ativar]
Com o interruptor principal ativado, ferramentas locais de IA conectadas podem:
- ler e-mails e conversas em todas as suas contas, marcar como lido, adicionar estrela, arquivar localmente, criar pastas nas suas contas de e-mail ou mover mensagens entre pastas comuns do servidor;
- criar e editar rascunhos, anexar arquivos locais e exportar anexos recebidos para o seu computador;
- **enviar e-mails diretamente, sem pedir confirmação para cada mensagem**.

Elas **não podem excluir e-mails por padrão e nunca podem excluir ou esvaziar nenhuma pasta**; se você quiser que uma ferramenta externa limpe mensagens indesejadas, poderá confirmar separadamente e ativar **Permitir que agentes externos movam e-mails para a Lixeira** após habilitar o MCP (um lembrete permanece visível enquanto estiver ativado). Mesmo ativado, as ferramentas só podem mover mensagens de fora da Lixeira para a Lixeira de cada conta e **nunca podem esvaziar a Lixeira nem excluir e-mails permanentemente**. Lembre-se de que ferramentas externas podem enviar os e-mails lidos para seus próprios provedores de IA, portanto conecte apenas ferramentas em que você confia.
:::

## Como ativar e conectar

1. Abra **Configurações → MCP**, ative o interruptor e revise o aviso de autorização.
2. Em **Conectar um agente**, escolha sua ferramenta:
   - **Claude Code, Codex, OpenCode, Hermes, Kimi Code, ZCode**: o UnificaMail se adiciona à sua configuração pessoal preservando as configurações existentes. No ZCode, envie `/reload` em uma tarefa aberta.
   - **Cursor, Trae**: abre o fluxo oficial de importação da ferramenta para você confirmar dentro daquele aplicativo.
   - **Outras ferramentas compatíveis com MCP**: expanda a configuração manual e copie o comando ou trecho para a sua ferramenta.
3. Recarregue a ferramenta se necessário e clique em **Verificar conexão do UnificaMail** para confirmar a configuração.

## Bom saber

- **Mantenha o UnificaMail em execução**: as ferramentas externas permanecem conectadas mesmo quando você fecha a janela principal e deixa o UnificaMail em segundo plano. Encerrar o UnificaMail completamente ou desativar o MCP desconecta todas imediatamente.
- **Indicador de conexão**: enquanto ativado, um ícone MCP aparece no canto superior direito da barra de título, com um ponto verde sempre que uma ferramenta estiver conectada.
- **Desative a qualquer momento**: desligue o MCP em **Configurações → MCP** para interromper o acesso imediatamente. Qualquer mensagem já na fila da Caixa de Saída precisa ser cancelada lá.
- **Anexos exportados**: arquivos exportados por uma ferramenta externa permanecem no seu computador até que você os remova.
