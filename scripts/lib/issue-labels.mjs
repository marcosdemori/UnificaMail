// Deterministic, additive issue triage labeling for UnificaMail.
// Three orthogonal dimensions:
//   - Type:     bug, enhancement, performance, security, documentation, question, accessibility
//   - Platform: platform:macos, platform:windows, platform:linux,
//               platform:android, platform:ios, platform:server
//   - Area:     area:accounts, area:sync, area:compose, area:reading,
//               area:ai, area:mcp, area:ui

export const LABEL_CATALOG = {
  // Types (standard repo labels + performance/security)
  bug: { color: "d73a4a", description: "Something isn't working" },
  enhancement: { color: "a2eeef", description: "New feature or request" },
  performance: { color: "fbca04", description: "Performance, memory, startup, or battery usage" },
  security: { color: "b60205", description: "Security hardening, encryption, privacy, or auth" },
  documentation: { color: "0075ca", description: "Improvements or additions to documentation" },
  question: { color: "d876e3", description: "Usage question or clarification" },
  accessibility: { color: "f143ab", description: "Barrier affecting people with disabilities" },

  // Platforms / hosts
  "platform:macos": { color: "c5def5", description: "macOS desktop app" },
  "platform:windows": { color: "c5def5", description: "Windows desktop app" },
  "platform:linux": { color: "c5def5", description: "Linux desktop app" },
  "platform:android": { color: "bfdadc", description: "Android mobile app" },
  "platform:ios": { color: "bfdadc", description: "iOS / iPadOS mobile app" },
  "platform:server": { color: "d4c5f9", description: "Self-hosted server, Docker, and Web UI" },

  // Cross-platform functional areas
  "area:accounts": { color: "e99695", description: "Account setup, auth, proxies, certificates, provider compatibility" },
  "area:sync": { color: "f9d0c4", description: "Mail sync, IMAP/IDLE/Exchange/POP3, folders, offline cache" },
  "area:compose": { color: "fef2c0", description: "Composing, sending/SMTP, drafts, templates, signatures, aliases, attachments" },
  "area:reading": { color: "c2e0c6", description: "Reading pane, HTML/images, conversations, search, translation, OTP, calendar" },
  "area:ai": { color: "bfd4f2", description: "Built-in AI assistant, summaries, writing help, model providers" },
  "area:mcp": { color: "d4c5f9", description: "Local/remote MCP server, bridge, and external agents" },
  "area:ui": { color: "ededed", description: "UI layout, theme, fonts, shortcuts, notifications, tray, gestures, Now page" },
};

const PRIMARY_TYPES = new Set(["bug", "enhancement", "question"]);

// Known template prompt lines in .github/ISSUE_TEMPLATE/*.md.
// For `- Prompt / Prompt em português: user value`, we strip the prompt prefix and keep only `user value`.
const TEMPLATE_FIELD_PREFIXES = [
  /^\s*-\s*UnificaMail version\b.*?[:]\s*/i,
  /^\s*-\s*How it was installed\b.*?[:]\s*/i,
  /^\s*-\s*OS and version\b.*?[:]\s*/i,
  /^\s*-\s*Provider type\b.*?[:]\s*/i,
  /^\s*-\s*Proxy in use\b.*?[:]\s*/i,
  /^\s*-\s*Involves MCP\b.*?[:]\s*/i,
];

const TEMPLATE_NOISE_LINES = [
  /^\s*\*\*Language:\*\*.*$/i,
  /^\s*>\s*\*\*Do not paste\*\*.*$/i,
  /^\s*>\s*Do not report security vulnerabilities here.*$/i,
  /^\s*>\s*Check (?:the \[roadmap\]|existing issues first).*$/i,
  /^\s*##\s+(What happened|Steps to reproduce|Expected behaviour|Environment|Additional context|Problem|Proposed solution|Alternatives considered)\b.*$/i,
];

const NON_ANSWER = /^(?:none|n\/a|na|no|nenhum|nenhuma|não|nao|não se aplica|nao se aplica|não uso|nao uso|\-)$/i;

/**
 * Strips issue template boilerplate so sample words like `dmg / exe / AppImage`
 * or `Involves MCP?` do not cause false-positive labels.
 */
export function cleanIssueBody(body) {
  if (!body) return "";
  const withoutComments = String(body).replace(/<!--[\s\S]*?-->/g, "");
  const kept = [];

  for (const rawLine of withoutComments.split(/\r?\n/)) {
    if (TEMPLATE_NOISE_LINES.some((re) => re.test(rawLine))) continue;

    let line = rawLine;
    let strippedField = false;
    for (const prefix of TEMPLATE_FIELD_PREFIXES) {
      if (prefix.test(line)) {
        line = line.replace(prefix, "").trim();
        strippedField = true;
        break;
      }
    }
    if (strippedField && (!line || NON_ANSWER.test(line))) continue;
    kept.push(line);
  }

  return kept.join("\n").trim();
}

const PRIMARY_TYPE_RULES = [
  {
    label: "bug",
    patterns: [
      /^\s*\[?bug\]?[\s:-]/i,
      /\b(bug|crash|crashes|crashing|freeze|freezes|hangs|broken|fails?\s+to|cannot|can't|unable\s+to|error|exception|panic)\b/i,
      /(trav(?:a|ou|ando)|fecha\s+sozinho|tela\s+(?:branca|preta)|não\s+responde|nao\s+responde|não\s+abre|nao\s+abre|não\s+consigo|nao\s+consigo|falha|erro|exceção|excecao|defeito|piscando|caracteres\s+quebrados|sumiu|perd(?:eu|a)\s+de)/i,
    ],
  },
  {
    label: "enhancement",
    patterns: [
      /^\s*\[?(feat|feature|enhancement|proposal)\]?[\s:-]/i,
      /\b(feature\s+request|support\s+for|add\s+support|would\s+be\s+nice|please\s+add|propose|enhancement)\b/i,
      /(sugest[ãa]o\s+de\s+recurso|solicita[çc][ãa]o\s+de\s+recurso|gostaria\s+de|seria\s+(?:bom|legal|[úu]til)|suporte\s+(?:a|para)|adicionar\s+(?:suporte|recurso)|novo\s+recurso|planejar)/i,
    ],
  },
  {
    label: "question",
    patterns: [
      /^\s*\[?question\]?[\s:-]/i,
      /\b(how\s+do\s+i|how\s+to|is\s+there\s+a\s+way|question)\b/i,
      /(d[úu]vida|como\s+(?:configuro|uso|fa[çc]o)|existe\s+(?:alguma\s+)?forma|pergunta)/i,
    ],
  },
];

const CROSS_CUTTING_TYPE_RULES = [
  {
    label: "performance",
    patterns: [
      /\b(performance|slow|lag|laggy|stutter|high\s+cpu|memory\s+leak|high\s+memory|ram\s+usage|battery\s+drain|startup\s+time)\b/i,
      /(desempenho|lent(?:o|id[ãa]o)|travando|engasg|uso\s+de\s+mem[óo]ria|vazamento\s+de\s+mem[óo]ria|bateria|superaquec|inicializa[çc][ãa]o\s+lenta|sincroniza[çc][ãa]o\s+lenta)/i,
    ],
  },
  {
    label: "security",
    patterns: [
      /\b(security|encryption|encrypted|e2ee|end-to-end|certificate|tls|ssl|totp|2fa|csrf|sandbox|csp|keychain|keyring|privacy|xss)\b/i,
      /(criptografia|privacidade|seguran[çc]a|certificado|chave\s+(?:privada|secreta)|chaveiro|dois\s+fatores|autentica[çc][ãa]o\s+em\s+duas)/i,
    ],
  },
  {
    label: "documentation",
    patterns: [
      /\b(docs?|documentation|readme|guide|typo|translation\s+of\s+docs)\b/i,
      /(documenta[çc][ãa]o|guia\s+do\s+usu[áa]rio|manual|README)/i,
    ],
  },
  {
    label: "accessibility",
    patterns: [
      /\b(accessibility|a11y|screen\s+reader|voiceover|nvda|aria|contrast|keyboard\s+navigation)\b/i,
      /(acessibilidade|leitor\s+de\s+tela|alto\s+contraste|navega[çc][ãa]o\s+(?:por|pelo)\s+teclado)/i,
    ],
  },
];

const PLATFORM_RULES = [
  {
    label: "platform:macos",
    patterns: [
      /\b(macos|mac\s*os|osx|darwin|apple\s+silicon|dmg|finder|homebrew)\b/i,
      /(computador\s+mac|chaveiro\s+do\s+mac)/i,
    ],
  },
  {
    label: "platform:windows",
    patterns: [
      /\b(windows|win10|win11|win\s*10|win\s*11|nsis|msi|smartscreen|webview2|taskbar|exe)\b/i,
      /(barra\s+de\s+tarefas|atalho\s+da\s+[áa]rea\s+de\s+trabalho)/i,
    ],
  },
  {
    label: "platform:linux",
    patterns: [
      /\b(linux|ubuntu|debian|fedora|arch\s+linux|appimage|wayland|x11|flatpak|gtk|deb|rpm)\b/i,
    ],
  },
  {
    label: "platform:android",
    patterns: [/\b(android|apk|google\s+play)\b/i, /(celular\s+android|aplicativo\s+android)/i],
  },
  {
    label: "platform:ios",
    patterns: [/\b(ios|ipados|iphone|ipad|testflight|app\s+store)\b/i],
  },
  {
    label: "platform:server",
    patterns: [
      /\b(docker|docker-compose|self-?host(?:ed|ing)?|web\s+host|web\s+ui|web\s+version|axum|container|nas|synology|unraid|1panel)\b/i,
      /(auto-?hospedad[oa]|autohospedagem|servidor|vers[ãa]o\s+web|implantar\s+no\s+servidor|cont[êe]iner)/i,
    ],
  },
];

const AREA_RULES = [
  {
    label: "area:accounts",
    patterns: [
      /\b(oauth|xoauth2|app\s+password|proxy|socks5|http\s+connect|certificate|tls|ssl|gmail|outlook|microsoft\s*365|icloud|yahoo|fastmail|webdav)\b/i,
      /(adicionar\s+(?:conta|e-?mail)|falha\s+(?:no\s+)?login|c[óo]digo\s+de\s+autoriza[çc][ãa]o|senha\s+de\s+aplicativo|conta\s+corporativa|certificado|exportar\s+conta|importar\s+conta)/i,
    ],
  },
  {
    label: "area:sync",
    patterns: [
      /\b(imap|idle|pop3|jmap|ews|exchange|sync|syncing|unread\s+count|folder|mailbox|uidvalidity|eml|mbox|offline)\b/i,
      /(sincroniza[çc][ãa]o|sincronizar|receber\s+e-?mails?|caixa\s+de\s+entrada|n[ãa]o\s+lidas?|pasta|mover\s+e-?mail|arquivar|excluir\s+e-?mail|download\s+offline|importar\s+e-?mails?|exportar\s+e-?mails?)/i,
    ],
  },
  {
    label: "area:compose",
    patterns: [
      /\b(smtp|composer|draft|outbox|template|signature|alias|aliases|bcc|cc|reply|forward|attachment|inline\s+image|send\s+mail)\b/i,
      /(?<!docker-)\bcompose\b/i,
      /(escrever\s+e-?mail|enviar|rascunho|caixa\s+de\s+sa[íi]da|modelo|assinatura|apelido|c[óo]pia\s+oculta|c[óo]pia|responder|encaminhar|anexo|imagem\s+embutida|envio\s+agendado)/i,
    ],
  },
  {
    label: "area:reading",
    patterns: [
      /\b(reader|reading\s+pane|html\s+body|remote\s+image|conversation|thread|search|fts5|translat(?:e|ion)|verification\s+code|otp|calendar|ics|to-?do|action\s+item)\b/i,
      /(painel\s+de\s+leitura|corpo\s+do\s+e-?mail|imagem\s+remota|conversa|busca|pesquisa|tradu[çc][ãa]o|c[óo]digo\s+de\s+verifica[çc][ãa]o|calend[áa]rio|agenda|tarefas?|renderiza[çc][ãa]o\s+de\s+fonte)/i,
    ],
  },
  {
    label: "area:ai",
    patterns: [
      /\b(ai\s+assistant|assistant|llm|openai|anthropic|claude\s+api|deepseek|ollama|models\.dev|context\s+window|summar(?:y|ize))\b/i,
      /(assistente\s+(?:de\s+)?ia|resumo\s+(?:de\s+)?ia|escrita\s+(?:com\s+)?ia|modelo\s+de\s+linguagem|configura[çc][ãa]o\s+do\s+modelo|tamanho\s+do\s+contexto|agente)/i,
    ],
  },
  {
    label: "area:mcp",
    patterns: [/\b(mcp|unificamail-mcp|stdio\s+bridge|sidecar|codex|cursor|claude\s+desktop)\b/i],
  },
  {
    label: "area:ui",
    patterns: [
      /\b(ui|ux|theme|dark\s+mode|light\s+mode|font|dpi|ppi|shortcut|hotkey|sidebar|tooltip|notification|badge|tray|trackpad|swipe|gesture|density|settings|now\s+page|scroll(?:ing)?)\b/i,
      /(interface|modo\s+escuro|modo\s+claro|tema|fonte|atalho|barra\s+lateral|notifica[çc][ãa]o|[íi]cone\s+de\s+badge|bandeja|touchpad|gesto|lista|rolagem|configura[çc][õo]es|agora|tela\s+hidpi|janela)/i,
    ],
  },
];

function matchesAny(text, patterns) {
  return patterns.some((re) => re.test(text));
}

/**
 * Computes labels to ADD to an issue. Never removes existing labels.
 * Primary type labels (bug/enhancement/question) are only inferred when the
 * issue does not already carry one (for example, from an issue template).
 */
export function inferIssueLabels({ title = "", body = "", existingLabels = [] }) {
  const existing = new Set(existingLabels.map((l) => String(l).toLowerCase()));
  const cleaned = cleanIssueBody(body);
  const text = `${title}\n\n${cleaned}`.trim();
  if (!text) return [];

  const toAdd = [];
  const add = (label) => {
    if (!existing.has(label.toLowerCase()) && !toAdd.includes(label)) {
      toAdd.push(label);
    }
  };

  const hasPrimaryType = [...PRIMARY_TYPES].some((type) => existing.has(type));
  if (!hasPrimaryType) {
    for (const rule of PRIMARY_TYPE_RULES) {
      if (matchesAny(text, rule.patterns)) {
        add(rule.label);
        break;
      }
    }
  }

  for (const rule of CROSS_CUTTING_TYPE_RULES) {
    if (matchesAny(text, rule.patterns)) add(rule.label);
  }
  for (const rule of PLATFORM_RULES) {
    if (matchesAny(text, rule.patterns)) add(rule.label);
  }
  for (const rule of AREA_RULES) {
    if (matchesAny(text, rule.patterns)) add(rule.label);
  }

  return toAdd;
}
