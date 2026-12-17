import type { TlsMode } from "@unificamail/generated/accounts";

import alimailLogo from "@unificamail/provider-assets/alimail.png";
import feishuLogo from "@unificamail/provider-assets/feishu.png";
import icloudMailLogo from "@unificamail/provider-assets/icloud-mail.png";
import larkLogo from "@unificamail/provider-assets/lark.png";
import mail139Logo from "@unificamail/provider-assets/mail-139.png";
import netease126Logo from "@unificamail/provider-assets/netease-126.png";
import netease163Logo from "@unificamail/provider-assets/netease-163.png";
import neteaseYeahLogo from "@unificamail/provider-assets/netease-yeah.png";
import qqmailLogo from "@unificamail/provider-assets/qqmail.png";
import sinaMailLogo from "@unificamail/provider-assets/sina-mail.png";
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
  credentialKind: "authorizationCode" | "appPassword" | "password";
  logo?: number;
  logoShape?: "launcher";
  servers?: MobileProviderServers;
  helpPt: string;
  helpEn: string;
}

export const MOBILE_PROVIDERS: readonly MobileMailProvider[] = [
  {
    id: "qq",
    namePt: "QQ Mail",
    nameEn: "QQ Mail",
    domainHint: "qq.com",
    credentialKind: "authorizationCode",
    logo: qqmailLogo,
    servers: {
      imap: { host: "imap.qq.com", port: 993, tls: "implicit" },
      smtp: { host: "smtp.qq.com", port: 465, tls: "implicit" },
    },
    helpPt: "Ative o IMAP/SMTP nas configurações web do QQ Mail e entre com o código de autorização gerado.",
    helpEn: "Enable IMAP/SMTP in QQ Mail web settings and sign in with your authorization code.",
  },
  {
    id: "netease-163",
    namePt: "NetEase 163",
    nameEn: "NetEase 163",
    domainHint: "163.com",
    credentialKind: "authorizationCode",
    logo: netease163Logo,
    servers: {
      imap: { host: "imap.163.com", port: 993, tls: "implicit" },
      smtp: { host: "smtp.163.com", port: 465, tls: "implicit" },
    },
    helpPt: "Ative o IMAP/SMTP nas configurações web da NetEase e use o código de autorização do cliente.",
    helpEn: "Enable IMAP/SMTP in NetEase web settings and use your client authorization code.",
  },
  {
    id: "netease-126",
    namePt: "NetEase 126",
    nameEn: "NetEase 126",
    domainHint: "126.com",
    credentialKind: "authorizationCode",
    logo: netease126Logo,
    servers: {
      imap: { host: "imap.126.com", port: 993, tls: "implicit" },
      smtp: { host: "smtp.126.com", port: 465, tls: "implicit" },
    },
    helpPt: "Ative o IMAP/SMTP nas configurações web do 126 Mail e use o código de autorização do cliente.",
    helpEn: "Enable IMAP/SMTP in 126 Mail web settings and use your client authorization code.",
  },
  {
    id: "netease-yeah",
    namePt: "NetEase Yeah.net",
    nameEn: "NetEase Yeah.net",
    domainHint: "yeah.net",
    credentialKind: "authorizationCode",
    logo: neteaseYeahLogo,
    servers: {
      imap: { host: "imap.yeah.net", port: 993, tls: "implicit" },
      smtp: { host: "smtp.yeah.net", port: 465, tls: "implicit" },
    },
    helpPt: "Ative o IMAP/SMTP nas configurações web do Yeah.net e use o código de autorização do cliente.",
    helpEn: "Enable IMAP/SMTP in Yeah.net web settings and use your client authorization code.",
  },
  {
    id: "sina",
    namePt: "Sina Mail",
    nameEn: "Sina Mail",
    domainHint: "sina.com",
    credentialKind: "authorizationCode",
    logo: sinaMailLogo,
    servers: {
      imap: { host: "imap.sina.com", port: 993, tls: "implicit" },
      smtp: { host: "smtp.sina.com", port: 465, tls: "implicit" },
    },
    helpPt: "Ative o serviço em \"Cliente POP/IMAP/SMTP\" nas configurações web do Sina Mail e entre com o código de autorização.",
    helpEn: "Enable IMAP/SMTP in Sina Mail web settings and sign in with your client authorization code.",
  },
  {
    id: "139",
    namePt: "China Mobile 139",
    nameEn: "China Mobile 139",
    domainHint: "139.com",
    credentialKind: "authorizationCode",
    logo: mail139Logo,
    servers: {
      imap: { host: "imap.139.com", port: 993, tls: "implicit" },
      smtp: { host: "smtp.139.com", port: 465, tls: "implicit" },
    },
    helpPt: "Ative o envio e recebimento por cliente nas configurações de segurança do 139 Mail e use o código de autorização.",
    helpEn: "Enable IMAP/SMTP in 139 Mail security settings and use your authorization code.",
  },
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
    id: "feishu",
    namePt: "Feishu Mail",
    nameEn: "Feishu Mail",
    domainHint: "organization",
    credentialKind: "appPassword",
    logo: feishuLogo,
    logoShape: "launcher",
    servers: {
      imap: { host: "imap.feishu.cn", port: 993, tls: "implicit" },
      smtp: { host: "smtp.feishu.cn", port: 465, tls: "implicit" },
    },
    helpPt: "Ative o acesso de clientes de e-mail de terceiros nas configurações do Feishu Mail e use uma senha dedicada.",
    helpEn: "Enable third-party email client access in Feishu Mail and use a dedicated password.",
  },
  {
    id: "lark",
    namePt: "Lark Mail",
    nameEn: "Lark Mail",
    domainHint: "organization",
    credentialKind: "appPassword",
    logo: larkLogo,
    logoShape: "launcher",
    servers: {
      imap: { host: "imap.larksuite.com", port: 993, tls: "implicit" },
      smtp: { host: "smtp.larksuite.com", port: 465, tls: "implicit" },
    },
    helpPt: "Ative o acesso de clientes de terceiros nas configurações do Lark Mail e use uma senha dedicada.",
    helpEn: "Enable third-party client access in Lark Mail and use a dedicated password.",
  },
  {
    id: "aliyun",
    namePt: "Alibaba Mail",
    nameEn: "Alibaba Mail",
    domainHint: "aliyun.com",
    credentialKind: "appPassword",
    logo: alimailLogo,
    logoShape: "launcher",
    servers: {
      imap: { host: "imap.aliyun.com", port: 993, tls: "implicit" },
      smtp: { host: "smtp.aliyun.com", port: 465, tls: "implicit" },
    },
    helpPt: "Ative o acesso de clientes de terceiros nas configurações de segurança do Alibaba Mail e entre com uma senha de app.",
    helpEn: "Enable third-party client access in Alibaba Mail security settings and sign in with an app password.",
  },
  {
    id: "aliyun-qiye",
    namePt: "Alibaba Enterprise Mail",
    nameEn: "Alibaba Enterprise Mail",
    domainHint: "organization",
    credentialKind: "appPassword",
    logo: alimailLogo,
    logoShape: "launcher",
    servers: {
      imap: { host: "imap.qiye.aliyun.com", port: 993, tls: "implicit" },
      smtp: { host: "smtp.qiye.aliyun.com", port: 465, tls: "implicit" },
    },
    helpPt: "Ative o acesso de clientes de terceiros nas configurações de segurança do Alibaba Enterprise Mail e entre com uma senha de app.",
    helpEn: "Enable third-party client access in Alibaba Enterprise Mail security settings and sign in with an app password.",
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
