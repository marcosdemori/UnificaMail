---
title: Traduzir e-mails
description: Traduza mensagens em outros idiomas no próprio leitor, preserve o layout original e volte ao original a qualquer momento.
---

Quando abrir um e-mail em outro idioma, clique no botão **Traduzir** na barra de ferramentas do leitor para traduzir o assunto e o corpo — parágrafos, listas, tabelas, links e imagens permanecem exatamente onde estavam.

## Traduzir e voltar ao original

1. Abra um e-mail baixado e clique em **Traduzir** na barra de ferramentas do leitor.
2. O original continua legível enquanto a tradução está em andamento, e você pode cancelar a qualquer momento.
3. Clique em **Traduzir** novamente para voltar ao original imediatamente; ambas as versões lembram onde você rolou a página.
4. Clique na pequena seta ao lado do botão para escolher outro idioma de destino, traduzir novamente ou abrir as configurações de tradução.
5. Com a tradução visível, escolha **Comparar com o original** para ler o original e a tradução lado a lado por parágrafo por padrão. Pelo menu da seta ao lado do botão Traduzir ou em **Configurações → Tradução**, você pode alternar entre os layouts bilíngues em linha e empilhado e escolher um estilo de tradução para comparação (aplicado apenas ao comparar) sem precisar traduzir novamente.

## Sugestões de idioma e tradução automática

Quando um e-mail parece estar em outro idioma, o UnificaMail detecta isso localmente no seu computador e exibe uma barra acima da mensagem (por exemplo, “Esta mensagem está em francês”) com um botão para traduzir em um clique.

- Pelo menu da barra, escolha **Sempre traduzir** para aquele idioma (e-mails futuros nesse idioma serão traduzidos assim que você abri-los) ou **Não sugerir tradução** para ele.
- Gerencie essas listas de idiomas ou desative o aviso a qualquer momento em **Configurações → Tradução**.
- A detecção de idioma ocorre localmente no seu computador — nada é enviado até você traduzir (ou ativar a tradução automática).

## Escolher um serviço de tradução

Escolha seu serviço preferido e o idioma de destino padrão em **Configurações → Tradução**:

- **Funciona pronto para uso (padrão)**: **Microsoft Translate** e **Google Translate** não exigem cadastro nem chave. Eles usam o mesmo canal da tradução integrada aos navegadores, que não tem garantia oficial de disponibilidade e pode ocasionalmente ficar lento ou parar de funcionar.
- **Usar sua própria chave**: para um serviço mais estável e termos claros de privacidade, escolha **DeepL**, **Microsoft Translator** ou **Google Cloud Translation** e cole sua própria chave. Depois de salva, a chave nunca é exibida novamente; use **Testar** para verificar se funciona.
- **Usar um modelo de IA**: se você conectou um provedor de IA, pode escolher **Modelo de IA** para traduções mais atentas ao tom e ao contexto, e definir o modelo de tradução e o nível de raciocínio logo abaixo.

## Privacidade e observações

- Antes do primeiro uso de qualquer serviço de tradução, o UnificaMail solicita sua permissão.
- Apenas o assunto e o texto da mensagem são enviados — **nunca anexos, imagens, endereços de links ou senhas de e-mail**. Respostas citadas recolhidas no final de uma mensagem são ignoradas por padrão.
- As traduções ficam em cache no seu computador para que reabrir uma mensagem não precise enviá-la novamente. Veja ou limpe traduções salvas em **Configurações → Tradução → Traduções salvas**.
- E-mails muito longos traduzem até os primeiros 50.000 caracteres e mantêm o restante no idioma original.

<details>
<summary><strong>Usar um proxy apenas para tradução</strong></summary>

A tradução conecta-se diretamente por padrão e não usa os proxies das suas contas de e-mail. Para rotear a tradução por um proxy, abra **Avançado** na parte inferior de **Configurações → Tradução** e informe os dados do proxy. Se o proxy falhar, a tradução para com erro e nunca conecta diretamente de forma silenciosa.

</details>
