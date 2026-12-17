import { i18n } from '@/i18n'
import { createRef, lazy, StrictMode, Suspense } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Editor } from '@tiptap/core'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import MailBodyEditor, { type MailBodyEditorHandle } from './mail-body-editor'
import { allowedMailLink, mailEditorOptions } from './mail-body-editor-schema'

const editors: Editor[] = []
beforeAll(() => {
  // jsdom has no layout. ProseMirror asks ranges for caret rectangles when
  // restoring focus or scrolling a selection after a formatting command.
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
  document.elementFromPoint = () => null
})
afterEach(() => {
  editors.splice(0).forEach((editor) => editor.destroy())
  void i18n.changeLanguage('pt-BR')
})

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

function key(editor: Editor, value: string, modifiers: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true, ...modifiers })
  editor.view.dom.dispatchEvent(event)
  return event
}

describe('mail editor schema and clipboard', () => {
  it('keeps only supported formatting and strips active content, attributes, styles and images on paste', () => {
    const editor = engine()
    editor.view.pasteHTML('<h1>Heading</h1><p style="color:red;font-weight:bold" onclick="alert(1)">Plain <b class="bad">bold</b><i>italic</i><u>underlined</u><del>deleted</del><img src="https://tracker.invalid" onerror="alert(1)"></p><script>secret()</script><style>body{display:none}</style><svg><text>SVG</text></svg><iframe>iframe</iframe><ol start="3" class="bad"><li>third</li></ol><p><a href="javascript:alert(1)">bad</a> <a href="https://example.com" target="_blank" rel="opener" title="bad">safe</a></p>', new Event('paste') as ClipboardEvent)
    const html = editor.getHTML()
    expect(html).toContain('<h1>Heading</h1><p>Plain <strong>bold</strong><em>italic</em><u>underlined</u><s>deleted</s></p>')
    expect(html).toContain('<ol start="3"><li><p>third</p></li></ol>')
    expect(html).toContain('<a href="https://example.com">safe</a>')
    expect(html).not.toMatch(/style=|onclick=|class=|target=|rel=|title=|javascript:|img|secret|SVG|iframe/)
    expect(Object.keys(editor.schema.nodes).sort()).toEqual(['blockquote', 'bulletList', 'codeBlock', 'doc', 'hardBreak', 'heading', 'horizontalRule', 'inlineImage', 'listItem', 'orderedList', 'paragraph', 'signatureBlock', 'sourceSignatureBlock', 'templateVariable', 'text'].sort())
  })

  it('explicitly pastes as plain text with separate paragraphs and no Markdown formatting', () => {
    const editor = engine()
    editor.view.pasteText('first\r\n\r\n**bold**\n_italic_\n- item\n> quote', new Event('paste') as ClipboardEvent)
    expect(editor.getHTML()).toBe('<p>first</p><p></p><p>**bold**</p><p>_italic_</p><p>- item</p><p>&gt; quote</p>')
  })

  it('preserves whitespace in pasted plain text', () => {
    const editor = engine()
    editor.view.pasteText('  A  B\tC\n  D', new Event('paste') as ClipboardEvent)
    expect(editor.getHTML()).toBe('<p>  A  B\tC</p><p>  D</p>')
  })

  it('automatically links typed and pasted URLs while rejecting other protocols', () => {
    const editor = engine()
    typeText(editor, 'https://example.com ')
    expect(editor.getHTML()).toContain('<a href="https://example.com">https://example.com</a>')
    editor.commands.setContent('<p></p>')
    const event = new Event('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'clipboardData', { value: { getData: (type: string) => type === 'text/plain' ? 'see https://example.com/path and mailto:hello@example.com' : '' } })
    editor.view.dom.dispatchEvent(event)
    expect(editor.getHTML()).toContain('<a href="https://example.com/path">https://example.com/path</a>')
    expect(editor.getHTML()).toContain('<a href="mailto:hello@example.com">hello@example.com</a>')
    for (const href of ['javascript:alert(1)', 'data:text/html,hi', 'ftp://example.com', '//example.com', 'file:///tmp/test', 'https:\n//example.com', 'https://']) {
      expect(allowedMailLink(href)).toBe(false)
      expect(editor.commands.setLink({ href })).toBe(false)
    }
  })

  it('supports Markdown emphasis, list and quote input rules, and nesting', () => {
    const editor = engine()
    typeText(editor, '**normal** ')
    expect(editor.getHTML()).toBe('<p><strong>normal</strong> </p>')
    for (const [text, tag] of [['- ', 'ul'], ['* ', 'ul'], ['1. ', 'ol'], ['> ', 'blockquote']]) {
      editor.commands.setContent('<p></p>')
      editor.commands.setTextSelection(1)
      typeText(editor, text)
      expect(editor.getHTML()).toContain(`<${tag}>`)
    }
    typeText(editor, '> ')
    expect(editor.getHTML()).toContain('<blockquote><blockquote>')
    editor.commands.setContent('<ul><li><p>one</p></li><li><p>two</p></li></ul>')
    editor.commands.setTextSelection(10)
    expect(editor.commands.sinkListItem('listItem')).toBe(true)
    expect(editor.getHTML()).toBe('<ul><li><p>one</p><ul><li><p>two</p></li></ul></li></ul>')
  })

  it('leaves Mod+Enter for sending, keeps Shift+Enter and treats Enter as a new paragraph', () => {
    const editor = engine('<p>body</p>')
    editor.commands.setTextSelection(5)
    expect(key(editor, 'Enter', { ctrlKey: true }).defaultPrevented).toBe(false)
    expect(key(editor, 'Enter', { metaKey: true }).defaultPrevented).toBe(false)
    expect(editor.getHTML()).toBe('<p>body</p>')
    expect(key(editor, 'Enter', { shiftKey: true }).defaultPrevented).toBe(true)
    expect(editor.getHTML()).toBe('<p>body<br></p>')
    key(editor, 'Enter')
    expect(editor.getHTML()).toBe('<p>body<br></p><p></p>')
  })

  it('does not inject a style element into the strict-CSP page', () => {
    engine()
    expect(document.querySelector('style[data-tiptap-style]')).toBeNull()
  })
})

function renderEditor(value = '<p>Hello</p>', readOnly = false) {
  const onChange = vi.fn()
  const editorRef = createRef<MailBodyEditorHandle>()
  const component = (html: string, locked: boolean) => <TooltipProvider><MailBodyEditor value={html} onChange={onChange} readOnly={locked} editorRef={editorRef} /></TooltipProvider>
  const view = render(component(value, readOnly))
  return { onChange, editorRef, unmount: view.unmount, rerender: (html: string, locked = readOnly) => view.rerender(component(html, locked)) }
}

describe('MailBodyEditor', () => {
  it('preserves whitespace on initial load, equivalent save acknowledgment, reopening and external reload', async () => {
    const text = '  A  B\tC'
    const initial = renderEditor(`<p>${text}</p>`)
    const body = await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    expect(body.textContent).toBe(text)
    expect(initial.onChange).not.toHaveBeenCalled()
    act(() => initial.editorRef.current?.setSelection({ from: 1, to: text.length + 1 }))
    await userEvent.click(screen.getByRole('button', { name: 'Negrito' }))
    const saved = `<p><strong>${text}</strong></p>`
    expect(initial.onChange).toHaveBeenLastCalledWith(saved)
    act(() => initial.editorRef.current?.setSelection({ from: 3, to: 3 }))
    initial.rerender(`<p><b>${text}</b></p>`)
    expect(initial.editorRef.current?.getSelection()).toEqual({ from: 3, to: 3 })
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeEnabled()
    expect(body.textContent).toBe(text)
    initial.unmount()
    const reopened = renderEditor(saved)
    expect((await screen.findByRole('textbox', { name: 'Corpo da mensagem' })).textContent).toBe(text)
    expect(reopened.onChange).not.toHaveBeenCalled()
    reopened.rerender('<p>  Updated  \ttext</p>')
    expect(screen.getByRole('textbox', { name: 'Corpo da mensagem' }).textContent).toBe('  Updated  \ttext')
  })

  it('mounts and focuses safely when lazily loaded under StrictMode', async () => {
    const LazyEditor = lazy(async () => ({ default: MailBodyEditor }))
    const onChange = vi.fn()
    const { rerender } = render(<StrictMode><TooltipProvider><Suspense fallback="Loading"><LazyEditor value="<p></p><blockquote><p>Original</p></blockquote>" onChange={onChange} /></Suspense></TooltipProvider></StrictMode>)
    const body = await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    await waitFor(() => expect(body).toHaveFocus())
    expect(window.getSelection()?.anchorOffset).toBe(0)
    expect(onChange).not.toHaveBeenCalled()
    rerender(<StrictMode><TooltipProvider><Suspense fallback="Loading"><LazyEditor value="<p>Locked</p>" onChange={onChange} readOnly /></Suspense></TooltipProvider></StrictMode>)
    expect(screen.getByRole('textbox', { name: 'Corpo da mensagem' })).toHaveAttribute('contenteditable', 'false')
  })

  it('keeps selection on toolbar formatting, updates pressed state, and supports undo/redo and clear formatting', async () => {
    const { onChange, editorRef } = renderEditor()
    await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    act(() => editorRef.current?.setSelection({ from: 1, to: 6 }))
    await userEvent.click(screen.getByRole('button', { name: 'Negrito' }))
    expect(onChange).toHaveBeenLastCalledWith('<p><strong>Hello</strong></p>')
    expect(screen.getByRole('button', { name: 'Negrito' })).toHaveAttribute('aria-pressed', 'true')
    expect(editorRef.current?.getSelection()).toEqual({ from: 1, to: 6 })
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(onChange).toHaveBeenLastCalledWith('<p>Hello</p>')
    await userEvent.click(screen.getByRole('button', { name: 'Refazer' }))
    expect(onChange).toHaveBeenLastCalledWith('<p><strong>Hello</strong></p>')
    await userEvent.click(screen.getByRole('button', { name: 'Limpar formatação' }))
    expect(onChange).toHaveBeenLastCalledWith('<p>Hello</p>')
  })

  it('does not emit initial content and preserves the caret for an equivalent saved HTML value', async () => {
    const { onChange, editorRef, rerender } = renderEditor('<p><b>Hello</b></p>')
    await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    expect(onChange).not.toHaveBeenCalled()
    act(() => editorRef.current?.setSelection({ from: 3, to: 3 }))
    rerender('<p><strong>Hello</strong></p>')
    expect(editorRef.current?.getSelection()).toEqual({ from: 3, to: 3 })
    expect(onChange).not.toHaveBeenCalled()
    rerender('<p>Reloaded</p>')
    expect(screen.getByRole('textbox', { name: 'Corpo da mensagem' })).toHaveTextContent('Reloaded')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('edits links with Mod+K, validates the protocol and removes links without navigation', async () => {
    const { onChange, editorRef } = renderEditor()
    const body = await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    act(() => editorRef.current?.setSelection({ from: 1, to: 6 }))
    fireEvent.keyDown(body, { key: 'k', ctrlKey: true })
    const address = screen.getByRole('textbox', { name: 'Endereço do link' })
    expect(address).toHaveFocus()
    await userEvent.type(address, 'javascript:alert(1)')
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Digite um endereço http, https ou mailto.')
    expect(onChange).not.toHaveBeenCalled()
    await userEvent.clear(address)
    await userEvent.type(address, 'https://example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar' }))
    expect(onChange).toHaveBeenLastCalledWith('<p><a href="https://example.com">Hello</a></p>')
    const open = vi.spyOn(window, 'open')
    await userEvent.click(within(body).getByRole('link', { name: 'Hello' }))
    expect(open).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox', { name: 'Endereço do link' })).toHaveValue('https://example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Remover link' }))
    expect(onChange).toHaveBeenLastCalledWith('<p>Hello</p>')
  })

  it('keeps locked drafts read-only including toolbar, shortcuts, link clicks and an already-open popup', async () => {
    const value = '<p><a href="https://example.com">Hello</a></p>'
    const { onChange, rerender } = renderEditor(value)
    const body = await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    fireEvent.keyDown(body, { key: 'k', ctrlKey: true })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    rerender(value, true)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(body).toHaveAttribute('contenteditable', 'false')
    expect(body).toHaveAttribute('aria-readonly', 'true')
    expect(screen.getByRole('button', { name: 'Negrito' })).toBeDisabled()
    fireEvent.keyDown(body, { key: 'k', ctrlKey: true })
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    within(body).getByRole('link').dispatchEvent(click)
    expect(click.defaultPrevented).toBe(true)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('does not apply a link during IME composition or forward the send shortcut from its input', async () => {
    const { onChange, editorRef } = renderEditor()
    await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    act(() => editorRef.current?.setSelection({ from: 1, to: 6 }))
    await userEvent.click(screen.getByRole('button', { name: 'Link' }))
    const address = screen.getByRole('textbox', { name: 'Endereço do link' })
    await userEvent.type(address, 'https://example.com')
    const send = vi.fn()
    document.addEventListener('keydown', send)
    try {
      fireEvent.keyDown(address, { key: 'Enter', ctrlKey: true })
      fireEvent.keyDown(address, { key: 'Enter', metaKey: true })
      fireEvent.compositionStart(address)
      fireEvent.keyDown(address, { key: 'Enter', isComposing: true, keyCode: 229 })
      fireEvent.submit(address.closest('form')!)
      expect(onChange).not.toHaveBeenCalled()
      expect(send).not.toHaveBeenCalled()
      fireEvent.compositionEnd(address)
      await userEvent.click(screen.getByRole('button', { name: 'Aplicar' }))
      expect(onChange).toHaveBeenLastCalledWith('<p><a href="https://example.com">Hello</a></p>')
    } finally {
      document.removeEventListener('keydown', send)
    }
  })

  it('closes a stale link range when a conflict reload replaces the body', async () => {
    const { editorRef, rerender, onChange } = renderEditor()
    await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    act(() => editorRef.current?.setSelection({ from: 1, to: 6 }))
    await userEvent.click(screen.getByRole('button', { name: 'Link' }))
    expect(screen.getByRole('dialog', { name: 'Editar link' })).toBeInTheDocument()
    rerender('<p>x</p>')
    expect(screen.queryByRole('dialog', { name: 'Editar link' })).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Corpo da mensagem' })).toHaveTextContent('x')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('changes toolbar and accessible text while preserving the body, selection and undo history', async () => {
    const { editorRef, onChange } = renderEditor()
    const body = await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    act(() => editorRef.current?.setSelection({ from: 1, to: 6 }))
    await userEvent.click(screen.getByRole('button', { name: 'Negrito' }))
    const html = body.innerHTML
    const selection = editorRef.current?.getSelection()
    onChange.mockClear()
    await act(async () => { await i18n.changeLanguage('en') })
    expect(screen.getByRole('textbox', { name: 'Message body' })).toBe(body)
    expect(body.innerHTML).toBe(html)
    expect(editorRef.current?.getSelection()).toEqual(selection)
    expect(screen.getByRole('button', { name: 'Undo' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Bold' })).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('keeps undo for equivalent save acknowledgments but drops local history after a conflict reload', async () => {
    const { editorRef, rerender, onChange } = renderEditor()
    const body = await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    act(() => editorRef.current?.setSelection({ from: 1, to: 6 }))
    await userEvent.click(screen.getByRole('button', { name: 'Negrito' }))
    rerender('<p><b>Hello</b></p>')
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeEnabled()
    expect(editorRef.current?.getSelection()).toEqual({ from: 1, to: 6 })
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(onChange).toHaveBeenLastCalledWith('<p>Hello</p>')
    await userEvent.click(screen.getByRole('button', { name: 'Itálico' }))
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeEnabled()
    onChange.mockClear()
    rerender('<p>Remote version</p>')
    expect(editorRef.current?.getSelection()).toEqual({ from: 1, to: 1 })
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Refazer' })).toBeDisabled()
    fireEvent.keyDown(body, { key: 'z', ctrlKey: true })
    expect(body).toHaveTextContent('Remote version')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('provides a keyboard-operable more menu and Escape restores the editor', async () => {
    const { onChange, editorRef } = renderEditor()
    const body = await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    act(() => editorRef.current?.setSelection({ from: 1, to: 6 }))
    await userEvent.click(screen.getByRole('button', { name: 'Mais formatação' }))
    const menu = screen.getByRole('menu', { name: 'Mais formatação da mensagem' })
    act(() => within(menu).getByRole('menuitem', { name: 'Alinhar à esquerda' }).focus())
    await userEvent.keyboard('{ArrowRight}{Enter}')
    expect(onChange).toHaveBeenLastCalledWith('<p data-align="center">Hello</p>')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Mais formatação' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    await waitFor(() => expect(body).toHaveFocus())
  })

  it('changes paragraph styles and alignment while clear formatting preserves the heading', async () => {
    const { onChange, editorRef } = renderEditor()
    const body = await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    act(() => editorRef.current?.setSelection({ from: 1, to: 6 }))
    await userEvent.click(screen.getByRole('button', { name: 'Estilo de parágrafo: Corpo da mensagem' }))
    expect(screen.getByRole('menuitemradio', { name: 'Corpo da mensagem' })).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(onChange).toHaveBeenLastCalledWith('<h2>Hello</h2>')
    expect(screen.getByRole('button', { name: 'Estilo de parágrafo: Título 2' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Centralizar' }))
    expect(onChange).toHaveBeenLastCalledWith('<h2 data-align="center">Hello</h2>')
    expect(screen.getByRole('button', { name: 'Centralizar' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Negrito' }))
    await userEvent.click(screen.getByRole('button', { name: 'Limpar formatação' }))
    expect(onChange).toHaveBeenLastCalledWith('<h2>Hello</h2>')
    expect(body).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: 'Estilo de parágrafo: Título 2' }))
    await userEvent.keyboard('{Home}{Enter}')
    expect(onChange).toHaveBeenLastCalledWith('<p>Hello</p>')
  })

  it('operates palettes by keyboard, combines colors and restores the exact editor selection', async () => {
    const { onChange, editorRef } = renderEditor()
    const body = await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    const range = { from: 2, to: 5 }
    act(() => editorRef.current?.setSelection(range))
    await userEvent.click(screen.getByRole('button', { name: 'Cor do texto' }))
    expect(screen.getByRole('menuitemradio', { name: 'Automático' })).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{Enter}')
    expect(onChange).toHaveBeenLastCalledWith('<p>H<span data-color="red">ell</span>o</p>')
    expect(body).toHaveFocus()
    expect(editorRef.current?.getSelection()).toEqual(range)
    await userEvent.click(screen.getByRole('button', { name: 'Cor do texto' }))
    expect(screen.getByRole('menuitemradio', { name: 'Vermelho' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('menuitemradio', { name: 'Vermelho' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(editorRef.current?.getSelection()).toEqual(range)
    await userEvent.click(screen.getByRole('button', { name: 'Realce' }))
    await userEvent.keyboard('{ArrowDown}{Enter}')
    expect(body.querySelector('mark')).toHaveAttribute('data-highlight', 'yellow')
    expect(body.querySelector('span[data-color="red"]')).toHaveTextContent('ell')
    expect(body.querySelector('[style]')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Realce' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Nenhum' }))
    expect(body.querySelector('mark')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Cor do texto' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Automático' }))
    expect(onChange).toHaveBeenLastCalledWith('<p>Hello</p>')
  })

  it('discards stale palette ranges on reload and makes new controls read-only with the draft', async () => {
    const { editorRef, rerender, onChange } = renderEditor()
    await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    act(() => editorRef.current?.setSelection({ from: 1, to: 6 }))
    await userEvent.click(screen.getByRole('button', { name: 'Cor do texto' }))
    rerender('<h3 data-align="right"><span data-color="blue">Remote</span></h3>')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Estilo de parágrafo: Título 3' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Alinhar à direita' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Realce' }))
    rerender('<h3 data-align="right"><span data-color="blue">Remote</span></h3>', true)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    for (const name of ['Estilo de parágrafo: Título 3', 'Cor do texto', 'Realce', 'Alinhar à esquerda', 'Centralizar', 'Alinhar à direita']) {
      expect(screen.getByRole('button', { name })).toBeDisabled()
    }
    expect(onChange).not.toHaveBeenCalled()
  })

  it('does not forward send shortcuts or composing Enter from a palette', async () => {
    const { onChange } = renderEditor()
    await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    await userEvent.click(screen.getByRole('button', { name: 'Cor do texto' }))
    const selected = screen.getByRole('menuitemradio', { name: 'Automático' })
    const send = vi.fn()
    document.addEventListener('keydown', send)
    try {
      fireEvent.keyDown(selected, { key: 'Enter', ctrlKey: true })
      fireEvent.keyDown(selected, { key: 'Enter', metaKey: true })
      fireEvent.keyDown(selected, { key: 'Enter', isComposing: true, keyCode: 229 })
      expect(send).not.toHaveBeenCalled()
      expect(onChange).not.toHaveBeenCalled()
      expect(screen.getByRole('menu', { name: 'Cor do texto' })).toBeInTheDocument()
    } finally {
      document.removeEventListener('keydown', send)
    }
  })


  it('keeps pending bold, color and highlight when formatting an empty heading before typing', async () => {
    const { editorRef } = renderEditor('<p></p>')
    const body = await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    act(() => editorRef.current?.setSelection({ from: 1, to: 1 }))
    await userEvent.click(screen.getByRole('button', { name: 'Negrito' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cor do texto' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Vermelho' }))
    expect(screen.getByRole('button', { name: 'Negrito' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Realce' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Amarelo' }))
    expect(body).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: 'Estilo de parágrafo: Corpo da mensagem' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Título 2' }))
    await userEvent.click(screen.getByRole('button', { name: 'Centralizar' }))
    // Tiptap exposes its editor on the mounted DOM element. Dispatch the same
    // text-input transaction as the schema tests; jsdom has no native editing.
    act(() => typeText((body as HTMLElement & { editor: Editor }).editor, 'Text'))
    expect(body.querySelector('h2')).toHaveAttribute('data-align', 'center')
    expect(body.querySelector('strong')).toHaveTextContent('Text')
    expect(body.querySelector('[data-color="red"]')).toHaveTextContent('Text')
    expect(body.querySelector('[data-highlight="yellow"]')).toHaveTextContent('Text')
    await userEvent.click(screen.getByRole('button', { name: 'Limpar formatação' }))
    act(() => typeText((body as HTMLElement & { editor: Editor }).editor, ' plain'))
    expect(body.querySelector('h2')).not.toHaveAttribute('data-align')
    expect(body.querySelector('h2')?.lastChild?.nodeType).toBe(Node.TEXT_NODE)
    expect(body.querySelector('h2')?.lastChild?.textContent).toBe(' plain')
    expect(body.querySelector('strong')).toHaveTextContent('Text')
  })

  it('applies font family and font size, handles mixed selections, and clears them cleanly', async () => {
    const { onChange, editorRef } = renderEditor('<p>Hello World</p>')
    const body = await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    const first = { from: 1, to: 6 }
    act(() => editorRef.current?.setSelection(first))

    await userEvent.click(screen.getByRole('button', { name: 'Fonte: Padrão' }))
    expect(screen.getByRole('menuitemradio', { name: 'Padrão' })).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(onChange).toHaveBeenLastCalledWith('<p><span data-font="serif">Hello</span> World</p>')
    expect(body).toHaveFocus()
    expect(editorRef.current?.getSelection()).toEqual(first)
    expect(screen.getByRole('button', { name: 'Fonte: Com serifa' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Tamanho da fonte: Padrão' }))
    expect(screen.getByRole('menuitemradio', { name: 'Padrão' })).toHaveFocus()
    await userEvent.click(screen.getByRole('menuitemradio', { name: '20px' }))
    expect(body.querySelector('span[data-font="serif"]')).not.toBeNull()
    expect(body.querySelector('span[data-size="20"]')).toHaveTextContent('Hello')
    expect(body.querySelector('[style]')).toBeNull()
    expect(screen.getByRole('button', { name: 'Tamanho da fonte: 20px' })).toBeInTheDocument()

    // Selecting across formatted and default text reports mixed state with nothing checked.
    act(() => editorRef.current?.setSelection({ from: 1, to: 12 }))
    expect(screen.getByRole('button', { name: 'Fonte: Fontes mistas' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tamanho da fonte: Tamanhos mistos' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tamanho da fonte: Tamanhos mistos' }))
    expect(screen.queryByRole('menuitemradio', { checked: true })).not.toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(body).toHaveFocus()

    await userEvent.click(screen.getByRole('button', { name: 'Limpar formatação' }))
    expect(onChange).toHaveBeenLastCalledWith('<p>Hello World</p>')
    expect(screen.getByRole('button', { name: 'Fonte: Padrão' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tamanho da fonte: Padrão' })).toBeInTheDocument()
  })

  it('keeps pending font and size on an empty caret and clears them via clear formatting', async () => {
    const { editorRef } = renderEditor('<p></p>')
    const body = await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    act(() => editorRef.current?.setSelection({ from: 1, to: 1 }))

    await userEvent.click(screen.getByRole('button', { name: 'Fonte: Padrão' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Monoespaçada' }))
    await userEvent.click(screen.getByRole('button', { name: 'Tamanho da fonte: Padrão' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: '18px' }))
    act(() => typeText((body as HTMLElement & { editor: Editor }).editor, 'Code'))
    expect(body.querySelector('span[data-font="mono"]')).toHaveTextContent('Code')
    expect(body.querySelector('span[data-size="18"]')).toHaveTextContent('Code')

    await userEvent.click(screen.getByRole('button', { name: 'Limpar formatação' }))
    act(() => typeText((body as HTMLElement & { editor: Editor }).editor, ' plain'))
    expect(body.querySelector('p')?.lastChild?.nodeType).toBe(Node.TEXT_NODE)
    expect(body.querySelector('p')?.lastChild?.textContent).toBe(' plain')
  })

  it('supports inline code, attribute-free code blocks, dividers, and list indent/outdent', async () => {
    const { onChange, editorRef } = renderEditor('<p>run test</p>')
    const body = await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    const editor = (body as HTMLElement & { editor: Editor }).editor

    // Inline code via toolbar, and Mod+Alt+C must stay untouched for the composer Cc shortcut.
    act(() => editorRef.current?.setSelection({ from: 1, to: 9 }))
    expect(key(editor, 'c', { ctrlKey: true, altKey: true }).defaultPrevented).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'Código em linha' }))
    expect(onChange).toHaveBeenLastCalledWith('<p><code>run test</code></p>')
    expect(screen.getByRole('button', { name: 'Código em linha' })).toHaveAttribute('aria-pressed', 'true')

    // Code block toggle produces clean <pre><code> without language classes.
    await userEvent.click(screen.getByRole('button', { name: 'Bloco de código' }))
    expect(onChange).toHaveBeenLastCalledWith('<pre><code>run test</code></pre>')
    expect(body.querySelector('pre code')?.attributes.length).toBe(0)
    await userEvent.click(screen.getByRole('button', { name: 'Bloco de código' }))
    expect(onChange).toHaveBeenLastCalledWith('<p>run test</p>')

    // Horizontal rule insertion.
    await userEvent.click(screen.getByRole('button', { name: 'Divisor' }))
    expect(body.querySelector('hr')).not.toBeNull()

    // Tab outside a list never traps keyboard navigation; inside a list it nests and Shift+Tab lifts.
    // On an unindented plain paragraph, Increase indent is enabled (for block indent) while Decrease indent stays disabled.
    act(() => {
      editor.commands.setContent('<ul><li><p>one</p></li><li><p>two</p></li></ul><p>plain</p>')
      editor.commands.setTextSelection(editor.state.doc.content.size - 2)
    })
    expect(key(editor, 'Tab').defaultPrevented).toBe(false)
    expect(screen.getByRole('button', { name: 'Aumentar recuo' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Diminuir recuo' })).toBeDisabled()

    // On the first item of a list, sinking is unavailable while lifting out of the list remains available.
    act(() => editor.commands.setTextSelection(3))
    expect(screen.getByRole('button', { name: 'Aumentar recuo' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Diminuir recuo' })).toBeEnabled()

    act(() => editor.commands.setTextSelection(10))
    expect(screen.getByRole('button', { name: 'Aumentar recuo' })).toBeEnabled()
    expect(key(editor, 'Tab').defaultPrevented).toBe(true)
    expect(editor.getHTML()).toContain('<ul><li><p>one</p><ul><li><p>two</p></li></ul></li></ul>')
    expect(key(editor, 'Tab', { shiftKey: true }).defaultPrevented).toBe(true)
    expect(editor.getHTML()).toContain('<ul><li><p>one</p></li><li><p>two</p></li></ul>')

    await userEvent.click(screen.getByRole('button', { name: 'Aumentar recuo' }))
    expect(editor.getHTML()).toContain('<ul><li><p>one</p><ul><li><p>two</p></li></ul></li></ul>')
    await userEvent.click(screen.getByRole('button', { name: 'Diminuir recuo' }))
    expect(editor.getHTML()).toContain('<ul><li><p>one</p></li><li><p>two</p></li></ul>')

    // Code block keyboard ergonomics: ArrowUp inserts paragraph above a leading code block,
    // ArrowDown exits after the last code block, and Mod+E toggles inline code.
    act(() => {
      editor.commands.setContent('<pre><code>abc</code></pre>')
      editor.commands.setTextSelection(1)
    })
    expect(key(editor, 'ArrowUp').defaultPrevented).toBe(true)
    expect(editor.getHTML()).toBe('<p></p><pre><code>abc</code></pre>')
    act(() => editor.commands.setTextSelection(editor.state.doc.content.size - 1))
    expect(key(editor, 'ArrowDown').defaultPrevented).toBe(true)
    expect(editor.getHTML()).toBe('<p></p><pre><code>abc</code></pre><p></p>')
    act(() => {
      editor.commands.setContent('<p>inline</p>')
      editor.commands.setTextSelection({ from: 1, to: 7 })
    })
    expect(key(editor, 'e', { ctrlKey: true }).defaultPrevented).toBe(true)
    expect(editor.getHTML()).toBe('<p><code>inline</code></p>')
  })

  it('supports paragraph and heading block indentation via toolbar, shortcuts, Backspace, clear formatting, and list conversion', async () => {
    renderEditor('<p>First</p><h2>Heading</h2>')
    const body = await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    const editor = (body as HTMLElement & { editor: Editor }).editor

    // Indent paragraph up to max 6 levels via toolbar, then outdent back to 0.
    act(() => editor.commands.setTextSelection(2))
    expect(screen.getByRole('button', { name: 'Diminuir recuo' })).toBeDisabled()
    for (let level = 1; level <= 6; level++) {
      await userEvent.click(screen.getByRole('button', { name: 'Aumentar recuo' }))
      expect(body.querySelector('p')).toHaveAttribute('data-indent', String(level))
    }
    expect(screen.getByRole('button', { name: 'Aumentar recuo' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Diminuir recuo' })).toBeEnabled()

    await userEvent.click(screen.getByRole('button', { name: 'Diminuir recuo' }))
    expect(body.querySelector('p')).toHaveAttribute('data-indent', '5')

    // Mod+] / Mod+[ indent and outdent headings too.
    act(() => editor.commands.setTextSelection(10))
    expect(key(editor, ']', { ctrlKey: true }).defaultPrevented).toBe(true)
    expect(body.querySelector('h2')).toHaveAttribute('data-indent', '1')
    expect(key(editor, '[', { ctrlKey: true }).defaultPrevented).toBe(true)
    expect(body.querySelector('h2')).not.toHaveAttribute('data-indent')

    // Backspace at offset 0 of an indented paragraph decreases indent by 1 level.
    act(() => {
      editor.commands.setContent('<p data-indent="2">Alpha</p>')
      editor.commands.setTextSelection(1)
    })
    expect(key(editor, 'Backspace').defaultPrevented).toBe(true)
    expect(editor.getHTML()).toBe('<p data-indent="1">Alpha</p>')
    expect(key(editor, 'Backspace').defaultPrevented).toBe(true)
    expect(editor.getHTML()).toBe('<p>Alpha</p>')

    // Clear formatting resets data-indent alongside data-align and marks.
    act(() => {
      editor.commands.setContent('<p data-align="center" data-indent="3"><strong>Styled</strong></p>')
      editor.commands.selectAll()
    })
    await userEvent.click(screen.getByRole('button', { name: 'Limpar formatação' }))
    expect(editor.getHTML()).toBe('<p>Styled</p>')

    // Converting an indented paragraph into a list strips data-indent from the inner paragraph.
    act(() => {
      editor.commands.setContent('<p data-indent="2">Item</p>')
      editor.commands.setTextSelection(2)
    })
    await userEvent.click(screen.getByRole('button', { name: 'Lista com marcadores' }))
    expect(editor.getHTML()).toBe('<ul><li><p>Item</p></li></ul>')
  })

  it('toggles a first-line indent on paragraphs only, and clears it with Backspace or clear formatting', async () => {
    renderEditor('<p>First</p><h2>Heading</h2>')
    const body = await screen.findByRole('textbox', { name: 'Corpo da mensagem' })
    const editor = (body as HTMLElement & { editor: Editor }).editor

    act(() => editor.commands.setTextSelection(2))
    const toggle = screen.getByRole('button', { name: 'Recuo da primeira linha' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(toggle)
    expect(body.querySelector('p')).toHaveAttribute('data-first-indent', '1')
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(toggle)
    expect(body.querySelector('p')).not.toHaveAttribute('data-first-indent')

    // A heading takes no first-line indent.
    act(() => editor.commands.setTextSelection(10))
    expect(screen.getByRole('button', { name: 'Recuo da primeira linha' })).toBeDisabled()

    // Backspace at offset 0 removes the first-line indent before the block indent.
    act(() => {
      editor.commands.setContent('<p data-first-indent="1" data-indent="1">Alpha</p>')
      editor.commands.setTextSelection(1)
    })
    expect(key(editor, 'Backspace').defaultPrevented).toBe(true)
    expect(editor.getHTML()).toBe('<p data-indent="1">Alpha</p>')
    expect(key(editor, 'Backspace').defaultPrevented).toBe(true)
    expect(editor.getHTML()).toBe('<p>Alpha</p>')

    // Clear formatting resets it alongside the other block attributes.
    act(() => {
      editor.commands.setContent('<p data-first-indent="1"><strong>Styled</strong></p>')
      editor.commands.selectAll()
    })
    await userEvent.click(screen.getByRole('button', { name: 'Limpar formatação' }))
    expect(editor.getHTML()).toBe('<p>Styled</p>')
  })

})
