---
title: Privacidade
description: O que o UnificaMail mantém no seu computador, a que ele se conecta e quando envia informações.
sidebar:
  order: 90
---

O UnificaMail não possui servidor de e-mail próprio. O aplicativo desktop armazena e-mails e senhas no seu próprio computador. O UnificaMail não coleta dados de uso.

## Mantido no seu computador

- **E-mails**: listas de mensagens, mensagens baixadas, rascunhos e anexos ficam armazenados localmente. O UnificaMail não criptografa esses arquivos por conta própria, portanto proteja seu computador com senha. Uma conta POP3 baixa cada mensagem por completo; manter ou não a cópia no servidor depende da configuração escolhida, e excluir a cópia no servidor mantém intacta a cópia neste dispositivo.
- **Senhas e chaves**: armazenadas no cofre de senhas do próprio sistema operacional (Chaves no macOS, Gerenciador de Credenciais no Windows ou Secret Service no Linux) e nunca exibidas novamente.
- **Chats de IA, resumos de e-mail e traduções**: armazenados localmente.

Os códigos de verificação são reconhecidos localmente. A cópia automática de códigos recebidos vem desativada por padrão; ativá-la substitui a área de transferência do sistema. O histórico da área de transferência e outros aplicativos com acesso a ela podem reter o texto. Ferramentas de área de transferência entre dispositivos gerenciam transmissão e armazenamento segundo suas próprias configurações e políticas de privacidade. O UnificaMail não se conecta diretamente a serviços de teclado nem revoga cópias em outros dispositivos.

## A que o UnificaMail se conecta

| Conexão | Quando | O que é enviado |
| --- | --- | --- |
| Seu provedor de e-mail | Ao fazer login, receber e enviar e-mails e baixar mensagens recentes da caixa de entrada, se ativado | Seus dados de login e seus e-mails |
| Serviço de login e e-mail da Microsoft | Ao adicionar uma conta Outlook ou Microsoft 365, manter o login ativo e sincronizar ou enviar e-mails | Dados de login e seus e-mails (diretamente via HTTPS criptografado ao serviço de login e e-mail da Microsoft; sua senha é digitada apenas no navegador) |
| GitHub ou CNB | Ao verificar e baixar atualizações na inicialização e durante o uso (GitHub por padrão, ou CNB se selecionado em Configurações → Sobre; alterna para a outra fonte se inacessível; o download automático pode ser desativado); e ao executar o teste de conectividade para o GitHub apenas quando você clica no botão de teste em Configurações → Rede ou Configurações → Sincronização e backup | Nenhum conteúdo de e-mail nem dados de conta |
| Um serviço de tradução | Somente após você concordar e usar a tradução | O assunto e o texto da mensagem |
| O provedor de IA adicionado por você | Somente após você concordar e usar a IA | Veja abaixo |
| models.dev | Ao abrir as configurações de IA | Baixa a lista pública de provedores e modelos de IA e seus ícones; nenhum conteúdo de e-mail ou chave |
| Imagens em e-mails | Pergunta primeiro por padrão (pode sempre permitir remetentes específicos, domínios ou todos) | Uma solicitação ao site que hospeda a imagem |
| Avatares de remetentes | Desativado por padrão | Um hash do endereço do remetente para o Gravatar; o domínio do remetente para o DuckDuckGo ou Google |
| Sincronização de configurações criptografada de ponta a ponta (opcional) | Somente após você configurar em Configurações → Sincronização e backup | Envia configurações, assinaturas, modelos, etiquetas e regras criptografados de ponta a ponta apenas para o armazenamento que você escolher (WebDAV, S3, GitHub Gist, Gitee, Gitea, GitLab ou CNB); no desktop, o GitHub Gist pode reutilizar opcionalmente seu login local da CLI do GitHub (`gh`) sem salvar token. Conteúdo de e-mails, rascunhos e tokens OAuth nunca são enviados; senhas não-OAuth e chaves de API permanecem desativadas por padrão |
| Busca de chaves OpenPGP | Somente quando você busca em Configurações › Criptografia de e-mail | O endereço pesquisado, para o domínio de e-mail dele e para keys.openpgp.org |

## O que a IA envia

O UnificaMail pergunta antes do primeiro uso. Depois disso, para realizar o que você pediu, envia o que você digitar e, dos e-mails ou rascunhos envolvidos, o texto, assunto, remetente, destinatários, data e nomes dos anexos. O assistente busca e lê e-mails para responder a você, então várias mensagens podem estar envolvidas; em Configurações você escolhe quais caixas de e-mail ele pode ler. O conteúdo de anexos e imagens não é enviado.

Se você ativar o resumo automático de e-mails ao abrir ou sempre resumir determinados remetentes, esses e-mails serão enviados ao serem abertos. Ambas as opções vêm desativadas por padrão.

Com um modelo executado no seu computador, como o Ollama, seus e-mails vão apenas para esse modelo. O Magpie também roda localmente, mas pode encaminhar solicitações aos serviços externos que você configurou, então essas solicitações podem sair do seu computador. Você pode revogar seu consentimento a qualquer momento em Configurações.

Cada conta de e-mail pode ter seu próprio proxy. Se o proxy não puder ser alcançado, o UnificaMail para; ele nunca se conecta diretamente de forma silenciosa.

O status de leitura e estrela em uma conta POP3 fica neste computador e não é enviado de volta ao provedor, portanto outros dispositivos não verão essas alterações. Se você desativar a criptografia em uma conta POP3, a senha de recebimento e as mensagens completas baixadas trafegarão em texto simples, e o UnificaMail solicitará confirmação ao adicionar ou editar a conexão.

## Permitindo que outras ferramentas de IA usem seus e-mails

O UnificaMail pode permitir que outras ferramentas de IA neste computador leiam e gerenciem seus e-mails. Isso vem desativado por padrão. Quando ativado, ferramentas conectadas podem acessar todas as contas, gerenciar rascunhos, adicionar e exportar anexos e enviar e-mails diretamente sem pedir confirmação por mensagem; elas podem repassar o conteúdo dos e-mails para seu próprio provedor de IA. Mover e-mails recebidos para a Lixeira também vem desativado por padrão e exige uma caixa de confirmação separada; mesmo ativado, as ferramentas conectadas só podem mover mensagens fora da Lixeira para a Lixeira de cada conta e nunca podem esvaziar a Lixeira ou excluir e-mails permanentemente. Você pode desativar qualquer uma das permissões em Configurações a qualquer momento (desativar o MCP também limpa a permissão da Lixeira, exigindo nova confirmação ao reativar).

## Ao auto-hospedar o UnificaMail Server

A instância armazena os e-mails, rascunhos, anexos e configurações de cada usuário no próprio disco. Ela criptografa as credenciais das caixas de e-mail no cofre do usuário. O administrador controla o servidor, os backups e a chave mestra. O login no navegador pode usar senha local com TOTP ou um provedor de identidade configurado pelo administrador. A autorização por dispositivo da caixa de e-mail conecta-se ao provedor de e-mail.

O servidor realiza conexões de caixa de e-mail, imagens, tradução e IA para o espaço de trabalho no navegador. Clientes MCP remotos opcionais podem acessar os recursos de e-mail do usuário após o administrador e o usuário habilitarem o acesso. As exceções de rede privada e configurações de proxy da instância regem as conexões de saída. Veja [Auto-hospedagem](/pt-BR/docs/self-hosting/) para detalhes de instalação e backup.
