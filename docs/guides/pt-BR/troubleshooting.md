---
title: Solução de problemas e perguntas frequentes
description: Resolva problemas de conexão, entenda a busca local, faça backup dos seus dados e relate problemas.
---

## Uma caixa de e-mail não conecta ou parou de sincronizar

Se uma conta exibir um ponto de exclamação vermelho, abra **Contas** na barra lateral, selecione a caixa de e-mail e clique em **Verificar conexão** na parte inferior. O UnificaMail mostrará qual etapa falhou. Causas comuns:

1. **Senha de aplicativo ou código expirado**: alterar sua senha do webmail no Gmail ou iCloud revoga senhas de aplicativo antigas. Gere uma nova e atualize no UnificaMail.
2. **Acesso por cliente não ativado**: provedores como Yahoo e Yandex exigem ativar o acesso por cliente nas configurações do webmail; contas corporativas (Microsoft 365, Google Workspace) podem exigir aprovação do administrador.
3. **Problema de rede ou proxy**: se a conta usa um proxy, verifique se ele está acessível. O UnificaMail nunca volta para conexão direta quando um proxy falha.
4. **Certificado do servidor não pode ser verificado**: comum em servidores de e-mail corporativos cujo certificado usa outro endereço ou é autoassinado. Clique em **Ver certificado** no resultado e, depois de conferir, confie nele apenas para esta conta. Veja [Adicionar uma conta](/pt-BR/docs/add-account/).

## Por que não consigo encontrar e-mails muito antigos na busca?

Para manter o UnificaMail rápido e leve no uso de disco, a primeira sincronização de cada pasta baixa os **30 dias** mais recentes de e-mails, e a busca verifica apenas **conteúdo já armazenado neste computador** (corpos antigos não abertos e texto dentro de anexos não são pesquisados). Para arquivos mais antigos, consulte o webmail do seu provedor.

## Um e-mail enviado aparece como “resultado incerto”

Isso significa que a rede caiu em um momento crítico e o UnificaMail não conseguiu confirmar se o servidor aceitou a mensagem. Para evitar o envio duplicado, o UnificaMail não tenta novamente de forma automática. Verifique primeiro com o destinatário ou na pasta Enviados do webmail e, se necessário, tente novamente de forma manual pela **Caixa de Saída**.

## Por que a internet de todo o meu PC Windows fica lenta quando o UnificaMail roda em segundo plano?

O UnificaMail usa quase nenhuma largura de banda em segundo plano e nunca altera suas configurações de rede ou proxy do sistema. Se navegadores, downloads e outros aplicativos no Windows ficarem limitados a uma velocidade muito baixa (por exemplo, cerca de 1 MB/s) sempre que o UnificaMail estiver aberto ou minimizado na bandeja — e voltarem à velocidade normal assim que você encerra o app — um utilitário pré-instalado de “otimização de rede para jogos” provavelmente está confundindo a janela acelerada por hardware do UnificaMail com um jogo em execução e restringindo todo o resto do tráfego do PC (comum com Network Boost no Lenovo Vantage ou Legion Space, ASUS GameFirst, HP OMEN Gaming Hub, MSI LAN Manager e Intel Killer Intelligence Center).

Qualquer uma das opções abaixo resolve o problema:

1. **Desative a priorização de rede para jogos (recomendado)**: abra a central de controle do seu notebook ou placa-mãe e desative o Network Boost / priorização de tráfego de jogos, ou remova o UnificaMail da lista priorizada. Isso também evita limitação de banda e ativações desnecessárias da GPU dedicada enquanto a janela principal está aberta.
2. **Ative a Economia de energia em segundo plano no UnificaMail**: habilite **Economia de energia em segundo plano** em **Configurações → Geral** (veja [Aparência, notificações e atalhos](/pt-BR/docs/settings/)). Fechar a janela principal para segundo plano libera a memória da interface e os recursos gráficos para que essas ferramentas deixem de classificá-lo incorretamente, mantendo funcionando os alertas de novos e-mails e conexões com ferramentas externas de IA.

## Após uma atualização, abrir por um atalho diz que os dados locais são incompatíveis

Se você instalou o UnificaMail anteriormente em uma pasta personalizada, uma atualização entre versões pode ter deixado duas cópias do programa no disco (por exemplo, a cópia antiga na pasta personalizada e a cópia nova na pasta padrão `%LOCALAPPDATA%\UnificaMail`). Abrir um atalho antigo executa o binário antigo sobre dados locais já atualizados pela versão mais nova.

Seus dados locais de e-mail (em `%APPDATA%\UnificaMail`) estão intactos. Qualquer uma das opções abaixo corrige o problema:

1. **Continuar usando sua pasta personalizada (recomendado)**: baixe e execute manualmente o instalador mais recente do UnificaMail, selecione a pasta que deseja manter e remova a cópia redundante da outra pasta.
2. **Usar a cópia mais nova na pasta padrão**: atualize o destino do atalho na área de trabalho ou menu Iniciar para `%LOCALAPPDATA%\UnificaMail\unificamail-desktop.exe` (e remova os arquivos antigos da outra pasta).

## Onde meus dados ficam armazenados? Como fazer backup?

O UnificaMail atualiza seus dados locais automaticamente após uma atualização, e versões mais antigas podem não conseguir abrir dados preparados por uma versão mais nova. Para guardar uma cópia de reversão antes de atualizar:

1. **Encerre o UnificaMail completamente** primeiro (não apenas feche a janela para segundo plano).
2. Copie toda a pasta de dados (não apenas um único arquivo de banco de dados):

| Sistema | Pasta de dados padrão |
| --- | --- |
| macOS | `~/Library/Application Support/UnificaMail` |
| Windows | `%APPDATA%\UnificaMail` |
| Linux | `~/.local/share/UnificaMail` (ou `UnificaMail` dentro de `XDG_DATA_HOME`) |

:::note
Senhas e códigos de autorização ficam no cofre de senhas do sistema operacional, portanto copiar esta pasta não copia credenciais. Isso serve para reverter uma atualização no mesmo computador, e não para migrar para outra máquina.
:::

## Como relatar um problema

Abra **Configurações → Sobre** para links diretos para [GitHub Issues](https://github.com/marcosdemori/UnificaMail/issues). Ao relatar um problema, inclua:

- sua versão do UnificaMail e sistema operacional;
- qual provedor de e-mail ou de IA você está usando;
- o que você fez e o que aconteceu.

Se os logs de diagnóstico forem úteis, procure na subpasta `logs/` do seu diretório de dados (`diagnostics.jsonl`). Os logs registram apenas inicialização, status de sincronização e onde ocorreu um erro no programa — sem senhas, endereços de e-mail ou conteúdo de mensagens — e um trecho curto próximo ao problema é suficiente.

:::caution
Nunca publique senhas, códigos de autorização, conteúdo real de e-mails ou endereços de e-mail pessoais em issues públicas. Para relatar uma vulnerabilidade de segurança, use o canal privado de segurança do repositório.
:::
