import * as Localization from "expo-localization";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import enAccounts from "@unificamail/locales/en/accounts.json";
import enCommon from "@unificamail/locales/en/common.json";
import enErrors from "@unificamail/locales/en/errors.json";
import enMail from "@unificamail/locales/en/mail.json";
import enSettings from "@unificamail/locales/en/settings.json";
import ptBrAccounts from "@unificamail/locales/pt-BR/accounts.json";
import ptBrCommon from "@unificamail/locales/pt-BR/common.json";
import ptBrErrors from "@unificamail/locales/pt-BR/errors.json";
import ptBrMail from "@unificamail/locales/pt-BR/mail.json";
import ptBrSettings from "@unificamail/locales/pt-BR/settings.json";

import { mobileCatalogEn, mobileCatalogPtBr } from "./mobile-catalog";

export type MobileLocale = "pt-BR" | "en";

export function detectSystemLocale(): MobileLocale {
  const locales = Localization.getLocales();
  const tag = locales[0]?.languageTag?.toLowerCase() ?? "pt-br";
  return tag === "en" || tag.startsWith("en-") ? "en" : "pt-BR";
}

export function resolveLocalePreference(
  preference: string | undefined | null,
): MobileLocale {
  if (preference === "pt-BR" || preference === "pt") return "pt-BR";
  if (preference === "en") return "en";
  return detectSystemLocale();
}

const resources = {
  "pt-BR": {
    common: { ...ptBrCommon, ...mobileCatalogPtBr.common },
    errors: ptBrErrors,
    accounts: { ...ptBrAccounts, ...mobileCatalogPtBr.accounts },
    mail: { ...ptBrMail, ...mobileCatalogPtBr.mail },
    settings: { ...ptBrSettings, ...mobileCatalogPtBr.settings },
    compose: mobileCatalogPtBr.compose,
  },
  en: {
    common: { ...enCommon, ...mobileCatalogEn.common },
    errors: enErrors,
    accounts: { ...enAccounts, ...mobileCatalogEn.accounts },
    mail: { ...enMail, ...mobileCatalogEn.mail },
    settings: { ...enSettings, ...mobileCatalogEn.settings },
    compose: mobileCatalogEn.compose,
  },
} as const;

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources,
    lng: detectSystemLocale(),
    fallbackLng: "pt-BR",
    defaultNS: "common",
    ns: ["common", "errors", "accounts", "mail", "settings", "compose"],
    interpolation: {
      escapeValue: false,
    },
    compatibilityJSON: "v4",
  });
}

export async function applyLanguagePreference(
  preference: string | undefined | null,
): Promise<MobileLocale> {
  const resolved = resolveLocalePreference(preference);
  if (i18n.language !== resolved) {
    await i18n.changeLanguage(resolved);
  }
  return resolved;
}

export default i18n;
