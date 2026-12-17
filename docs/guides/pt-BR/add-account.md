---
title: Adicionar uma conta
description: Conecte suas caixas de e-mail pessoais ou corporativas ao UnificaMail e gerencie contas existentes.
---

Você não precisa criar uma conta no UnificaMail. Basta adicionar as contas de e-mail que você já usa.

## Adicione sua primeira caixa de e-mail

1. Na primeira execução, o UnificaMail abre um guia de boas-vindas — clique em **Começar** (você pode adicionar mais contas a qualquer momento em **Contas** na barra lateral ou reabrir o guia em **Configurações → Sobre**).
2. Escolha seu provedor de e-mail.
3. Siga as instruções de login ou informe seu endereço de e-mail e a senha de cliente; se quiser, clique em **Testar login** para verificar a conexão.
4. Dê um nome, ícone e cor à caixa de e-mail e clique em **Concluir**. O UnificaMail começa a sincronizar em segundo plano imediatamente e permite conectar opcionalmente um modelo de IA ou ir direto para seus e-mails.

:::tip[Por que não posso usar minha senha comum do webmail?]
Para proteger sua conta, provedores como Gmail, iCloud, QQ e 163 exigem uma **senha de aplicativo** ou **código de autorização** separado para aplicativos de e-mail no computador. Ele é usado apenas para enviar e receber e-mails, é independente da sua senha principal e pode ser substituído a qualquer momento.
:::

## Guias de configuração por provedor

Abra seu provedor abaixo para ver como obter os dados de acesso:

<details>
<summary><strong>Outlook / Microsoft 365 (login no navegador)</strong></summary>

Ambos fazem login pelo navegador, de modo que o UnificaMail nunca vê sua senha:

- Escolha **Outlook** para endereços pessoais `@outlook.com`, `@hotmail.com` ou `@live.com`.
- Escolha **Microsoft 365** para contas corporativas ou acadêmicas.

Clique em **Entrar no navegador**, conclua o login na página da Microsoft, volte ao UnificaMail, dê um nome à caixa de e-mail e clique em **Concluir**. Não é necessário ativar opções extras de cliente nas configurações web do Outlook, e contas pessoais vs. corporativas/acadêmicas são reconhecidas automaticamente; novas contas seguem a configuração de rede padrão do UnificaMail (incluindo o proxy do sistema). Se o UnificaMail não conseguir abrir a caixa de e-mail:

- Para contas pessoais do Outlook, verifique se a conta Microsoft possui uma caixa de e-mail ativa do Outlook e confira `account.live.com/activity` caso um login recente precise de confirmação.
- Se você usa proxy ou VPN, verifique se sua rede consegue acessar os serviços de login e e-mail da Microsoft.
- Para contas corporativas ou acadêmicas, peça ao administrador da sua organização para aprovar o acesso de e-mail do UnificaMail.

</details>

<details>
<summary><strong>Gmail</strong></summary>

Tanto endereços pessoais `@gmail.com` / `@googlemail.com` quanto contas corporativas ou acadêmicas com domínio personalizado hospedadas no Google Workspace (quando o administrador permite clientes de e-mail de terceiros e senhas de aplicativo) podem usar a opção **Gmail**:

1. Ative a [Verificação em duas etapas](https://support.google.com/accounts/answer/185839) na sua Conta do Google.
2. Crie uma senha de 16 caracteres na página [Senhas de app](https://support.google.com/accounts/answer/185833) do Google.
3. Escolha **Gmail** no UnificaMail, informe seu endereço de e-mail completo e cole essa senha (sem espaços). Se a conexão de saída não conseguir conectar na porta padrão `465`, abra **Configurações avançadas** e altere a porta de saída para `587` com a opção de segurança correspondente.

Alterar a senha da sua Conta do Google desativa as senhas de aplicativo existentes; gere uma nova e atualize-a no UnificaMail. Observação: contas que usam apenas chaves de segurança, Proteção Avançada ou políticas corporativas/acadêmicas que desativam senhas de aplicativo não podem criar senhas de aplicativo e ainda não podem ser adicionadas.

</details>

<details>
<summary><strong>iCloud Mail</strong></summary>

1. Certifique-se de ter um endereço `@icloud.com`, `@me.com` ou `@mac.com` e a autenticação de dois fatores ativada na sua Conta Apple.
2. Acesse `account.apple.com` e crie uma senha específica para aplicativo em **Início de Sessão e Segurança → Senhas de Apps**.
3. Escolha **iCloud** no UnificaMail e informe seu endereço do iCloud Mail e essa senha.

Alterar ou redefinir a senha da sua Conta Apple revoga as senhas específicas de aplicativo; crie uma nova e atualize no UnificaMail.

</details>

<details>
<summary><strong>QQ Mail, 163 / 126 / Yeah / 139 Mail</strong></summary>

1. Entre no webmail do seu provedor pelo navegador e abra as configurações.
2. Ative o acesso por cliente de e-mail e gere um **código de autorização**.
3. Escolha o provedor no UnificaMail, informe seu endereço de e-mail completo e cole o código de autorização no campo de senha.

</details>

<details>
<summary><strong>Sina Mail</strong></summary>

Escolha **Sina Free Mail** para endereços gratuitos `@sina.com` ou `@sina.cn`. No webmail do Sina, [ative o acesso por cliente e gere um código de autorização](https://help.sina.com.cn/comquestiondetail/view/1566/) (ambas as etapas são necessárias) e depois informe seu endereço e código no UnificaMail. Para contas Sina VIP, use **Configuração manual**.

</details>

<details>
<summary><strong>Feishu Mail / Lark Mail</strong></summary>

Se o Feishu ou o Lark hospeda o e-mail da sua empresa, escolha **Feishu Mail (China)** ou **Lark Mail (Internacional)** mesmo que seu endereço use o domínio da empresa:

1. Peça ao administrador para permitir clientes de e-mail de terceiros.
2. No aplicativo desktop do Feishu ou Lark, abra **Configurações → Mail → Login em cliente de e-mail de terceiros** e gere uma senha específica para o dispositivo.
3. Informe seu endereço de e-mail completo de membro e essa senha no UnificaMail.

</details>

<details>
<summary><strong>Alibaba Cloud Mail / Alibaba Mail (Enterprise)</strong></summary>

Escolha **Alibaba Cloud Mail** para endereços `@aliyun.com`, ou **Alibaba Mail (Enterprise)** para domínios corporativos personalizados hospedados no Alibaba Mail:

1. Entre no webmail (`mail.aliyun.com` ou `qiye.aliyun.com`) e verifique se o acesso por cliente está ativado (para contas corporativas, o administrador precisa permitir clientes de terceiros).
2. Se a **senha de segurança para clientes de terceiros** estiver ativada ou for obrigatória, abra **Configurações → Conta e Segurança → Segurança da Conta** no webmail e gere uma senha de segurança de 16 caracteres.
3. Informe seu endereço completo e a senha no UnificaMail (use a senha de segurança de 16 caracteres quando ativada). Se sua conta corporativa usa servidores de Hong Kong, Singapura ou os servidores legados `mxhichina.com`, atualize os hosts em **Configurações avançadas**.

</details>

<details>
<summary><strong>Yahoo Mail (Internacional)</strong></summary>

Compatível com `@yahoo.com`, `@ymail.com`, `@rocketmail.com`, `@myyahoo.com` e domínios regionais internacionais do Yahoo (exclui Yahoo! JAPAN, que usa servidores separados):

1. Abra [Segurança da Conta Yahoo](https://login.yahoo.com/account/security) em uma janela normal do navegador (evite navegação anônima) e ative a verificação em duas etapas.
2. Em **Senhas de aplicativo**, gere uma senha de aplicativo de 16 caracteres.
3. Informe seu endereço de e-mail completo e essa senha de 16 caracteres no UnificaMail, em vez da senha principal. Para Yahoo! JAPAN (`@yahoo.co.jp` / `@ymail.ne.jp`), escolha **Configuração manual**.

</details>

<details>
<summary><strong>Yandex Mail / Yandex 360</strong></summary>

Compatível com endereços pessoais `@yandex.com`, `@yandex.ru`, `@ya.ru` e domínios corporativos personalizados hospedados no Yandex 360:

1. Entre no webmail do Yandex Mail (`mail.yandex.com`), abra **Configurações → Clientes de e-mail**, ative o acesso por cliente externo e senhas de aplicativo e salve.
2. Ative a autenticação em dois fatores no Yandex ID, abra **Segurança → Senhas de aplicativo** e crie uma senha de 16 caracteres para **Mail** (alterar a senha principal revoga senhas de aplicativo existentes).
3. Informe seu endereço completo e essa senha de aplicativo no UnificaMail. Se precisar usar `imap.ya.ru` ou outro servidor do Yandex, atualize em **Configurações avançadas**.

</details>

<details>
<summary><strong>Exchange (auto-hospedado)</strong></summary>

Para uma caixa de e-mail Exchange hospedada pela empresa, escolha **Exchange (auto-hospedado)**. Informe seu endereço de e-mail e clique em **Localizar servidor**, ou digite o endereço do servidor fornecido pelo administrador, e depois informe seu nome de login (como `DOMINIO\usuario`) e senha. Se precisar de proxy, configure-o antes de clicar em **Localizar servidor**.

Se o certificado do servidor não puder ser verificado (comum em certificados autoassinados), o teste de login também oferece **Ver certificado**, permitindo confiar nele apenas para esta conta. Se o servidor possuir apenas um endereço `http://`, você pode informá-lo; será exibida uma confirmação para usar conexão sem criptografia antes de testar ou salvar.

</details>

<details>
<summary><strong>Caixas legadas somente recebimento (POP3)</strong></summary>

Se o seu provedor oferece apenas POP3, escolha **POP3** e informe o servidor de entrada, porta, criptografia, nome de usuário e senha. Por padrão, uma caixa POP3 apenas recebe mensagens: não pode enviar, responder ou encaminhar, e não aparece na lista de remetentes. Para enviar a partir dela, ative **Enviar com SMTP** no formulário e preencha o servidor de saída e a senha.

Enquanto essa opção estiver desativada, o formulário continua lembrando que a caixa apenas recebe. Você pode habilitá-la para envio mais tarde editando a conexão.

O POP3 funciona de forma diferente do IMAP, portanto vale saber disso antes de depender dele:

- **Baixar é salvar.** Cada mensagem é baixada por completo para este computador, então abri-la não exige rede. O UnificaMail não mantém um trecho separado, de modo que favoritos, busca e exportação usam a mensagem completa já armazenada neste dispositivo.
- **Novos e-mails são verificados em intervalo fixo.** O POP3 não tem push: o UnificaMail faz login e verifica novos e-mails a cada 60 segundos enquanto está em primeiro plano e a cada 10 minutos em segundo plano, além de verificar imediatamente quando você retorna ao aplicativo. O primeiro download de uma caixa antiga ocorre mensagem por mensagem e pode levar algum tempo.
- **As pastas são fixas.** A conta tem Caixa de Entrada, Enviados e Lixeira, e não consegue exibir outras pastas do servidor como o IMAP faz. O status de leitura e estrela muda apenas neste computador e não é enviado de volta ao servidor.
- **A organização é local.** **Mover para…** move mensagens apenas para pastas neste dispositivo e ocorre imediatamente, sem desfazer. Mover entre contas continua não sendo suportado.
- **Alterar o servidor de recebimento exclui e-mails que existem apenas aqui.** Se houver mensagens nesta conta que existam apenas neste computador (por exemplo, se as cópias no servidor foram excluídas), o UnificaMail pergunta antes de trocar para outro servidor de recebimento, e essas mensagens não poderão ser recuperadas após a confirmação.

**Cópia no servidor** (nas configurações de uma conta existente): define o que acontece com a cópia no servidor após o download — **Manter no servidor** (padrão), **Excluir após o download** ou **Excluir após um número de dias**. Os dias são contados a partir do momento em que a mensagem foi baixada por completo aqui pela primeira vez, e alterar o número entra em vigor imediatamente. Uma cópia excluída do servidor não pode ser recuperada; e-mails já baixados aqui não são afetados. Se o servidor não oferecer suporte a `UIDL`, as configurações avisam que excluir no servidor pode baixar mensagens novamente ou excluir a mensagem errada.

- **Excluir a cópia no servidor quando eu excluir aqui**: indisponível enquanto a política mantiver todas as cópias, pois nesse caso uma exclusão local não teria cópia no servidor para remover. Quando ativada, excluir uma mensagem aqui (ou esvaziar a Lixeira) também exclui a mesma mensagem no servidor; servidores sem `UIDL` não executam isso para evitar excluir a mensagem errada.
- **Marcar histórico como lido na primeira sincronização**: desativada por padrão. Quando ativada, ao final da primeira sincronização completa desta conta, os e-mails que já estavam no servidor são marcados como lidos uma única vez. Mensagens que chegarem depois mantêm o status fornecido pelo servidor. Depois que a primeira sincronização termina, esta opção não altera mais nada. Uma caixa antiga pode trazer muitos e-mails não lidos no primeiro download; esta opção serve exatamente para isso. Deixe-a desativada se não precisar.

Tanto as opções de cópia no servidor quanto a opção única de primeira sincronização ficam em **Cópia no servidor** e **Primeira sincronização** nas configurações da conta; clique em salvar ao terminar.

</details>

<details>
<summary><strong>Outras caixas de e-mail (Configuração manual)</strong></summary>

Se o seu provedor não estiver na lista, escolha **Configuração manual** e informe os endereços dos servidores de entrada (IMAP) e saída (SMTP), portas e configurações de criptografia fornecidos pelo seu serviço de e-mail.

- **Certificado não pode ser verificado**: se o teste de login ou a verificação da conexão informar que o certificado do servidor não pode ser verificado, clique em **Ver certificado** para conferir para quem ele foi emitido, sua validade e sua impressão digital (fingerprint). Se tiver certeza de que é o seu servidor de e-mail (você pode confirmar a impressão digital com o administrador), clique em **Confiar neste certificado**. O UnificaMail passa a aceitar apenas este certificado para esta conta e pergunta novamente caso ele mude. Se o certificado estiver revogado, mal assinado ou não for destinado a servidores, a caixa de diálogo avisa que há um problema grave; há maior chance de alguém estar se passando pelo servidor, e será necessário marcar uma confirmação antes de confiar.
- **Servidor sem criptografia**: você pode definir a segurança da conexão como **Nenhuma** após confirmar em uma caixa de diálogo. Sua senha e seus e-mails trafegarão em texto simples, podendo ser vistos por outras pessoas na mesma rede. Use apenas se o servidor realmente não oferecer suporte a criptografia.

Versões mais antigas do UnificaMail não conseguem ler uma conta que use conexão sem criptografia ou um certificado confiável manualmente.

</details>

## Gerenciando contas existentes

Abra **Contas** na barra lateral para ajustar qualquer caixa de e-mail:

- **Nome e aparência**: altere o nome de exibição, o nome do remetente, o ícone e a cor de identificação (útil para diferenciar contas na caixa de entrada unificada). As alterações são salvas automaticamente.
- **Endereços de envio**: adicione aliases a uma caixa de e-mail para enviar a partir deles; as respostas também usam o endereço para o qual a mensagem foi enviada. Você pode definir um alias como padrão para novos e-mails ou mantê-lo fora da lista de remetentes. Configure o alias primeiro no seu provedor de e-mail; veja [Escrevendo e enviando](writing.md).
- **Responder para (Reply-to) e Cco automático.** Edite o endereço principal ou um alias para definir para onde vão as respostas e até cinco endereços que sempre recebem cópia oculta. Cada endereço de envio mantém suas próprias configurações. Para enviar de diferentes endereços em um domínio habilitado pelo seu provedor, adicione `*@example.com` como alias e digite o endereço específico ao redigir. O padrão para novas mensagens deve ser um endereço específico.
- **Servidor de saída.** Para um alias em uma conta IMAP/SMTP, edite o endereço e escolha **Configurar separadamente**. Informe servidor, porta, criptografia, nome de usuário e senha fornecidos pelo provedor e salve. Use **Verificar login** na linha do alias para testar a conexão salva. Se o login falhar, o UnificaMail informa a falha sem trocar de servidor. Para voltar a usar o servidor da conta, edite o alias, escolha **Remover servidor separado**, confirme e salve.
- **Cópia de enviados.** Edite o endereço principal ou um alias e escolha uma pasta em **Cópia de enviados**. Você pode escolher qualquer pasta de e-mail desta conta, incluindo Arquivo. Escolha **Padrão** para restaurar o comportamento normal desse endereço.
- **Endereços encontrados em Enviados.** A seção de endereços de envio sugere endereços encontrados na pasta Enviados sincronizada da conta. **Adicionar** abre um formulário com o endereço preenchido. Revise e salve para ativar o alias, ou escolha **Dispensar** para ocultar a sugestão nessa conta.
- **Verificar ou atualizar login**: use **Verificar conexão** e **Editar conexão** (ou **Entrar novamente** para contas com login no navegador) na parte inferior da página. Atualizar uma senha expirada mantém todos os seus e-mails e configurações intactos.
- **Proxy por conta**: cada caixa de e-mail pode ter seu próprio proxy. Se o proxy estiver inacessível, o UnificaMail interrompe a conexão em vez de conectar diretamente de forma silenciosa.
- **Indicadores de status**: um ponto de exclamação âmbar indica um problema temporário de rede que o UnificaMail tentará novamente sozinho; um ícone vermelho indica que a sincronização parou — abra a conta para ver o motivo e como corrigir.
- **Remover conta**: clique em **Remover conta** em vermelho no canto inferior esquerdo para remover a conta e o cache local deste computador. Os e-mails no servidor do provedor não são excluídos.
- **Cópia no servidor (POP3)**: mantenha os e-mails no servidor após o download, exclua após o download ou exclua após um número de dias. Uma cópia excluída do servidor não pode ser recuperada; os e-mails já baixados aqui não são afetados.
- **Excluir a cópia no servidor quando eu excluir aqui (POP3)**: indisponível enquanto a política mantiver todas as cópias, pois uma exclusão local não teria cópia no servidor para remover.
- **Marcar histórico como lido na primeira sincronização (POP3)**: desativada por padrão. Quando ativada, ao final da primeira sincronização completa desta conta, os e-mails que já estavam no servidor são marcados como lidos uma única vez. Mensagens que chegarem depois mantêm o status fornecido pelo servidor. Depois que a primeira sincronização termina, esta opção não altera mais nada.
