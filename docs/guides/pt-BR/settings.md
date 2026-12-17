---
title: Aparência, notificações e atalhos
description: Personalize tema e layout, controle notificações e comportamento em segundo plano e consulte os atalhos de teclado.
---

Pressione `Cmd + ,` (macOS) ou `Ctrl + ,` (Windows / Linux), ou abra **Configurações** pelo menu do aplicativo, para ajustar o UnificaMail ao seu fluxo de trabalho. Clique em **UnificaMail e o número da versão** no canto inferior esquerdo de Configurações para ver atualizações e informações do projeto.

## Aparência e layout

Em **Configurações → Aparência**:

- **Tema e cor de destaque**: siga o tema do sistema ou escolha modo claro/escuro e defina uma cor de destaque personalizada.
- **Lista de mensagens**: alterne entre **Visualização dividida** e **Painel único**, ative ou desative **Agrupar por data**, escolha o **Primeiro dia da semana**, ajuste a **Densidade da lista** (Compacta / Padrão / Confortável), alterne **Mostrar divisores**, defina **Linhas de prévia da mensagem** e escolha se visualizações com várias contas identificam cada caixa de e-mail por nome, barra lateral de cor ou ícone pequeno da conta.
- **Fontes e tamanhos**: texto da interface (tamanho de `14`–`20 px` e fonte da interface) e texto da mensagem (tamanho de `12`–`20 px` e fonte da mensagem) são configurados separadamente, vêm com padrões equilibrados e podem ser redefinidos com um clique. Abra **Fonte da interface** ou **Fonte da mensagem** para buscar e escolher qualquer família instalada ou voltar para **Fonte padrão**. Se a lista de fontes não puder ser lida, você ainda pode digitar nomes de famílias separados por vírgula.
- **Agora**: reative seções ocultas ou mude para ordem fixa e arraste as seções para onde desejar.
- **Etiquetas locais**: em **Configurações → E-mail → Etiquetas**, crie etiquetas, edite nomes e cores, exclua etiquetas (sem excluir e-mails) e reordene-as na barra lateral arrastando ou usando os botões de seta.

## Notificações e selo de não lidos

Em **Configurações → Notificações**:

- **Mostrar conteúdo das notificações**: exibe remetentes, assuntos e botões de cópia rápida de códigos de verificação nas notificações do sistema. Desative se preferir notificações privadas na tela de bloqueio ou durante compartilhamento de tela.
- **Silenciar notificações e regras de remetentes**: clique no endereço de um remetente no cabeçalho de uma mensagem e desative **Notificações de novos e-mails** para silenciar alertas na área de trabalho e avisos de códigos de verificação desse remetente; você também pode ir diretamente de **Configurações → Notificações → Remetentes silenciados** para **Configurações → Contatos** para gerenciar regras de **Prioritários**, **Categorias**, **Agrupados**, **Silenciados** e **Bloqueados**.
- **Escopo de notificações de novos e-mails**: escolha em **Configurações → Notificações** se os alertas disparam para **Todos os novos e-mails** (padrão), **Apenas lista principal** (silenciando Notificações e Newsletters recolhidas) ou **Apenas remetentes prioritários** (o que também limita o piscar da bandeja e a cópia automática de códigos de verificação).
- **Caixa de Entrada Focada e escopo da contagem de não lidos**: em **Configurações → E-mail → Recebimento**, ative ou desative **Ativar Caixa de Entrada Focada** (ativada por padrão) e opcionalmente ative **Contar apenas e-mails da lista principal nos selos de não lidos** (desativada por padrão) para excluir Notificações e Newsletters recolhidas das contagens da Caixa de Entrada na barra lateral e do selo do ícone do aplicativo.
- **Selo no ícone do aplicativo**: exibe a contagem de não lidos da caixa de entrada unificada. Desative ou escolha quais contas entram na contagem em **Configurações → Notificações → Selo no ícone do aplicativo**. No macOS aparece no ícone do Dock e em ambientes Linux compatíveis no ícone do lançador. No Windows aparece no botão da barra de tarefas (“9+” acima de nove) e o ícone da bandeja ganha um ponto azul; passe o mouse sobre ele para ver a contagem.
- **Piscar ícone da bandeja (Windows)**: desativado por padrão. Quando ativado, o ícone da bandeja pisca quando chegam novos e-mails com o UnificaMail em segundo plano e para assim que você abre a janela principal. O Windows 11 oculta ícones da bandeja por padrão; para ver o ponto e o piscar rapidamente, ative o UnificaMail em **Configurações do Windows → Personalização → Barra de tarefas → Outros ícones da bandeja do sistema**.

## Rede e proxy

Em **Configurações → Rede**, você gerencia o modo de conexão padrão do UnificaMail e visualiza ou substitui rotas para contas de e-mail, tradução, serviços de IA e Sincronização e backup em um só lugar:

- **Rota padrão do aplicativo**: escolha entre três modos; as alterações entram em vigor imediatamente:
  - **Padrão** (opção padrão): segue as configurações estáticas de proxy e regras de exceção do sistema operacional, conectando diretamente quando não houver proxy estático ativo. Se sua rede depender apenas de um script PAC, escolha **Proxy personalizado**.
  - **Conexão direta**: ignora o proxy estático do sistema operacional e conecta diretamente; adaptadores virtuais de rede no nível do sistema (TUN) continuam roteando o tráfego normalmente.
  - **Proxy personalizado**: informe host, porta, credenciais opcionais e se imagens remotas de mensagens podem carregar por ele. O UnificaMail nunca volta silenciosamente para conexão direta quando um proxy falha.
- **Teste de conectividade**: clique no botão de teste em **Padrão**, **Proxy personalizado** ou nas configurações de proxy dedicadas de qualquer recurso para verificar o acesso na hora. Os resultados mostram se um proxy do sistema foi detectado, o tempo de cada etapa e o motivo de eventual falha, sem enviar nenhum e-mail ou dado de conta.
- **Substituições por recurso**: tradução de e-mails e serviços de IA seguem o padrão do aplicativo por padrão e podem ser alterados para **Conexão direta** ou proxy dedicado em **Configurações → Rede**. Contas de e-mail individuais (incluindo contas com login no navegador) podem substituir sua rota na seção recolhida **Avançado** na parte inferior da página de detalhes da conta. Sincronização e backup gerencia sua própria rota em suas configurações e exibe um resumo na página Rede.
- **Sincronização entre dispositivos (desativada por padrão)**: quando a sincronização na nuvem está configurada, você pode optar por sincronizar **Rotas de rede e proxy** em **Configurações → Rede** ou **Configurações → Sincronização e backup**. A rota de conexão da própria Sincronização e backup permanece sempre local para evitar bloqueio de sincronização, e senhas de proxy só sincronizam quando a sincronização de credenciais sensíveis também estiver ativada.

## Execução em segundo plano e início com o sistema

Em **Configurações → Geral**:

- **Ao fechar a janela principal**: pergunta por padrão se deve continuar em segundo plano ou encerrar, ou você pode definir uma escolha fixa. Manter em segundo plano preserva alertas de novos e-mails e conexões de ferramentas externas de IA.
- **Economia de energia em segundo plano**: desativada por padrão. Quando ativada, a janela principal oculta imediatamente e libera sua memória assim que rascunhos são salvos e tarefas pendentes terminam. Reabri-la durante esse intervalo traz de volta a mesma janela. Se o salvamento falhar, suas edições permanecem na janela para revisão ao retornar. Uma inicialização silenciosa carrega a interface sob demanda.
- **Iniciar ao fazer login**: desativado por padrão. Quando ativado, você também pode marcar **Iniciar silenciosamente** para que o UnificaMail abra discretamente em segundo plano.
- **Aplicativo de e-mail padrão**: confira o status atual em **Configurações → Geral → Aplicativo de e-mail padrão** e registre o UnificaMail como manipulador padrão de e-mail do sistema. Clicar em links `mailto:` em outros aplicativos abre um rascunho preenchido no UnificaMail com destinatários, assunto e corpo; quando o modo de redação está definido para nova janela e o UnificaMail está na bandeja em segundo plano, apenas a janela de redação aparece sem trazer a janela principal sobre seu navegador. No Windows, clicar no botão abre Configurações do Sistema → Aplicativos padrão para escolher o UnificaMail (o status atualiza automaticamente ao voltar); no macOS, uma janela nativa de confirmação faz a troca diretamente. O UnificaMail nunca pede ao iniciar para se tornar seu aplicativo padrão.
- **Ícone na barra de menus (macOS)**: clique para abrir o menu. Com o ícone ativado, você também pode habilitar **Ocultar do Dock enquanto estiver em segundo plano**. Fechar a janela principal remove o UnificaMail do Dock e do Cmd+Tab. A barra de menus exibe a contagem configurada de não lidos. Escolha **Abrir UnificaMail** no menu ou abra o aplicativo novamente.

## Assinaturas de e-mail

Ao criar ou editar uma assinatura em **Configurações → Envio**, você pode escolher entre dois modos de edição:

- **Visual**: o mesmo editor simples usado ao redigir, ideal para texto, links e imagens comuns.
- **Código-fonte HTML**: escreva ou cole HTML diretamente, ideal para layouts de geradores de assinatura online ou copiados de outro cliente de e-mail. Tabelas e estilos em linha comuns (cores, fontes, espaçamentos, bordas etc.) são preservados para que a mensagem enviada fique como você escreveu.

Alguns detalhes sobre assinaturas em código-fonte:

- Ao redigir uma mensagem, uma assinatura em código-fonte é um bloco somente leitura: você pode excluí-la por inteiro ou trocá-la por outra assinatura, mas não editar dentro dela. Para alterar, edite em Configurações.
- Voltar uma assinatura em código-fonte para Visual descarta tabelas e estilos personalizados, sem possibilidade de recuperação após salvar. O UnificaMail pede confirmação antes.
- Imagens embutidas diretamente no código são convertidas em imagens em linha da assinatura ao salvar. Imagens que apontam para um endereço web não são mantidas; baixe-as e adicione-as à assinatura.
- Scripts, conteúdo oculto e posicionamento flutuante, que são inseguros ou podem cobrir a mensagem, são removidos automaticamente.

## Sincronização e backup

Em **Configurações → Sincronização e backup**, você pode manter suas configurações do UnificaMail sincronizadas entre dispositivos ou salvar arquivos de backup criptografados offline (`.unificamailbak`):

- **Use seu próprio armazenamento**: conecte seu próprio serviço de armazenamento — WebDAV (como Nutstore ou Nextcloud), armazenamento de objetos compatível com S3, GitHub Gist, Gitee, Gitea, GitLab ou CNB — e proteja seus dados com uma frase secreta de sincronização criptografada no dispositivo antes de qualquer envio. No desktop, o GitHub Gist também permite deixar o token em branco para reutilizar seu login local da CLI do GitHub (`gh`) sem salvar token. Você também pode exportar e restaurar backups locais criptografados `.unificamailbak` sem conectar nenhum armazenamento em nuvem.
  - Para **Nutstore (Jianguoyun) WebDAV**, use uma senha de aplicativo de terceiros gerada em Informações da Conta → Opções de Segurança (não sua senha de login), e crie a pasta de nível superior de destino (como `unificamail`) no Nutstore antes ou aponte a URL para uma pasta existente.
  - Para provedores de hospedagem de código, crie um token de acesso com escopo mínimo: `gist` para GitHub, `gists` para Gitee, `write:repository` para Gitea, `write_repository` para GitLab e `repo-code:rw` para CNB.
- **O que é sincronizado**: configurações de contas de e-mail, aliases de envio, assinaturas com imagens em linha, modelos de e-mail, etiquetas locais, regras de contatos e remetentes e preferências do aplicativo. Rotas de rede e proxy **não** são sincronizadas por padrão e podem ser habilitadas quando quiser (a rota de conexão da própria Sincronização e backup sempre fica local). Mensagens de e-mail, rascunhos e tokens de login OAuth nunca são enviados; contas OAuth sincronizam seu perfil de caixa de e-mail e apenas pedem login novamente em um novo dispositivo.
- **Proteções para senhas e conexões personalizadas**: senhas de contas não-OAuth e chaves de IA ou tradução **não** são sincronizadas por padrão — você pode habilitar quando quiser e limpar segredos remotos a qualquer momento. Conexões personalizadas sem criptografia ou certificados autoassinados importados em um novo dispositivo exigem confirmação novamente antes de conectar.
- **Configuração inicial e chave de recuperação**: ao inicializar um novo cofre de sincronização em um local remoto vazio, a frase secreta escolhida deriva chaves de criptografia localmente (separadas do login do armazenamento). Logo após a criação do cofre, o UnificaMail exibe as 24 palavras em inglês que compõem sua chave de recuperação para copiar ou salvar em um arquivo de texto (no desktop pergunta onde salvar; na web faz o download); você também pode consultá-la depois em **Ver chave de recuperação**. Em outros dispositivos que ingressarem nesse cofre, digite a mesma frase secreta para desbloquear e mesclar. Se esquecer sua frase secreta, clique em **Esqueceu sua frase secreta?** na janela de desbloqueio, informe a chave de recuperação salva e defina uma nova frase secreta — os dados sincronizados não precisam ser recriptografados, e backups `.unificamailbak` também abrem com a chave de recuperação. A chave de recuperação é tão importante quanto a frase secreta: ela desbloqueia todos os dados sincronizados, portanto guarde-a offline e nunca tire captura de tela nem compartilhe. Ela continua funcionando mesmo após redefinir a frase secreta.
- **Sincronização silenciosa em segundo plano, sincronizar agora e restaurar do remoto**: alterações sincronizam automaticamente após uma breve pausa, e você também pode clicar em **Sincronizar agora** para mesclar a qualquer momento ou **Restaurar do remoto** para substituir itens locais selecionados pelos do cofre remoto (um snapshot local de segurança é salvo automaticamente antes, e e-mails locais, arquivos e rascunhos nunca são excluídos). O canto superior direito da barra de título permanece discreto quando tudo está saudável e exibe um indicador de sincronização na nuvem apenas durante a sincronização, em caso de erro ou quando a sincronização automática precisar de desbloqueio. Entrar em um cofre existente ou restaurar um arquivo `.unificamailbak` sempre mostra uma prévia antes e salva um backup local de segurança antecipadamente.

## Chaves OpenPGP

Em **Configurações → Criptografia de e-mail**, você pode manter suas chaves OpenPGP no UnificaMail — o mesmo tipo de chave usada pelo Thunderbird, GnuPG e outros aplicativos OpenPGP. Isso protege os e-mails em si e é independente da frase secreta de **Sincronização e backup**, que criptografa as configurações sincronizadas.

- **Criar chave…**: cria uma nova chave para um dos seus endereços. ECC (Curve25519) é recomendado; RSA está disponível para contatos em softwares antigos. Escolha a validade (três anos por padrão). Se o endereço ainda não tiver chave pessoal, a nova chave passa a ser ela.
- **Importar chaves…**: cole um bloco de chave ou escolha um arquivo de chave (`.asc`, `.gpg`, `.pgp` ou `.key`). O UnificaMail mostra quais chaves encontrou; desmarque as que não desejar. Um arquivo pode conter várias chaves, e tanto suas próprias chaves (com a chave secreta) quanto chaves públicas de contatos podem ser importadas.
- **Buscar chave online…**: pesquisa a chave pública de um contato por endereço de e-mail, primeiro no domínio de e-mail dele e depois em keys.openpgp.org, usando as configurações de conexão de uma das suas contas. Nada é pesquisado a menos que você faça a busca. Compare a impressão digital (fingerprint) com o contato antes de confiar em uma chave encontrada.
- **Senha da chave secreta**: se sua chave secreta estiver protegida, digite a senha atual uma vez. O UnificaMail passa a protegê-la com uma senha própria mantida no cofre de credenciais do sistema e não salva a sua.
- **Chaves pessoais**: escolha qual das suas chaves pertence a cada endereço e se novas mensagens desse endereço começam criptografadas ou assinadas.
- **Detalhes e compartilhamento**: clique em uma chave para ver sua impressão digital, algoritmo, data de expiração e subchaves. Use o botão copiar para copiar a chave pública e enviá-la a outras pessoas.
- **Alterar expiração…, Fazer backup da chave secreta…, Revogar…**: para suas próprias chaves. O backup é salvo em um arquivo de sua escolha, protegido com uma nova senha digitada duas vezes; você precisa tanto do arquivo quanto da senha para restaurar a chave. Revogar é permanente: a chave ainda abre e-mails antigos, mas contatos deixam de usá-la assim que recebem sua chave pública atualizada. Após alterar a expiração ou revogar, copie e compartilhe novamente a chave pública.
- **Excluir**: excluir uma chave com chave secreta pede confirmação. Sem um backup, você não poderá mais ler e-mails criptografados para aquela chave.

### Lendo e-mails criptografados

Quando você abre uma mensagem criptografada com OpenPGP, seja como anexo criptografado (PGP/MIME, usado pelo Thunderbird) ou um bloco `-----BEGIN PGP MESSAGE-----` no texto, o UnificaMail a descriptografa com sua chave secreta importada e a exibe no lugar do conteúdo criptografado:

- Uma linha acima do texto informa se foi assinada e por quem. Uma assinatura feita com uma chave cujo endereço não corresponde ao remetente, ou com chave expirada ou revogada, exibe um aviso. Uma chave que você não importou aparece como desconhecida.
- Arquivos dentro da mensagem criptografada são listados abaixo dela e podem ser salvos um a um.
- Mensagens formatadas mantêm a formatação e as imagens internas. Imagens da internet nunca são carregadas em uma mensagem descriptografada, e ela não pode ser traduzida.
- O conteúdo descriptografado não é salvo em lugar nenhum: não é pesquisável e é descriptografado novamente cada vez que você abre a mensagem.
- Se nenhuma das suas chaves corresponder, o UnificaMail informa para qual chave a mensagem foi criptografada e exibe a mensagem como chegou.
- Se apenas parte do texto de uma mensagem estiver criptografada, apenas essa parte é exibida, com uma observação de que o restante não estava criptografado.

Mensagens assinadas que não estão criptografadas mostram a mesma linha de assinatura acima da mensagem. Uma assinatura só é considerada válida quando cobre tudo o que a mensagem exibe; um bloco assinado ao lado de outro texto ou de uma versão formatada não é informado como assinado.

Para enviar e-mails criptografados ou assinados, veja [Escrevendo e enviando](writing.md#criptografia-e-assinatura).

## Atalhos de teclado

Quando não estiver digitando em uma caixa de texto na janela principal, pressione `?` a qualquer momento para ver todos os atalhos:

| Atalho | Ação |
| --- | --- |
| `J` / `↓` | Próxima mensagem |
| `K` / `↑` | Mensagem anterior |
| `Enter` / `O` | Abrir a primeira mensagem |
| `/` | Buscar e-mails |
| `⌘K` (Mac) · `Ctrl+K` (Windows e Linux) | Abrir a paleta de comandos para buscar e-mails ou trocar de perfil |
| `⌘1–6` (Mac) · `Ctrl+1–6` (Windows e Linux) | Alternar para o perfil atribuído a esse número no aplicativo desktop |
| `E` | Arquivar (ou mover de volta para a caixa de entrada) |
| `V` | Mover para pasta |
| `L` | Etiquetar mensagem |
| `S` | Adicionar ou remover estrela |
| `U` | Marcar como lida ou não lida |
| `#` / `Delete` | Excluir mensagem |
| `R` / `A` / `F` | Responder / Responder a todos / Encaminhar |
| `Cmd/Ctrl + A` | Selecionar todas as mensagens na lista |
| `Cmd/Ctrl + B` | Recolher ou expandir a barra lateral |
| `Cmd/Ctrl + J` | Abrir ou fechar o assistente de IA (ou o menu de escrita com IA ao redigir) |
| `Cmd/Ctrl + ,` | Abrir Configurações |
| `Esc` | Voltar para a lista / sair da seleção / interromper resposta da IA |
| `?` | Mostrar todos os atalhos |

:::tip
Se você usa entrada por voz ou ferramentas assistivas e quer evitar acionamentos acidentais, desative os atalhos de tecla única em **Configurações → Atalhos de teclado**. Os atalhos com `Cmd/Ctrl` e `Esc` continuam funcionando.
:::
