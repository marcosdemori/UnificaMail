import { Editor } from '@tiptap/core'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { mailEditorOptions } from './mail-body-editor-schema'

const editors: Editor[] = []
beforeAll(() => {
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
})
afterEach(() => { editors.splice(0).forEach((editor) => editor.destroy()) })

function engine(content = '<p></p>') {
  const editor = new Editor({ ...mailEditorOptions(), content })
  editors.push(editor)
  return editor
}

function typeText(editor: Editor, text: string) {
  for (const character of text) {
    const { from, to } = editor.state.selection
    const handled = editor.view.someProp('handleTextInput', (handler) => handler(editor.view, from, to, character, () => editor.state.tr.insertText(character, from, to)))
    if (!handled) editor.view.dispatch(editor.state.tr.insertText(character, from, to))
  }
}

function paste(editor: Editor, text: string, html = '') {
  // view.pasteText explicitly requests plain paste. A real clipboard event is
  // required here to exercise the normal Markdown/rich-text paste path.
  const event = new Event('paste', { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'clipboardData', { value: { getData: (type: string) => type === 'text/html' ? html : type === 'text/plain' ? text : '' } })
  editor.view.dom.dispatchEvent(event)
}

describe('official Tiptap Markdown integration', () => {
  it('uses the official Markdown commands and serializer while keeping drafts in HTML', () => {
    const editor = engine('<p>**Texto do rascunho existente**</p>')
    expect(editor.getHTML()).toBe('<p>**Texto do rascunho existente**</p>')
    editor.commands.setContent('## Título\n\n**negrito**', { contentType: 'markdown' })
    expect(editor.getHTML()).toBe('<h2>Título</h2><p><strong>negrito</strong></p>')
    expect(editor.getMarkdown()).toBe('## Título\n\n**negrito**')
    editor.commands.setContent('<p><em>salvar e recarregar</em></p>')
    expect(editor.getHTML()).toBe('<p><em>salvar e recarregar</em></p>')
  })

  it.each([
    ['**negrito**', '<strong>negrito</strong>'],
    ['__negrito__', '<strong>negrito</strong>'],
    ['*itálico*', '<em>itálico</em>'],
    ['_itálico_', '<em>itálico</em>'],
    ['~~tachado~~', '<s>tachado</s>'],
    ['[documento](https://example.com/path)', '<a href="https://example.com/path">documento</a>'],
    ['[contato](mailto:hello@example.com)', '<a href="mailto:hello@example.com">contato</a>'],
  ])('converts typed %s and ends the formatting after the delimiter', (source, html) => {
    const editor = engine()
    typeText(editor, `${source} `)
    expect(editor.getHTML()).toBe(`<p>${html} </p>`)
  })

  it.each(['[link inválido](javascript:alert(1))', '[link inválido](data:text/html,test)', '![imagem](https://example.com/a.png)', '\\[documento](https://example.com)', '#### Título'])('keeps unsupported or escaped typed syntax literal: %s', (source) => {
    const editor = engine()
    typeText(editor, source)
    expect(editor.getText()).toBe(source)
    expect(editor.getHTML()).not.toMatch(/<a |<img|<h[1-6]>/)
  })

  it('converts typed inline code without turning inner Markdown links into anchors', () => {
    const editor = engine()
    typeText(editor, '`[documento](https://example.com)` ')
    expect(editor.getHTML()).toBe('<p><code>[documento](https://example.com)</code> </p>')
    expect(editor.getHTML()).not.toContain('<a ')
  })

  it('immediately restores input syntax with Backspace or undo', () => {
    const editor = engine()
    typeText(editor, '**negrito**')
    expect(editor.getHTML()).toBe('<p><strong>negrito</strong></p>')
    editor.view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }))
    expect(editor.getHTML()).toBe('<p>**negrito**</p>')
    editor.commands.setContent('<p></p>')
    typeText(editor, '# ')
    expect(editor.getHTML()).toBe('<h1></h1>')
    expect(editor.commands.undo()).toBe(true)
    expect(editor.getHTML()).toBe('<p># </p>')
  })

  it('pastes whole Markdown at the selection and undoes it in one step', () => {
    const editor = engine('<p>original</p>')
    editor.commands.selectAll()
    paste(editor, '# Título\n\n**negrito** e _itálico_\n\n- Primeiro item\n  - Subitem\n\n> citação\n\n[documento](https://example.com)')
    expect(editor.getHTML()).toContain('<h1>Título</h1>')
    expect(editor.getHTML()).toContain('<strong>negrito</strong> e <em>itálico</em>')
    expect(editor.getHTML()).toContain('<ul><li><p>Primeiro item</p><ul><li><p>Subitem</p></li></ul></li></ul>')
    expect(editor.getHTML()).toContain('<blockquote><p>citação</p></blockquote>')
    expect(editor.getHTML()).toContain('<a href="https://example.com">documento</a>')
    expect(editor.commands.undo()).toBe(true)
    expect(editor.getHTML()).toBe('<p>original</p>')
  })

  it('leaves escaped emphasis literal without a second Markdown pass', () => {
    const editor = engine()
    paste(editor, '**formato**\n\n\\*literal\\*')
    expect(editor.getHTML()).toContain('<strong>formato</strong>')
    expect(editor.getHTML()).toContain('<p>*literal*</p>')
  })

  it('applies the mail URI whitelist to the official Markdown parser', () => {
    const editor = engine()
    editor.commands.setContent('[normal](https://example.com) [perigoso](javascript:alert(1)) [arquivo](file:///tmp/secret)', { contentType: 'markdown' })
    expect(editor.getHTML()).toBe('<p><a href="https://example.com">normal</a> perigoso arquivo</p>')
    const links: string[] = []
    editor.state.doc.descendants((node) => { node.marks.forEach((mark) => { if (mark.type.name === 'link') links.push(mark.attrs.href) }) })
    expect(links).toEqual(['https://example.com'])
  })

  it('applies the existing HTML paste boundary to raw HTML inside Markdown', () => {
    const editor = engine()
    paste(editor, '# Título\n\n<span data-color="red" style="color:red">Cor</span> <mark data-highlight="yellow">Realce</mark>\n\n<img src="https://tracker.invalid/a.png" onerror="alert(1)">\n\n<script>alert(2)</script>')
    expect(editor.getHTML()).toContain('<h1>Título</h1>')
    expect(editor.getText()).toContain('Cor')
    expect(editor.getText()).toContain('Realce')
    expect(editor.getHTML()).not.toMatch(/<img|<script|<span|<mark|data-color=|data-highlight=|style=/)
  })

  it('parses Markdown inline code, attribute-free fenced code blocks and dividers on paste', () => {
    const editor = engine('<p>Conteúdo selecionado</p>')
    editor.commands.selectAll()
    paste(editor, 'Execute `cargo test`\n\n---\n\n```rust\nfn main() {}\n```')
    expect(editor.getHTML()).toBe('<p>Execute <code>cargo test</code></p><hr><pre><code>fn main() {}</code></pre>')
    expect(editor.getHTML()).not.toMatch(/class=|style=/)
  })

  it('falls back to text when pasted Markdown only produces unsupported nodes', () => {
    const editor = engine('<p>Conteúdo selecionado</p>')
    editor.commands.selectAll()
    paste(editor, '| A | B |\n| - | - |\n| 1 | 2 |')
    expect(editor.getText()).toBe('| A | B |\n\n| - | - |\n\n| 1 | 2 |')
  })

  it('keeps 4-space and tab-indented plain text as paragraphs instead of code blocks on paste', () => {
    const editor = engine()
    paste(editor, 'Primeiro parágrafo\n\n    Prezado cliente,\n    Segue o anexo.\n\n\tLinha recuada')
    expect(editor.getHTML()).not.toContain('<pre>')
    expect(editor.getHTML()).toContain('<p>Primeiro parágrafo</p>')
    expect(editor.getHTML()).toContain('<p>    Prezado cliente,</p>')
    expect(editor.getHTML()).toContain('<p>    Segue o anexo.</p>')
    expect(editor.getHTML()).toContain('<p>\tLinha recuada</p>')
  })

  it('prioritizes clipboard HTML and applies the existing sanitizer', () => {
    const editor = engine()
    paste(editor, '# Markdown', '<p><em>HTML</em><img src="https://example.com/image.png"><script>secret</script></p>')
    expect(editor.getHTML()).toBe('<p><em>HTML</em></p>')
  })

  it('supports Shift paste without converting Markdown or automatically linking its source', () => {
    const editor = engine()
    editor.view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, shiftKey: true, bubbles: true }))
    paste(editor, '# Título\n**original**\nhttps://example.com', '<h1>Título</h1>')
    editor.view.dom.dispatchEvent(new KeyboardEvent('keyup', { key: 'Shift', bubbles: true }))
    expect(editor.getHTML()).toBe('<p># Título</p><p>**original**</p><p>https://example.com</p>')
  })

  it('pastes CJK Markdown bold with fullwidth punctuation, quotes and percentages without literal stars', () => {
    const editor = engine()
    paste(editor, '**2. 智能体：**知识库\n\n请点击**“确认”**按钮，提升**20%**效率')
    expect(editor.getHTML()).toBe('<p><strong>2. 智能体：</strong>知识库</p><p>请点击<strong>“确认”</strong>按钮，提升<strong>20%</strong>效率</p>')
  })

  it('retains Tiptap URL-on-selection behavior', () => {
    const editor = engine('<p>documento</p>')
    editor.commands.selectAll()
    paste(editor, 'https://example.com')
    expect(editor.getHTML()).toBe('<p><a href="https://example.com">documento</a></p>')
  })
})
