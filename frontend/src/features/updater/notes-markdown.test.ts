import { describe, expect, it } from 'vitest'
import { NOTES_LIMIT, parseInline, parseNotes, safeLink, splitBilingualEntry, truncateNotes } from './notes-markdown'

const text = (notes: string) => parseNotes(notes)

describe('release notes rendering', () => {
  it('shows raw HTML as text, never as markup', () => {
    const blocks = text('<img src=x onerror=alert(1)> and <b>bold</b>')
    expect(blocks).toHaveLength(1)
    const inline = blocks[0].kind === 'paragraph' ? blocks[0].children : []
    expect(inline.map((node) => (node.kind === 'text' ? node.text : node.kind))).toEqual([
      '<img src=x onerror=alert(1)> and <b>bold</b>',
    ])
    expect(JSON.stringify(blocks)).not.toContain('dangerouslySetInnerHTML')
  })

  it('keeps links to other schemes as text, without a link node', () => {
    for (const bad of [
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'file:///etc/passwd',
      'mailto:a@b.c',
      'https:/one-slash',
      'https://',
      ' //example.com',
    ]) {
      expect(safeLink(bad)).toBeNull()
      const inline = parseInline(`[click](${bad})`)
      expect(inline.some((node) => node.kind === 'link'), bad).toBe(false)
      expect(inline.every((node) => node.kind !== 'link' || node.url.startsWith('https://')), bad).toBe(true)
    }
    expect(safeLink('https://github.com/marcosdemori/UnificaMail/releases/tag/v0.2.0')).not.toBeNull()
  })

  it('parses the supported subset and shows the rest as written', () => {
    const blocks = text([
      '# Title',
      '## Section',
      '### Small',
      '#### Not a heading',
      'A paragraph with **bold**, `code` and a [link](https://example.com/x).',
      '- one',
      '* two **strong**',
      '> quoted',
      '> again',
      '',
      'plain *stars* stay',
    ].join('\n'))
    expect(blocks.map((block) => block.kind)).toEqual(['heading', 'heading', 'heading', 'paragraph', 'list', 'quote', 'paragraph'])
    const headings = blocks.filter((block) => block.kind === 'heading')
    expect(headings.map((block) => block.kind === 'heading' && block.level)).toEqual([1, 2, 3])
    const paragraph = blocks[3]
    expect(paragraph.kind === 'paragraph' && paragraph.children.map((node) => node.kind)).toEqual(['text', 'strong', 'text', 'code', 'text', 'link', 'text'])
    const list = blocks[4]
    expect(list.kind === 'list' && list.items).toHaveLength(2)
    const quote = blocks[5]
    expect(quote.kind === 'quote' && quote.lines).toHaveLength(2)
    // A fourth-level heading stays a paragraph, stars stay stars.
    expect(JSON.stringify(blocks[3])).toContain('#### Not a heading')
    expect(JSON.stringify(blocks[6])).toContain('plain *stars* stay')
  })

  it('nests emphasis inside bold and leaves unpaired markers alone', () => {
    expect(parseInline('**bold `code` **')).toEqual([
      { kind: 'strong', children: [{ kind: 'text', text: 'bold ' }, { kind: 'code', text: 'code' }, { kind: 'text', text: ' ' }] },
    ])
    expect(parseInline('an **open marker')).toEqual([{ kind: 'text', text: 'an **open marker' }])
    expect(parseInline('a `lone tick')).toEqual([{ kind: 'text', text: 'a `lone tick' }])
  })

  it('caps long notes and keeps what came before the cap', () => {
    const long = `${'x'.repeat(NOTES_LIMIT - 1)}**bold**
- item`
    const capped = truncateNotes(long)
    expect(capped.truncated).toBe(true)
    expect(capped.text).toHaveLength(NOTES_LIMIT)
    expect(capped.text.startsWith('x'.repeat(100))).toBe(true)
    // The saved text still belongs to a block the renderer can parse.
    expect(parseNotes(capped.text).length).toBeGreaterThan(0)
    expect(truncateNotes('short')).toEqual({ text: 'short', truncated: false })
  })

  it('localizes bilingual CHANGELOG sections for pt-BR and en, keeping PR links apart', () => {
    const sample = [
      '### 🚀 Feature',
      '- 163 / 126 / yeah.net use `UnificaMail_<version>_app` icons. / 163 / 126 / yeah.net usam os ícones `UnificaMail_<version>_app`. ([#366](https://github.com/marcosdemori/UnificaMail/pull/366), [#373](https://github.com/marcosdemori/UnificaMail/pull/373))',
      '### 🩹 Fixed',
      '- Fix export extension. / Corrige a extensão ausente na exportação. ([#377](https://github.com/marcosdemori/UnificaMail/pull/377))',
    ].join('\n')

    const pt = parseNotes(sample, 'pt-BR')
    expect(pt[0]).toEqual({ kind: 'heading', level: 3, children: [{ kind: 'text', text: '🚀 Novidades' }] })
    expect(pt[1].kind === 'list' && pt[1].references).toEqual([
      [
        { text: '#366', url: 'https://github.com/marcosdemori/UnificaMail/pull/366' },
        { text: '#373', url: 'https://github.com/marcosdemori/UnificaMail/pull/373' },
      ],
    ])
    expect(JSON.stringify(pt[1])).toContain('163 / 126 / yeah.net usam os ícones')
    expect(JSON.stringify(pt[1])).not.toContain('use `UnificaMail')
    expect(pt[2]).toEqual({ kind: 'heading', level: 3, children: [{ kind: 'text', text: '🩹 Correções' }] })

    const en = parseNotes(sample, 'en')
    expect(en[0]).toEqual({ kind: 'heading', level: 3, children: [{ kind: 'text', text: '🚀 New' }] })
    expect(en[1].kind === 'list' && en[1].references).toHaveLength(1)
    expect(JSON.stringify(en[1])).toContain('163 / 126 / yeah.net use ')
    expect(JSON.stringify(en[1])).not.toContain('usam os ícones')
    expect(en[2]).toEqual({ kind: 'heading', level: 3, children: [{ kind: 'text', text: '🩹 Fixed' }] })
  })

  it('detects the Portuguese half by accents or common words, not only by CJK characters', () => {
    const sample = [
      '- Faster sync. / Sincronização mais rápida. ([#1](https://github.com/marcosdemori/UnificaMail/pull/1))',
      '- Add a retry button for failed sends. / Adiciona um botão para tentar novamente os envios com falha.',
      '- Show the file name with the size. / Mostra o nome do arquivo com o tamanho.',
    ].join('\n')

    const pt = parseNotes(sample, 'pt-BR')
    expect(pt[0].kind === 'list' && pt[0].items).toEqual([
      [{ kind: 'text', text: 'Sincronização mais rápida.' }],
      [{ kind: 'text', text: 'Adiciona um botão para tentar novamente os envios com falha.' }],
      [{ kind: 'text', text: 'Mostra o nome do arquivo com o tamanho.' }],
    ])
    const en = parseNotes(sample, 'en')
    expect(en[0].kind === 'list' && en[0].items).toEqual([
      [{ kind: 'text', text: 'Faster sync.' }],
      [{ kind: 'text', text: 'Add a retry button for failed sends.' }],
      [{ kind: 'text', text: 'Show the file name with the size.' }],
    ])
    expect(splitBilingualEntry('Faster sync. / Sincronização mais rápida.')).toEqual({ en: 'Faster sync.', 'pt-BR': 'Sincronização mais rápida.' })
  })

  it('still splits notes whose second half is Chinese (older releases), for either language', () => {
    const sample = '- Fix export extension. / 修复导出扩展名缺失。 ([#377](https://github.com/marcosdemori/UnificaMail/pull/377))'
    const pt = parseNotes(sample, 'pt-BR')
    expect(pt[0].kind === 'list' && pt[0].items[0]).toEqual([{ kind: 'text', text: '修复导出扩展名缺失。' }])
    const en = parseNotes(sample, 'en')
    expect(en[0].kind === 'list' && en[0].items[0]).toEqual([{ kind: 'text', text: 'Fix export extension.' }])
    expect(splitBilingualEntry('Fix export extension. / 修复导出扩展名缺失。')).toEqual({ en: 'Fix export extension.', 'pt-BR': '修复导出扩展名缺失。' })
  })

  it('keeps bilingual text intact for other future languages and non-bilingual bullets', () => {
    const sample = [
      '### ✨ Optimization',
      '- Faster queries. / Consultas mais rápidas. ([#376](https://github.com/marcosdemori/UnificaMail/pull/376))',
      '- Standalone note without separator.',
    ].join('\n')

    const ja = parseNotes(sample, 'ja')
    expect(ja[0]).toEqual({ kind: 'heading', level: 3, children: [{ kind: 'text', text: '✨ Optimization' }] })
    expect(ja[1].kind === 'list' && ja[1].items[0]).toEqual([{ kind: 'text', text: 'Faster queries. / Consultas mais rápidas.' }])
    expect(ja[1].kind === 'list' && ja[1].items[1]).toEqual([{ kind: 'text', text: 'Standalone note without separator.' }])
    expect(splitBilingualEntry('Only English.')).toEqual({ en: 'Only English.', 'pt-BR': 'Only English.' })
  })

  it('rejects non-https schemes in trailing PR references', () => {
    const blocks = parseNotes('- Fix it. / Corrige isso. ([#1](javascript:alert(1)))', 'pt-BR')
    expect(blocks[0].kind === 'list' && blocks[0].references).toBeUndefined()
    expect(JSON.stringify(blocks[0])).not.toContain('"kind":"link"')
  })
})
