import { i18n } from './index'

export type SupportedLocale = 'pt-BR' | 'en'
export type LanguagePreference = 'system' | SupportedLocale
const CACHE_KEY = 'unificamail.language'

export function systemLocale(languages: readonly string[] = navigator.languages): SupportedLocale {
  const language = languages[0]?.replaceAll('_', '-').toLowerCase() ?? ''
  return language === 'en' || language.startsWith('en-') ? 'en' : 'pt-BR'
}

export function cachedLanguage(): { language: LanguagePreference; effectiveLocale: SupportedLocale } {
  try {
    const cached: unknown = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null')
    if (cached && typeof cached === 'object') {
      const { language, effectiveLocale } = cached as Record<string, unknown>
      if ((language === 'system' || language === 'pt-BR' || language === 'en') &&
          (effectiveLocale === 'pt-BR' || effectiveLocale === 'en')) return { language, effectiveLocale }
    }
  } catch { /* A first-frame cache is optional. The host remains authoritative. */ }
  return { language: 'system', effectiveLocale: systemLocale() }
}

export function applyLanguage(locale: SupportedLocale, preference?: LanguagePreference) {
  if (i18n.language !== locale) void i18n.changeLanguage(locale)
  document.documentElement.lang = locale
  if (preference) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ language: preference, effectiveLocale: locale })) } catch { /* Optional cache. */ }
  }
}

export function initializeLanguage() {
  applyLanguage(cachedLanguage().effectiveLocale)
}

export function installCrossTabLanguageSync(): () => void {
  if (typeof window === 'undefined') return () => undefined
  const onStorage = (event: StorageEvent) => {
    if (event.key !== CACHE_KEY || (event.storageArea && event.storageArea !== localStorage)) return
    applyLanguage(cachedLanguage().effectiveLocale)
  }
  window.addEventListener('storage', onStorage)
  return () => window.removeEventListener('storage', onStorage)
}
