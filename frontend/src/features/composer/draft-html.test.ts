import { describe, expect, it } from 'vitest'
import { draftIsUntouched, untouchedFingerprint } from './draft-html'

describe('untouchedFingerprint', () => {
  it('matches the core for the shared vector', () => {
    // Same input and value as `user_region_and_fingerprint_rules` in core/src/drafts/template_tests.rs.
    expect(untouchedFingerprint('周报 Weekly', '<p>Hello <strong>世界</strong></p><p><img src="cid:a@b"></p><div data-unificamail-signature=""><p>Sig</p></div>'))
      .toBe('5952ed82c2d206d6')
    expect(untouchedFingerprint('周报', '<p>Hi</p>', 2)).toBe('1e2ab31f944a99bc')
    expect(untouchedFingerprint('周报', '<p>Hi</p>', 0, 2)).toBe('8c4e6ca8fa0a220a')
    expect(untouchedFingerprint('周报', '<p>Hi</p>', 1, 2)).toBe('59df8a0a87d2d162')
  })

  it('ignores whitespace and the signature but not text or images', () => {
    const base = untouchedFingerprint('Subject', '<p>Hello world</p>')
    expect(untouchedFingerprint(' Subject ', '<p>Hello world</p>\n<p></p>')).toBe(base)
    expect(untouchedFingerprint('Subject', '<p>Hello world</p><div data-unificamail-signature="x"><p>Sig</p></div>')).toBe(base)
    expect(untouchedFingerprint('Subject', '<p>Hello world!</p>')).not.toBe(base)
    expect(untouchedFingerprint('Subject', '<p>Hello world<img src="cid:a@b"></p>')).not.toBe(base)
  })

  it('ignores the language of a variable chip\'s label', () => {
    expect(untouchedFingerprint('', '<p><span data-unificamail-var="today">Data de hoje</span> ok</p>'))
      .toBe(untouchedFingerprint('', '<p><span data-unificamail-var="today">Today\'s date</span> ok</p>'))
  })

  it('ignores a filled value while its text is unchanged, and counts an edited one', () => {
    const filled = untouchedFingerprint('', '<p><span data-unificamail-var="recipientName" data-unificamail-value="Alex">Alex</span>, olá</p>')
    expect(untouchedFingerprint('', '<p><span data-unificamail-var="recipientName" data-unificamail-value="Bia">Bia</span>, olá</p>')).toBe(filled)
    expect(untouchedFingerprint('', '<p><span data-unificamail-var="recipientName" data-unificamail-value="Alex">Alexandre</span>, olá</p>')).not.toBe(filled)
  })

  it('treats a missing fingerprint as touched', () => {
    expect(draftIsUntouched('', '<p></p>', null)).toBe(false)
    expect(draftIsUntouched('', '<p>Hi</p>', untouchedFingerprint('', '<p>Hi</p>'))).toBe(true)
  })
})
