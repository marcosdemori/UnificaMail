---
title: Usando o assistente de IA
description: Conecte um provedor de IA ou modelo local para fazer perguntas sobre seus e-mails, resumir mensagens longas e ajudar na redação.
---

A IA no UnificaMail é totalmente opcional. Se você não adicionar um provedor, a IA permanece desativada e todo o restante funciona normalmente. Antes de enviar qualquer conteúdo de e-mail para um provedor de IA pela primeira vez, o UnificaMail solicita seu consentimento, que pode ser revogado a qualquer momento em Configurações.

## Passo 1: Conecte um provedor de IA

Você pode conectar a IA na última etapa do guia de boas-vindas, ou a qualquer momento depois em **Configurações → Integrações → IA**, na faixa **Conectar IA** na parte inferior do **Agora**, ou pressionando `Cmd/Ctrl + J`:

1. Escolha um provedor popular em nuvem, selecione um serviço local **Ollama / LM Studio / Magpie**, ou pesquise no catálogo e em endpoints **Personalizados**.
2. Para provedores em nuvem predefinidos, basta colar sua chave de API (serviços locais não exigem chave) e clicar em **Conectar**; expanda a seção de personalização ou opções avançadas se precisar alterar nome, URL base, protocolo ou adicionar cabeçalhos HTTP personalizados.
3. Escolha seu **Modelo padrão**. No guia de boas-vindas ou na caixa de configuração rápida, você pode revisar o aviso de privacidade e ativar opcionalmente a tradução por IA em uma única etapa, ou salvar primeiro e aprovar o consentimento quando usar a IA pela primeira vez. Em Configurações, você também pode clicar em **Testar** para enviar uma mensagem curta de teste (nenhum conteúdo de e-mail é enviado).

Na lista de provedores, clique em **Buscar modelos** (ícone de atualizar) a qualquer momento para obter e armazenar em cache os modelos mais recentes da API, ou clique em **Modelos** para abrir o gerenciador de modelos do provedor. Lá você pode adicionar modelos personalizados, editar nomes de exibição, janelas de contexto, limite de tokens de saída, suporte a chamadas de ferramentas e raciocínio, além de testar modelos individuais diretamente. O seletor de modelos abre imediatamente a partir dos modelos em cache e predefinidos sem travar em APIs sem resposta.

Em **Modelos e raciocínio**, configure modelos e níveis de raciocínio separados para **Chat do assistente**, **Resumos e escrita** (resumos de e-mail, visão geral do Agora, tarefas e ajuda na escrita) e **Tradução**. Quando um modelo permite desativar o raciocínio, resumos/escrita e tradução solicitam **Desativado** por padrão, enquanto o chat segue o padrão do provedor. Para modelos personalizados cujos recursos de raciocínio não são anunciados automaticamente, declare-os na aba **Modelos** do provedor. Seu provedor pode ajustar o nível solicitado.

:::tip[Quer manter seus e-mails completamente no seu próprio computador?]
Conecte um serviço de modelo local como **Ollama** ou **LM Studio**. Nenhuma chave é necessária e seus e-mails nunca saem da sua máquina.
:::

## Pergunte sobre seus e-mails

Com o assistente ativado, você pode conversar com ele para localizar, organizar ou redigir respostas:

- **Onde abrir**: digite diretamente na caixa na parte inferior do **Agora**, ou clique no botão do assistente no canto inferior direito de qualquer página de e-mail (`Cmd/Ctrl + J`) para abrir o painel lateral.
- **Sugestões rápidas de perguntas**: passe o mouse sobre o botão do assistente no canto inferior direito para ver três sugestões adaptadas ao que está na tela (sua lista, e-mail aberto, seleção ou rascunho). Clique em uma para perguntar imediatamente — as sugestões são geradas localmente e nada é enviado até você clicar.
- **O que você pode perguntar**: experimente “Quais e-mails precisam de resposta hoje?”, “Transforme estes e-mails de reunião em uma lista de tarefas” ou “Redija uma recusa educada para Alex”. E-mails e rascunhos mencionados pelo assistente aparecem como cartões clicáveis para abrir.
- **Editar e tentar novamente**: passe o mouse sobre qualquer mensagem do chat para copiar, editar sua própria mensagem no local, gerar novamente a última resposta ou continuar uma resposta que foi interrompida.
- **Histórico**: as conversas ficam no seu computador. Clique no ícone de relógio para revisitar ou continuar conversas anteriores, ou desative o salvamento e limpe o histórico em Configurações.

:::note[Limites de segurança]
- Em **Configurações → Integrações → IA → Assistente**, escolha quais caixas de e-mail o assistente pode ler e adicione instruções personalizadas (como a forma de chamá-lo) em **Chat e permissões**.
- O assistente **não pode excluir e-mails**. Quando ele quer enviar um e-mail, exibe por padrão um cartão de confirmação com destinatários, assunto, texto e anexos — nada é enviado até você clicar em **Enviar**.
:::

## Resumir um e-mail

Abra um e-mail e clique em **Resumo com IA** (ícone de brilho) na barra de ferramentas do leitor:

1. Escolha um estilo (**Breve**, **Detalhado** ou **Pontos principais**, que destaca eventuais tarefas) e um idioma.
2. Clique em **Resumir**. O resumo aparece acima da mensagem, onde você pode copiar, gerar novamente, recolher para uma linha ou clicar em **Perguntar mais** para continuar no painel do assistente.
3. Os resumos são salvos localmente, de modo que reabrir o e-mail exibe o resumo imediatamente sem enviar a mensagem de novo.

Se quiser que e-mails de remetentes específicos — ou todos os e-mails mais longos — sejam resumidos automaticamente ao abrir, ative essa opção no painel de resumo ou em **Configurações → Integrações → IA → Resumos de e-mail** (desativada por padrão).

## Escrever e aprimorar com IA

Na janela de redação, clique em **Escrita com IA** (ícone de brilho) na barra de ferramentas ou pressione `Cmd/Ctrl + J` no corpo do e-mail:

- **Rascunho**: escreva algumas anotações e deixe a IA transformá-las em um e-mail completo (respostas seguem por padrão o idioma da mensagem que você está respondendo).
- **Reescrever**: selecione um trecho (ou não selecione nada para usar tudo o que escreveu) e escolha **Aprimorar**, **Mais formal**, **Mais amigável**, **Mais conciso**, **Expandir**, **Traduzir para…** ou sua própria instrução.
- **Revisar**: destaca claramente palavras removidas e adicionadas para você conferir cada alteração.

Os resultados aparecem em um cartão de prévia logo abaixo do seu texto e nunca alteram o rascunho sozinhos. Clique em **Aceitar** quando estiver satisfeito (um Desfazer restaura o texto anterior), ou escolha **Inserir abaixo**, **Tentar novamente** ou **Descartar**. Mensagens originais citadas e imagens nunca são enviadas nem modificadas.

<details>
<summary><strong>Usar um proxy apenas para IA</strong></summary>

A IA conecta-se diretamente por padrão e não usa os proxies das suas contas de e-mail. Abra **Avançado** na parte inferior de **Configurações → Integrações → IA** para configurar um proxy exclusivo para IA e ative-o por provedor. Se o proxy falhar, as solicitações param com erro e nunca conectam diretamente de forma silenciosa.

</details>
