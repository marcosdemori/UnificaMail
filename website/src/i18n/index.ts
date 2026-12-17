import { LOCALES, type Locale } from '../lib/locale.mjs'
import en from './en'
import ptBR, { type Strings } from './pt-BR'

export { LOCALES, type Locale }

export const LOCALE_LABELS: Record<Locale, string> = { 'pt-BR': 'Português (Brasil)', en: 'English' }
/** For the header's language switch, where space is short. */
export const LOCALE_SHORT: Record<Locale, string> = { 'pt-BR': 'PT-BR', en: 'EN' }
export const STRINGS: Record<Locale, Strings> = { 'pt-BR': ptBR, en }

/** Every page lives under its language: `/pt-BR/download/`, `/en/download/`. */
export function localePath(locale: Locale, path: string): string {
  return `/${locale}${path}`
}

export function otherLocale(locale: Locale): Locale {
  return locale === 'pt-BR' ? 'en' : 'pt-BR'
}
