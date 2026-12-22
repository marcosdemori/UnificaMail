import { afterEach, describe, expect, it } from 'vitest'
import { i18n } from './index'
import { applyLanguage, installCrossTabLanguageSync } from './locale'

describe('cross-tab language sync', () => {
  afterEach(() => {
    localStorage.clear()
    applyLanguage('pt-BR')
  })

  it('updates i18n and document lang on unificamail.language storage events and stops after cleanup', () => {
    applyLanguage('pt-BR', 'pt-BR')
    const stop = installCrossTabLanguageSync()

    localStorage.setItem('unificamail.language', JSON.stringify({ language: 'en', effectiveLocale: 'en' }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'unificamail.unrelated' }))
    expect(i18n.language).toBe('pt-BR')
    expect(document.documentElement.lang).toBe('pt-BR')

    window.dispatchEvent(new StorageEvent('storage', { key: 'unificamail.language' }))
    expect(i18n.language).toBe('en')
    expect(document.documentElement.lang).toBe('en')

    stop()
    localStorage.setItem('unificamail.language', JSON.stringify({ language: 'pt-BR', effectiveLocale: 'pt-BR' }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'unificamail.language' }))
    expect(i18n.language).toBe('en')
  })
})
