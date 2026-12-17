import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseChangelog, parseEntry, renderInline, sectionLabel, splitEntry } from './changelog'

describe('splitEntry', () => {
  test('splits a plain entry', () => {
    expect(splitEntry('Show the version. / Mostra a versão.')).toEqual({ en: 'Show the version.', 'pt-BR': 'Mostra a versão.' })
  })

  test('keeps slashes that belong to either half', () => {
    expect(splitEntry('163 / 126 / yeah.net use their own provider icons. / 163 / 126 / yeah.net usam seus próprios ícones de provedor.')).toEqual({
      en: '163 / 126 / yeah.net use their own provider icons.',
      'pt-BR': '163 / 126 / yeah.net usam seus próprios ícones de provedor.',
    })
  })

  test('splits entries without sentence punctuation', () => {
    expect(splitEntry('MCP tools were renamed / Ferramentas MCP foram renomeadas')['pt-BR']).toBe('Ferramentas MCP foram renomeadas')
  })

  test('keeps code spans intact in both halves', () => {
    expect(splitEntry('Names look like `UnificaMail_<version>_macos.dmg`. / Os nomes seguem o padrão `UnificaMail_<versão>_macos.dmg`.').en).toBe('Names look like `UnificaMail_<version>_macos.dmg`.')
  })

  test('leaves an entry without a second half whole', () => {
    expect(splitEntry('English only.')).toEqual({ en: 'English only.', 'pt-BR': 'English only.' })
  })
})

test('parseEntry keeps single and multiple trailing pull request links apart', () => {
  expect(parseEntry('- Fix it. / Corrige o problema. ([#25](https://github.com/marcosdemori/UnificaMail/pull/25))')).toEqual({
    en: 'Fix it.',
    'pt-BR': 'Corrige o problema.',
    links: [{ label: '#25', url: 'https://github.com/marcosdemori/UnificaMail/pull/25' }],
  })
  expect(
    parseEntry(
      '- Add a switch. / Adiciona uma opção. ([#366](https://github.com/marcosdemori/UnificaMail/pull/366), [#373](https://github.com/marcosdemori/UnificaMail/pull/373))',
    ),
  ).toEqual({
    en: 'Add a switch.',
    'pt-BR': 'Adiciona uma opção.',
    links: [
      { label: '#366', url: 'https://github.com/marcosdemori/UnificaMail/pull/366' },
      { label: '#373', url: 'https://github.com/marcosdemori/UnificaMail/pull/373' },
    ],
  })
})

test('parseChangelog skips Unreleased and empty sections', () => {
  const releases = parseChangelog([
    '- An intro line that is not an entry.',
    '## [Unreleased]',
    '### 🚀 Feature',
    '- Not yet. / Ainda não.',
    '## [0.2.0] - 2026-11-12',
    '### 🚀 Feature',
    '- New. / Novo.',
    '### 🩹 Fixed',
    '',
    '## [0.1.0] - 2026-11-04',
    '### 🩹 Fixed',
    '- Old. / Antigo.',
    '[0.2.0]: https://example.com',
  ].join('\n'))
  expect(releases.map((release) => release.version)).toEqual(['0.2.0', '0.1.0'])
  expect(releases[0].date).toBe('2026-11-12')
  expect(releases[0].sections.map((section) => section.kind)).toEqual(['🚀 Feature'])
})

test('every entry in the real changelog has both halves', () => {
  const markdown = readFileSync(resolve(import.meta.dir, '../../../CHANGELOG.md'), 'utf8')
  const entries = parseChangelog(markdown).flatMap((release) => release.sections.flatMap((section) => section.entries))
  expect(entries.length).toBeGreaterThan(0)
  for (const entry of entries) {
    expect(entry.en.length).toBeGreaterThan(0)
    expect(entry['pt-BR'].length).toBeGreaterThan(0)
    expect(entry['pt-BR']).not.toBe(entry.en)
  }
})

test('sectionLabel keeps the emoji, translates the word and keeps unknown headings', () => {
  expect(sectionLabel('🚀 Feature', 'pt-BR')).toEqual({ emoji: '🚀', label: 'Novidades' })
  expect(sectionLabel('🩹 Fixed', 'en')).toEqual({ emoji: '🩹', label: 'Fixed' })
  expect(sectionLabel('Something else', 'en')).toEqual({ emoji: '', label: 'Something else' })
})

test('renderInline escapes HTML and only links http(s)', () => {
  expect(renderInline('Use `<b>` and [docs](https://example.com) <i>')).toBe(
    'Use <code>&#60;b&#62;</code> and <a href="https://example.com">docs</a> &#60;i&#62;',
  )
  expect(renderInline('[x](javascript:alert(1))')).toBe('[x](javascript:alert(1))')
})
