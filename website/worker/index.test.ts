import { describe, expect, test } from 'bun:test'
import worker from './index'
import * as entry from './index'
import { chooseLocale, cookieLocale, localizedPath, preferredLanguage } from './language'

const request = (headers: Record<string, string> = {}, path = '/') => new Request(`https://unificamail.invalid${path}`, { headers })

test('the entry module exports only the handler, as workerd requires', () => {
  expect(Object.keys(entry)).toEqual(['default'])
})

describe('preferredLanguage', () => {
  test('takes the highest weight, and header order on a tie', () => {
    expect(preferredLanguage('en-US,en;q=0.9,pt-BR;q=0.8')).toBe('en-us')
    expect(preferredLanguage('fr;q=0.5, pt-BR;q=0.9')).toBe('pt-br')
    expect(preferredLanguage('pt-PT, en')).toBe('pt-pt')
  })

  test('ignores wildcards, zero weights and empty headers', () => {
    expect(preferredLanguage('*, en;q=0')).toBeNull()
    expect(preferredLanguage('')).toBeNull()
    expect(preferredLanguage(null)).toBeNull()
  })
})

test('cookieLocale reads only known values', () => {
  expect(cookieLocale('a=1; unificamail-lang=en')).toBe('en')
  expect(cookieLocale('unificamail-lang=fr')).toBeNull()
  expect(cookieLocale(null)).toBeNull()
})

describe('chooseLocale', () => {
  test('a cookie beats the browser language', () => {
    expect(chooseLocale(request({ Cookie: 'unificamail-lang=pt-BR', 'Accept-Language': 'en' }))).toBe('pt-BR')
    expect(chooseLocale(request({ Cookie: 'unificamail-lang=en', 'Accept-Language': 'pt-BR' }))).toBe('en')
  })

  test('any Portuguese variant stays Portuguese (Brazil), other languages get English', () => {
    expect(chooseLocale(request({ 'Accept-Language': 'pt-PT,en;q=0.5' }))).toBe('pt-BR')
    expect(chooseLocale(request({ 'Accept-Language': 'ja,pt;q=0.8' }))).toBe('en')
    expect(chooseLocale(request({ 'Accept-Language': 'ptx' }))).toBe('en')
  })

  test('no language header stays on the default', () => {
    expect(chooseLocale(request())).toBe('pt-BR')
  })
})

test('localizedPath always stays on this site', () => {
  expect(localizedPath('en', '/')).toBe('/en/')
  expect(localizedPath('pt-BR', '/docs/privacy')).toBe('/pt-BR/docs/privacy/')
  expect(localizedPath('en', '/privacy')).toBe('/en/docs/privacy/')
  expect(localizedPath('en', '//evil.example/')).toBe('/en//evil.example/')
})

describe('fetch', () => {
  const env = { ASSETS: { fetch: async () => new Response('asset') } }
  const location = async (path: string, headers: Record<string, string> = {}) => {
    const response = await worker.fetch(request(headers, path), env)
    expect(response.status).toBe(302)
    expect(response.headers.get('Vary')).toBe('Accept-Language, Cookie')
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    return response.headers.get('Location')
  }

  test('sends an address without a language to the visitor’s language', async () => {
    expect(await location('/', { 'Accept-Language': 'pt-BR' })).toBe('/pt-BR/')
    expect(await location('/?ref=x', { 'Accept-Language': 'en-GB' })).toBe('/en/?ref=x')
    expect(await location('/docs/privacy/', { Cookie: 'unificamail-lang=en', 'Accept-Language': 'pt' })).toBe('/en/docs/privacy/')
    expect(await location('/download')).toBe('/pt-BR/download/')
  })

  test('leaves other methods to the assets', async () => {
    const response = await worker.fetch(new Request('https://unificamail.invalid/', { method: 'POST' }), env)
    expect(response.status).toBe(200)
  })
})
