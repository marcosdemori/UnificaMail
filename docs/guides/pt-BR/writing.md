---
title: Escrevendo e enviando
description: Redija mensagens, gerencie rascunhos e anexos, agende envios, configure o desfazer envio e acompanhe a Caixa de Saída.
---

Clique em **Escrever** no topo da barra lateral — ou clique em Responder, Responder a todos ou Encaminhar em uma mensagem — para começar a redigir.

## Onde você escreve

- Novas mensagens abrem em uma janela separada por padrão para que você possa consultar outros e-mails enquanto escreve.
- Prefere escrever dentro da janela principal? Escolha **Janela principal** em **Configurações → Envio → Abrir editor em**.
- Segure `Shift` ao clicar em **Escrever** ou em um botão de resposta para usar a outra opção apenas uma vez.

## Destinatários, anexos e rascunhos

- **Escolha a conta de envio**: quando você tem várias contas, selecione de qual enviar no topo; um texto pequeno abaixo mostra o endereço que os destinatários verão. Escrever a partir de uma conta começa com essa conta, e respostas e encaminhamentos usam a conta da mensagem original. Uma nova mensagem iniciada na **Caixa de Entrada** unificada e visualizações semelhantes começa com a conta da mensagem que você está lendo, ou com a última conta usada para envio quando nenhuma está aberta. Para sempre iniciar com uma conta específica, escolha-a em **Configurações → Envio → Conta de envio padrão**.
- **Enviar de um alias**: se sua caixa de e-mail tem aliases (um alias do iCloud ou outro endereço no seu próprio domínio), adicione-os em **Contas → Endereços de envio** e escolha um clicando no remetente. As respostas usam o endereço para o qual a mensagem foi enviada; e-mails enviados para um endereço `nome+tag@` são respondidos a partir do endereço sem a tag. Cada alias pode ter seu próprio nome de remetente, endereço Responder para e assinatura. Configure o alias primeiro no seu provedor de e-mail: se o provedor recusá-lo, o envio falha informando o motivo, e alguns provedores (como o Gmail para endereços não verificados) enviam a partir do endereço principal.
- **Usar um endereço no seu domínio.** Selecione a entrada `*@example.com` no seletor De, digite a parte antes de `@` (como `vendas`) e pressione Enter ou saia do campo. Respostas podem selecionar esse endereço automaticamente. Quando o UnificaMail reconhece um alias de recebimento, o cabeçalho da mensagem exibe **Enviado para vendas@example.com**. Responder a todos mantém outras pessoas do mesmo domínio.
- **Cco automático.** Expanda a linha De para ver quem recebe cópia oculta. Para vários endereços, passe o mouse sobre a contagem para ver a lista. A configuração se aplica sempre que você envia daquele endereço. Para alterar, edite o endereço em **Contas → Endereços de envio**.
- **Sugestões de destinatários**: comece a digitar um nome ou endereço e o UnificaMail sugere pessoas com base nos e-mails já armazenados no seu computador. Arraste endereços livremente entre Para, Cc e Cco.
- **Formatação**: redação e edição de modelos compartilham a mesma barra de ferramentas, com estilos de parágrafo, fontes e tamanhos comuns, negrito, itálico, sublinhado, tachado, cor do texto e destaque, alinhamento, listas e recuo de parágrafo (use os botões de recuo ou pressione `Ctrl/⌘+]` e `Ctrl/⌘+[` em parágrafos e listas, e `Tab` / `Shift+Tab` dentro de uma lista para aninhar ou recuar), recuo da primeira linha (o botão **Recuo da primeira linha** inicia o parágrafo do corpo recuado e é enviado assim; títulos e itens de lista não recebem esse recuo), citações, código em linha, blocos de código, divisores, links e imagens em linha; assinaturas visuais também suportam escolha de fonte e tamanho. Em painéis mais estreitos, ferramentas extras vão para **Mais formatação** à direita.
- **Anexos e imagens**: anexe arquivos, insira imagens ou cole capturas de tela diretamente. Você também pode arrastar arquivos da área de trabalho ou de uma pasta para a mensagem: imagens soltas sobre o texto entram no ponto em que você soltou, enquanto outros arquivos e imagens soltas fora do texto são anexados. Pastas não podem ser anexadas. Anexos e imagens em linha juntos têm limite padrão de **20 MB** (seu provedor pode definir um limite menor).
- **Modelos**: salve textos que você escreve com frequência como modelo e aplique-os em **Modelo** na barra inferior para continuar editando. Um modelo entra acima da assinatura e da mensagem citada sem alterá-las; se você já tiver escrito algo, o UnificaMail pergunta antes de substituir. Trocar o remetente antes de alterar qualquer coisa carrega o modelo padrão daquela conta. Novos e-mails, respostas e encaminhamentos podem ter cada um seu modelo padrão (responder a todos segue resposta), e com várias contas cada uma pode ter o seu, tudo em **Configurações → Envio → Modelos**; cada endereço de envio também pode definir o seu em **Contas → Endereços de envio**. Você também pode salvar a mensagem que está escrevendo com **Modelo → Salvar como modelo…**. Uma nova mensagem fechada contendo apenas um modelo intocado não deixa rascunho para trás.
  - **Variáveis**: ao editar um modelo, use **Inserir variável** na barra de ferramentas (ou digite `{{`) para inserir o nome do destinatário, a data de hoje, seu nome, o assunto original e muito mais. Ao redigir, elas são preenchidas com os valores reais; o que ainda não for conhecido (como sem destinatário ainda) aparece como **a preencher** e é preenchido assim que você adiciona um destinatário, ou clique para digitar o valor manualmente. Valores vinculados aos destinatários ou ao remetente exibem um sublinhado pontilhado discreto e se atualizam quando eles mudam; após editar manualmente um valor, ele deixa de acompanhar. Salvar uma mensagem como modelo transforma valores não editados de volta em variáveis. Clique em uma variável em um modelo para definir um texto padrão quando o valor for desconhecido, como “pessoal”. Se algo ainda estiver vazio ao enviar, o UnificaMail avisa.
  - **Anexos**: um modelo pode incluir arquivos que são anexados automaticamente ao aplicá-lo; trocar de modelo substitui apenas os arquivos do modelo e mantém os que você adicionou.
- **Lembrete de anexo ausente**: se sua mensagem mencionar um anexo e nenhum arquivo tiver sido adicionado, o UnificaMail lembra no primeiro clique em Enviar para que você possa anexar ou enviar assim mesmo.
- **Rascunhos locais**: o UnificaMail salva rascunhos no seu computador enquanto você digita. Abra **Rascunhos** na barra lateral para pré-visualizar, continuar editando ou descartar. Os rascunhos permanecem neste computador e não são sincronizados com outros dispositivos.

## Confirmando e desfazendo um envio

O UnificaMail adiciona duas proteções contra envios acidentais:

1. **Confirmação em dois cliques**: revise os destinatários, a conta de envio e os anexos, e confirme no segundo clique.
2. **Desfazer envio**: em **Configurações → Envio**, defina um atraso de **5, 10, 20 ou 30 segundos** (desativado por padrão) para poder cancelar antes de a mensagem sair do seu computador.

:::caution
O recurso Desfazer envio só funciona enquanto a mensagem ainda está aguardando na fila local. Depois que o servidor de e-mail aceita a mensagem, ela não pode ser cancelada.
:::

## Agendando um envio

Para programar o envio de uma mensagem para mais tarde, clique no botão de relógio à direita de **Assinatura** na barra inferior do editor:

- Escolha um atalho rápido (como mais tarde hoje, amanhã de manhã, amanhã à tarde ou próxima segunda-feira de manhã) ou escolha uma data e hora personalizadas com até um ano de antecedência.
- Depois de escolher o horário, o botão à direita muda para **Agendar envio**. Confirme no segundo clique para colocar a mensagem na **Caixa de Saída** até o horário programado.
- A **Caixa de Saída** permanece visível enquanto houver mensagens agendadas aguardando. Abra qualquer mensagem agendada lá para pré-visualizar seu conteúdo e anexos, ou escolha **Editar**, **Cancelar agendamento** (movendo de volta para Rascunhos), **Enviar agora** ou **Excluir**.

:::note
Os envios agendados são executados localmente no UnificaMail. Mantenha o UnificaMail aberto (ou minimizado em segundo plano) para que as mensagens saiam no horário; se o UnificaMail estiver fechado na hora agendada, elas serão enviadas na próxima vez que você abrir o aplicativo.
:::

## Criptografia e assinatura

Se o endereço usado para envio possuir uma chave pessoal OpenPGP (veja [Configurações](settings.md#chaves-openpgp)), a barra inferior exibe um botão OpenPGP. Use-o para criptografar ou assinar a mensagem; novas mensagens começam com os padrões definidos para o endereço.

- **Criptografar**: apenas os destinatários cuja chave pública você possui, e você mesmo, podem ler a mensagem, e o assunto fica oculto para qualquer outra pessoa. Se algum destinatário não tiver chave pública, o UnificaMail informa qual é e não envia até você adicionar a chave ou desativar a criptografia; ele nunca envia a mensagem sem criptografia por conta própria. Destinatários em Cco permanecem ocultos dos demais.
- **Assinar**: destinatários com OpenPGP podem verificar que a mensagem veio de você e não foi alterada. Outros clientes veem um anexo adicional `OpenPGP_signature.asc`.
- Mensagens criptografadas não têm prévia na Caixa de Saída nem em Enviados, e seu texto não é pesquisável.
- Mensagens enviadas por MCP ou pelo assistente integrado não são criptografadas nem assinadas.

## Caixa de Saída e Enviados

- **Caixa de Saída**: exibe mensagens na fila, agendadas para envio posterior, com falha ou com resultado incerto.
- Uma mensagem que falhou ao enviar pode ser editada e enviada novamente. Se não quiser mais enviá-la, escolha **Excluir**: a mensagem e seu rascunho são excluídos juntos.
- Se uma mensagem exibir **resultado incerto**, a conexão caiu em um momento crítico e seu servidor pode já tê-la aceito. O UnificaMail não reenviará automaticamente — verifique com o destinatário ou na pasta Enviados do webmail antes de tentar novamente de forma manual.
- **Enviados**: logo após o envio, o UnificaMail exibe uma cópia local. Assim que a cópia salva pelo provedor sincroniza de volta, o UnificaMail mescla as duas automaticamente para evitar duplicatas.

Com a configuração padrão, seu provedor cuida da cópia no servidor quando você usa o servidor de saída da conta. Se um alias tiver seu próprio servidor de saída, o UnificaMail salva uma cópia na pasta Enviados da conta. Escolher uma pasta específica para qualquer endereço salva a cópia lá. Alguns provedores também mantêm uma cópia em Enviados. A pasta escolhida fica definida quando a mensagem entra na Caixa de Saída.

Se a Caixa de Saída mostrar **Falha ao salvar** para uma cópia enviada, o servidor de saída já aceitou a mensagem. Escolha **Tentar novamente** na janela principal para salvar a cópia outra vez. O destinatário não receberá outra mensagem.
