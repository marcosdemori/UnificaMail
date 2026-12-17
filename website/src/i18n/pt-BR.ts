/**
 * Words on the site's own pages. The guide's words live in docs/guides.
 * Write for everyone: no protocol names or jargon; details go to the guide.
 */
const strings = {
  siteName: 'UnificaMail',
  description: 'Um cliente de e-mail local-first e nativo de IA: rápido, leve e com todas as suas caixas de entrada em um só lugar. Para macOS, Windows e Linux, gratuito e de código aberto.',
  nav: { home: 'Início', download: 'Download', docs: 'Documentação', changelog: 'Changelog', github: 'GitHub', darkMode: 'Modo escuro' },
  home: {
    title: 'UnificaMail: um cliente de e-mail local-first e nativo de IA',
    headline: 'Um cliente de e-mail local‑first e nativo de IA',
    tagline: 'Rápido, leve e com todas as suas caixas de entrada em um só lugar.',
    download: 'Baixar gratuitamente',
    docs: 'Ler o guia',
    platforms: 'Para macOS, Windows e Linux · Gratuito e de código aberto',
    screenshotAlt: 'A janela do UnificaMail: caixas de entrada à esquerda, lista de e-mails no centro e o assistente de IA à direita',
    providersTitle: 'Sua conta de e-mail provavelmente é compatível',
    providers: ['Gmail', 'iCloud Mail', 'Outlook', 'Microsoft 365', 'Exchange', 'QQ Mail', '163 Mail', '126 Mail', 'Yeah Mail', '139 Mail', 'Sina Mail', 'Feishu Mail', 'Lark Mail', 'Alibaba Cloud Mail', 'Alibaba Mail', 'Yahoo Mail', 'Yandex Mail'],
    providersNote: 'Não está na lista? A maioria das outras contas pode ser adicionada informando os dados do servidor.',
    featuresTitle: 'E-mail, um pouco mais simples',
    features: [
      { icon: 'inbox', title: 'Todas as contas, uma só caixa de entrada', body: 'E-mails de trabalho, pessoais e da faculdade lado a lado, para você parar de alternar entre aplicativos.' },
      { icon: 'laptop', title: 'Seus e-mails ficam no seu computador', body: 'Sem conta UnificaMail, e seus e-mails nunca passam pelos nossos servidores. O que já foi baixado continua disponível mesmo offline.' },
      { icon: 'sparkle', title: 'IA que lê e escreve com você', body: 'Resuma um e-mail longo, rascunhe uma resposta ou ajuste o tom. Usa a IA que você escolher e pede permissão antes de enviar o conteúdo pela primeira vez.' },
      { icon: 'bolt', title: 'Rápido desde o primeiro clique', body: 'Os e-mails baixados aparecem no instante em que o UnificaMail abre, sem esperar pela rede, e novas mensagens avisam você na hora.' },
      { icon: 'shield', title: 'Leia com tranquilidade', body: 'Imagens da internet pedem permissão antes de carregar por padrão, e as mensagens abrem em uma visualização isolada que não alcança o aplicativo.' },
      { icon: 'translate', title: 'Traduza no próprio lugar', body: 'Leia e-mails em outros idiomas mantendo a formatação original e volte ao texto original quando quiser.' },
    ],
    showcases: [
      { shot: 'now', title: 'Um olhar e você já sabe como está o seu dia', body: 'O Agora reúne o que importa em uma só página: novos e-mails, não lidos e o código de verificação que acabou de chegar, pronto para copiar.', points: [], alt: 'A página Agora no UnificaMail: um código de verificação, novos e-mails e atividades recentes' },
      { shot: 'reading', title: 'A lista e a mensagem, juntas', body: 'Escolha à esquerda, leia à direita. Prefere foco total? Alterne para um único painel.', points: [], alt: 'Leitura no UnificaMail: lista de mensagens à esquerda e a mensagem à direita' },
      { shot: 'chat', title: 'Basta perguntar aos seus e-mails', body: 'Diga o que você precisa fazer, como em uma conversa.', points: ['“O que precisa de resposta hoje?” busca em todas as suas contas', 'Cria um rascunho de resposta para você revisar e ajustar', 'Pede confirmação antes de enviar por padrão e não pode apagar e-mails'], alt: 'Um chat com IA no UnificaMail: e-mails que precisam de resposta e um rascunho pronto' },
      { shot: 'compose', title: 'Você tem a ideia, a IA encontra as palavras', body: 'Escreva o resumo e peça para expandir, polir, reescrever ou revisar o texto.', points: ['Veja o resultado antes de aceitar', 'Um único desfazer traz suas palavras de volta', 'O e-mail original citado nunca é alterado'], alt: 'O compositor do UnificaMail: a IA transformou uma nota curta em um e-mail completo, aguardando confirmação' },
    ],
    privacy: {
      title: 'Seus e-mails pertencem às suas mãos',
      points: ['E-mails, rascunhos e anexos ficam salvos no seu computador', 'Senhas ficam guardadas no cofre de senhas do próprio sistema', 'Nenhum dado de uso é coletado'],
      link: 'Veja a quais serviços o UnificaMail se conecta',
    },
    faqTitle: 'Perguntas frequentes',
    faq: [
      { q: 'O UnificaMail é gratuito?', a: 'Sim: gratuito, de código aberto e sem anúncios. Para usar a IA, você adiciona seu próprio provedor de IA, que pode cobrar pelo uso; um modelo rodando no seu próprio computador também funciona.' },
      { q: 'Preciso criar uma conta?', a: 'Não. Basta adicionar uma conta de e-mail que você já tem e começar.' },
      { q: 'Meus e-mails são enviados para algum servidor?', a: 'O UnificaMail não tem servidor de e-mail próprio. Apenas quando você concorda e usa IA ou tradução é que o conteúdo envolvido vai para o serviço que você escolheu.' },
      { q: 'Preciso usar IA?', a: 'Não. Sem um provedor de IA configurado, a IA não faz nada e todo o resto funciona normalmente.' },
      { q: 'Como funcionam as atualizações?', a: 'No macOS, Windows e no AppImage para Linux, o UnificaMail atualiza dentro do próprio aplicativo. As versões deb e rpm avisam você, e a nova versão é instalada manualmente.' },
      { q: 'Existe aplicativo para celular?', a: 'Ainda não, mas está nos planos. Por enquanto, o UnificaMail funciona em computadores com macOS, Windows e Linux.' },
    ],
    closingTitle: 'Experimente o UnificaMail hoje',
    closingBody: 'Gratuito e de código aberto, sem anúncios e sem rastreamento de uso.',
  },
  download: {
    title: 'Baixar UnificaMail',
    lead: 'Escolha seu sistema, abra o arquivo baixado e siga as etapas.',
    version: (version: string, date: string) => `Última versão ${version} · lançada em ${date}`,
    releaseNotes: 'Novidades desta versão',
    sourceLabel: 'Fonte de download',
    sourceGithub: 'GitHub',
    sourceCnb: 'CNB',
    recommended: 'Para este computador',
    others: 'Outros sistemas',
    macos: { name: 'macOS', note: 'Autenticado pela Apple, então abre imediatamente.', arm: 'Apple Silicon (série M)', intel: 'Intel', which: 'Não sabe qual escolher? Abra o menu Apple → Sobre Este Mac e veja “Chip” ou “Processador”.', homebrew: 'Ou instale com Homebrew:', copy: 'Copiar', copied: 'Copiado' },
    windows: { name: 'Windows', note: 'Para Windows 64 bits. Se aparecer um aviso azul na primeira vez, clique em “Mais informações” → “Executar assim mesmo”.', x64: 'x64 (Intel / AMD)', arm64: 'ARM64 (Snapdragon e outros)', which: 'Não sabe qual escolher? Abra Configurações → Sistema → Sobre e veja “Tipo de sistema”.' },
    linux: { name: 'Linux', note: 'O AppImage atualiza automaticamente dentro do aplicativo; deb e rpm precisam que cada nova versão seja instalada manualmente.', minimum: 'Compatível com Ubuntu 22.04, Debian 12, Deepin 23, openKylin 2.0 ou mais recentes.', x64: 'x64 (Intel / AMD)', arm64: 'ARM64', appimage: 'AppImage', deb: 'deb (Debian / Ubuntu / Deepin)', rpm: 'rpm (Fedora / openSUSE)' },
    fallback: 'Não foi possível carregar a versão mais recente agora. Baixe diretamente pelo GitHub.',
    allReleases: 'Todas as versões',
    checksums: 'Somas de verificação (SHA-256)',
    updates: 'Depois de instalado, o UnificaMail avisa você quando uma nova versão estiver pronta.',
  },
  changelog: {
    title: 'Changelog',
    lead: 'O que mudou em cada versão do UnificaMail.',
    older: (count: number) => `${count} versões anteriores`,
  },
  footer: { license: 'Código aberto sob licença Apache-2.0', privacy: 'Privacidade' },
}

export type Strings = typeof strings
export default strings
