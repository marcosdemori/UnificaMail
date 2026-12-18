import type { TlsMode } from "@unificamail/generated/accounts";

import icloudMailLogo from "@unificamail/provider-assets/icloud-mail.png";
import yahooMailLogo from "@unificamail/provider-assets/yahoo-mail.png";
import yandexMailLogo from "@unificamail/provider-assets/yandex-mail.png";

export interface MobileProviderServers {
  imap: { host: string; port: number; tls: TlsMode };
  smtp: { host: string; port: number; tls: TlsMode };
}

export interface MobileMailProvider {
  id: string | null;
  namePt: string;
  nameEn: string;
  domainHint: string;
  credentialKind: "appPassword" | "password";
  logo?: number;
  logoShape?: "launcher";
  servers?: MobileProviderServers;
  helpPt: string;
  helpEn: string;
}

export const MOBILE_PROVIDERS: readonly MobileMailProvider[] = [
  {
    id: "icloud",
    namePt: "iCloud Mail",
    nameEn: "iCloud Mail",
    domainHint: "icloud.com",
    credentialKind: "appPassword",
    logo: icloudMailLogo,
    servers: {
      imap: { host: "imap.mail.me.com", port: 993, tls: "implicit" },
      smtp: { host: "smtp.mail.me.com", port: 587, tls: "startTls" },
    },
    helpPt:
      "Use seu endereço principal @icloud.com/@me.com/@mac.com e uma senha específica de app gerada em account.apple.com. Se a autenticação falhar, abra as Configurações avançadas e ajuste o usuário de login IMAP/SMTP.",
    helpEn:
      "Use your primary @icloud.com/@me.com/@mac.com address and an App-Specific Password from account.apple.com. If auth fails, expand Advanced Settings to adjust the IMAP/SMTP login username.",
  },
  {
    id: "yahoo",
    namePt: "Yahoo Mail",
    nameEn: "Yahoo Mail",
    domainHint: "yahoo.com",
    credentialKind: "appPassword",
    logo: yahooMailLogo,
    servers: {
      imap: { host: "imap.mail.yahoo.com", port: 993, tls: "implicit" },
      smtp: { host: "smtp.mail.yahoo.com", port: 465, tls: "implicit" },
    },
    helpPt:
      "Ative a verificação em duas etapas na segurança da conta Yahoo e gere uma senha de app de 16 caracteres (exceto Yahoo! JAPAN).",
    helpEn:
      "Enable two-step verification in Yahoo Account Security and generate a 16-character app password (excludes Yahoo! JAPAN).",
  },
  {
    id: "yandex",
    namePt: "Yandex Mail",
    nameEn: "Yandex Mail",
    domainHint: "organization",
    credentialKind: "appPassword",
    logo: yandexMailLogo,
    logoShape: "launcher",
    servers: {
      imap: { host: "imap.yandex.com", port: 993, tls: "implicit" },
      smtp: { host: "smtp.yandex.com", port: 465, tls: "implicit" },
    },
    helpPt:
      "Primeiro ative o IMAP em Configurações → Clientes de e-mail na versão web do Yandex Mail e depois crie uma senha de app de e-mail no Yandex ID.",
    helpEn:
      "Enable IMAP under Yandex Mail web settings → Email clients first, then create a Mail app password in Yandex ID.",
  },
  {
    id: null,
    namePt: "IMAP / SMTP genérico",
    nameEn: "Generic IMAP / SMTP",
    domainHint: "custom",
    credentialKind: "password",
    helpPt: "Configure manualmente servidores, portas, criptografia, roteamento por proxy e opções de segurança de servidor personalizado.",
    helpEn: "Manually configure server hosts, ports, encryption, proxy routing, and custom-server security options.",
  },
];

export function findMobileProvider(
  providerId: string | null | undefined,
): MobileMailProvider {
  return (
    MOBILE_PROVIDERS.find((item) => item.id === (providerId ?? null)) ??
    MOBILE_PROVIDERS[MOBILE_PROVIDERS.length - 1]
  );
}
