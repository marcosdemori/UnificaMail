import { afterEach, describe, expect, it } from 'vitest'
import { i18n } from '@/i18n'
import { formatListTime } from './format'

const now = new Date(2026, 10, 23, 14, 30, 0)
const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000).toISOString()

describe('formatListTime', () => {
  afterEach(async () => {
    await i18n.changeLanguage('pt-BR')
  })

  it('formats recent messages as Agora mesmo / há N min in Portuguese and falls back to HH:mm after an hour', () => {
    expect(formatListTime(ago(10), now)).toBe('Agora mesmo')
    expect(formatListTime(ago(-90), now)).toBe('Agora mesmo')
    expect(formatListTime(ago(60), now)).toBe('há 1 min')
    expect(formatListTime(ago(15 * 60), now)).toBe('há 15 min')
    expect(formatListTime(ago(59 * 60), now)).toBe('há 59 min')
    expect(formatListTime(ago(60 * 60), now)).toBe('13:30')
    expect(formatListTime(new Date(2026, 10, 22, 10, 0).toISOString(), now)).toBe('Ontem')
    expect(formatListTime('invalid', now)).toBe('')
  })

  it('uses compact English relative labels and localized dates when switched to English', async () => {
    await i18n.changeLanguage('en')
    expect(formatListTime(ago(20), now)).toBe('Just now')
    expect(formatListTime(ago(7 * 60), now)).toBe('7m ago')
    expect(formatListTime(ago(2 * 3600), now)).toBe('12:30')
    expect(formatListTime(new Date(2026, 10, 22, 10, 0).toISOString(), now)).toBe('Yesterday')
    expect(formatListTime(new Date(2026, 10, 20, 10, 0).toISOString(), now)).toBe('Fri')
  })
})
