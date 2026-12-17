import { afterEach, describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import { filterClipboardHtml, mailEditorOptions } from './mail-body-editor-schema'
import { hasVariable } from './ai/compose-ai'
import type { ActiveVariable, VariableHost } from './template-variable-node'
import { cleanFallback, pendingVariableCount, subjectForDisplay, subjectForStorage, templatePreviewText } from './template-variables'

const editors: Editor[] = []
afterEach(() => { editors.splice(0).forEach((editor) => editor.destroy()) })

function editor(content: string, host: VariableHost | null = null) {
  const made = new Editor({ ...mailEditorOptions(null, host), content })
  editors.push(made)
  return made
}

describe('template variables', () => {
  it('keeps known variables with their fallback and drops unknown ones', () => {
    const html = editor('<p>Hi <span data-unificamail-var="recipientName" data-fallback="Prezados">x</span><span data-unificamail-var="evil">y</span></p>').getHTML()
    expect(html).toContain('data-unificamail-var="recipientName"')
    expect(html).toContain('data-fallback="Prezados"')
    expect(html).toContain('>Nome do destinatário<')
    expect(html).not.toContain('evil')
  })

  it('inserts, sets fallbacks, and fills in a chip as plain text', () => {
    const made = editor('<p>Hi </p>', { mode: 'template', onActivate: () => undefined })
    made.chain().focus('end').insertTemplateVariable('today').run()
    let pos = -1
    made.state.doc.descendants((node, at) => { if (node.type.name === 'templateVariable') pos = at })
    made.commands.setVariableFallback(pos, '  hoje\n ')
    expect(made.getHTML()).toContain('data-fallback="hoje"')
    made.commands.fillTemplateVariable(pos, 'Segunda-feira')
    expect(made.getHTML()).toBe('<p>Hi Segunda-feira</p>')
  })

  it('Tab walks to the next chip waiting in a draft and reports it', () => {
    const picked: (ActiveVariable | null)[] = []
    const made = editor('<p><span data-unificamail-var="recipientName">a</span> and <span data-unificamail-var="recipientEmail">b</span></p>', { mode: 'draft', onActivate: (active) => picked.push(active) })
    made.commands.setTextSelection(0)
    expect(made.commands.selectNextTemplateVariable()).toBe(true)
    expect(picked.at(-1)?.key).toBe('recipientName')
    expect(made.commands.selectNextTemplateVariable()).toBe(true)
    expect(picked.at(-1)?.key).toBe('recipientEmail')
    // Past the last chip Tab is the browser's again.
    expect(made.commands.selectNextTemplateVariable()).toBe(false)
    expect(picked).toHaveLength(2)
  })

  it('keeps a filled value as text with its key, not as a chip', () => {
    const html = editor('<p><span data-unificamail-var="recipientName" data-unificamail-value="Alex" data-fallback="Prezados">Alex</span>, olá</p>').getHTML()
    expect(html).toContain('data-unificamail-var="recipientName"')
    expect(html).toContain('data-unificamail-value="Alex"')
    expect(html).toContain('data-fallback="Prezados"')
    expect(html).not.toContain('data-mode="draft"')
    // Editable text, so typing inside it produces a different value the core then treats as the user's.
    const made = editor('<p><span data-unificamail-var="recipientName" data-unificamail-value="Alex">Alex</span></p>')
    made.commands.setTextSelection(2)
    made.view.dispatch(made.state.tr.insertText('A'))
    expect(made.getHTML()).toContain('data-unificamail-value="Alex"')
  })

  it('keeps a filled value as text and its highlight as a mark', () => {
    const html = editor('<p><span data-unificamail-filled="">Alex</span>, olá</p>').getHTML()
    expect(html).toBe('<p><span data-unificamail-filled="" class="mail-filled-variable">Alex</span>, olá</p>')
  })

  it('shows subjects in words and stores them as keys', () => {
    expect(subjectForDisplay('{{today}} relatório {{recipientName}}')).toBe('{Data de hoje} relatório {{recipientName}}')
    expect(subjectForStorage('{Data de hoje} relatório {Meu nome} {outro}')).toBe('{{today}} relatório {{myName}} {outro}')
  })

  it('previews variables as names and counts the ones still waiting outside quotes', () => {
    expect(templatePreviewText('<p><span data-unificamail-var="recipientName">x</span>Olá</p><p>Segunda linha</p>')).toBe('[Nome do destinatário]Olá Segunda linha')
    const draft = '<p><span data-unificamail-var="recipientName">x</span></p><div data-unificamail-signature=""><p><span data-unificamail-var="myName">y</span></p></div><blockquote><span data-unificamail-var="today">z</span></blockquote>'
    expect(pendingVariableCount(draft)).toBe(1)
    // A filled value is not waiting for anything.
    expect(pendingVariableCount('<p><span data-unificamail-var="recipientName" data-unificamail-value="Alex">Alex</span><span data-unificamail-var="recipientEmail">E-mail do destinatário</span></p>')).toBe(1)
    expect(cleanFallback('a'.repeat(200)).length).toBe(100)
  })

  it('keeps a copied chip a chip, and only for known variables', () => {
    const pasted = filterClipboardHtml('<p><span data-unificamail-var="recipientName" data-fallback="Prezados" style="color:red" onclick="x()">x</span><span data-unificamail-var="evil">y</span></p>')
    expect(pasted).toBe('<p><span data-unificamail-var="recipientName" data-fallback="Prezados">x</span><span>y</span></p>')
  })

  it('tells the AI rewrite a range holds a variable', () => {
    const made = editor('<p>Hi <span data-unificamail-var="recipientName">x</span>!</p><p>Plain</p>')
    expect(hasVariable(made.state.doc, { from: 0, to: 8 })).toBe(true)
    expect(hasVariable(made.state.doc, { from: 8, to: made.state.doc.content.size })).toBe(false)
  })
})
