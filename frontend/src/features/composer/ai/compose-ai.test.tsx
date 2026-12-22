import { act, fireEvent, render, screen, waitFor, within } from '@/test/render'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { MailBodyEditorHandle } from '../mail-body-editor'
import { testClient } from '@/features/accounts/test-fixtures'
import type { ComposeTask, Draft, DraftKind, RunSnapshot } from '@/generated/accounts'
import { mockDraftBody } from '@/lib/mock-draft-body'
import { exampleAccount } from '@/features/accounts/test-fixtures'
import { MailBodyEditor } from './test-harness'

vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => true, convertFileSrc: () => 'unificamail-body://localhost/' }))

beforeAll(() => {
  Range.prototype.getBoundingClientRect = () => new DOMRect()
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList
})

const snapshot = (over: Partial<RunSnapshot> = {}): RunSnapshot => ({
  runId: 'r1', kind: 'composeAssist', state: 'running', text: '', tools: [], reasoning: [], toolsAvailable: false,
  error: null, finishedReason: null, completedAt: null, seq: 1, conversationId: null, pending: null, ...over,
})

function draft(bodyHtml: string, kind: DraftKind = 'new'): Draft {
  return {
    id: 'd', accountId: 'a', senderAddress: null, kind, origin: 'user', sourceEmailId: null, to: [], cc: [], bcc: [], subject: '',
    ...mockDraftBody(bodyHtml), inReplyTo: null, references: null, templateId: null, untouchedFingerprint: null,
    createdAt: 't', updatedAt: 't', revision: 1, attachments: [],
  }
}

async function setup({ bodyHtml = '<p></p>', kind = 'new' as DraftKind, usable = true } = {}) {
  const client = testClient([exampleAccount()])
  client.composeAssistState.mockResolvedValue({ usable, consented: true, service: 'OpenAI' })
  let send: (event: unknown) => void = () => undefined
  client.onAssistantEvent.mockImplementation((listener) => { send = listener as never; return () => undefined })
  const started: ComposeTask[] = []
  let pendingStart: Promise<RunSnapshot> | null = null
  client.composeAssistStart.mockImplementation((_draftId, task) => {
    started.push(task)
    pendingStart = Promise.resolve(snapshot())
    return pendingStart
  })
  const handle: { current: MailBodyEditorHandle | null } = { current: null }
  const view = render(<MailBodyEditor client={client} draft={draft(bodyHtml, kind)} handleRef={handle} />)
  /** Like the host: the run is under way before its events arrive. */
  const emit = async (...kinds: { runId: string; seq: number; kind: unknown }[]) => {
    await waitFor(() => expect(client.composeAssistStart).toHaveBeenCalled())
    await act(async () => {
      await pendingStart
      for (const kind of kinds) send(kind)
    })
  }
  const body = await screen.findByRole('textbox', { name: 'Corpo da mensagem' }, { timeout: 5000 })
  if (usable) await screen.findByRole('button', { name: 'Escrita com IA' }, { timeout: 5000 })
  return { client, started, emit, body, view, handle }
}
const text = (delta: string, seq = 2) => ({ runId: 'r1', seq, kind: { type: 'text', delta } })
const done = (reason = 'stop') => ({ runId: 'r1', seq: 3, kind: { type: 'finished', reason } })
const completed = { runId: 'r1', seq: 4, kind: { type: 'state', state: 'completed' } }
/** The card as it is now: its DOM changes as the run moves between states. */
const cardRegion = () => screen.getByRole('region', { name: /Redigir|Reescrever|Revisar|Escrita com IA/ })
describe('writing help', () => {
  it('offers nothing when the assistant cannot help', async () => {
    await setup({ usable: false })
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Escrita com IA' })).not.toBeInTheDocument())
  })

  it('drafts from the empty body with Cmd/Ctrl+J and takes the answer in one undoable step', async () => {
    const { client, started, emit, body } = await setup()
    fireEvent.click(body)
    await waitFor(() => expect(screen.getByRole('button', { name: /Redigir com IA/ })).toBeInTheDocument())
    fireEvent.keyDown(body, { code: 'KeyJ', key: 'j', metaKey: true })
    const prompt = await screen.findByRole('textbox', { name: 'O que escrever' })
    fireEvent.change(prompt, { target: { value: 'Recusar educadamente e sugerir a próxima semana' } })
    fireEvent.submit(prompt.closest('form')!)
    await waitFor(() => expect(started).toEqual([{ type: 'draft', instruction: 'Recusar educadamente e sugerir a próxima semana' }]))
    expect(client.composeAssistStart).toHaveBeenCalledWith('d', { type: 'draft', instruction: 'Recusar educadamente e sugerir a próxima semana' })
    await screen.findByRole('region', { name: 'Redigir' })
    await emit(text('Olá, '), text('vamos marcar na próxima semana.', 3), { ...done(), seq: 4 }, { ...completed, seq: 5 })
    await waitFor(() => expect(cardRegion()).toHaveTextContent('vamos marcar na próxima semana.'))
    fireEvent.keyDown(cardRegion(), { key: 'Enter' })
    await waitFor(() => expect(body).toHaveTextContent('vamos marcar na próxima semana.'))
    expect(screen.queryByRole('region', { name: 'Redigir' })).not.toBeInTheDocument()
  })

  it('opens the selection menu over the text with Cmd/Ctrl+J', async () => {
    const { body, handle } = await setup({ bodyHtml: '<p>Este ano talvez não dê</p><p>Mantido como está</p>' })
    await act(async () => { handle.current?.setSelection({ from: 1, to: 23 }) })
    fireEvent.keyDown(body, { code: 'KeyJ', key: 'j', metaKey: true })
    const bubble = await screen.findByRole('toolbar', { name: 'Ferramentas de escrita com IA' })
    expect(within(bubble).getByRole('button', { name: /Reescrever/ })).toBeInTheDocument()
    expect(within(bubble).getByRole('button', { name: 'Revisar' })).toBeInTheDocument()
  })

  it('rewrites the selection and only the answer replaces it', async () => {
    const { started, emit, body, handle } = await setup({ bodyHtml: '<p>Este ano talvez não dê</p><p>Mantido como está</p>' })
    // The same window the selection menu opens: its items are covered by the toolbar menu here.
    await act(async () => { handle.current?.setSelection({ from: 1, to: 23 }) })
    fireEvent.click(screen.getByRole('button', { name: 'Escrita com IA' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Mais formal' }))
    await waitFor(() => expect(started).toEqual([{ type: 'rewrite', text: 'Este ano talvez não dê', style: { type: 'formal' } }]))
    await screen.findByRole('region', { name: 'Reescrever · Mais formal' })
    await emit(text('Este ano receio que seja inviável'), done(), completed)
    await waitFor(() => expect(cardRegion()).toHaveTextContent('Este ano receio que seja inviável'))
    // The text being rewritten is dimmed while the card is open.
    await waitFor(() => expect(body.querySelector('.mail-ai-source')).toHaveTextContent('Este ano talvez não dê'))
    fireEvent.click(within(cardRegion()).getByRole('button', { name: /Aceitar/ }))
    await waitFor(() => expect(body.querySelectorAll('p')[0]).toHaveTextContent('Este ano receio que seja inviável'))
    expect(body.querySelectorAll('p')[1]).toHaveTextContent('Mantido como está')
    expect(body.querySelector('.mail-ai-source')).toBeNull()
  })

  it('a proofread shows its changes and sends nothing with them', async () => {
    const { started, emit, body } = await setup({ bodyHtml: '<p>teh meeting</p>' })
    fireEvent.click(screen.getByRole('button', { name: 'Escrita com IA' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Revisar' }))
    await waitFor(() => expect(started).toEqual([{ type: 'proofread', text: 'teh meeting' }]))
    await screen.findByRole('region', { name: 'Revisar' })
    await emit(text('the meeting'), done(), completed)
    await waitFor(() => expect(within(cardRegion()).getByLabelText(/\d+ alterações?/)).toBeInTheDocument())
    expect(cardRegion().querySelector('del')).toHaveTextContent('teh')
    expect(cardRegion().querySelector('ins')).toHaveTextContent('the')
    fireEvent.click(within(cardRegion()).getByRole('button', { name: /Aceitar/ }))
    await waitFor(() => expect(body.querySelector('p')).toHaveTextContent('the meeting'))
  })

  it('never rewrites the quoted original of a reply', async () => {
    const { client, started, handle } = await setup({ bodyHtml: '<p></p><p>On Monday, Chen wrote:</p><blockquote><p>original text</p></blockquote>', kind: 'reply' })
    // A selection inside the quoted original (the "On Monday…" line and the quote): never sent.
    await act(async () => { handle.current?.setSelection({ from: 3, to: 18 }) })
    fireEvent.click(screen.getByRole('button', { name: 'Escrita com IA' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Revisar' }))
    await waitFor(() => expect(screen.getByRole('region', { name: 'Escrita com IA' })).toHaveTextContent('A mensagem original citada não é enviada para reescrita.'))
    expect(started).toEqual([])
    expect(client.composeAssistStart).not.toHaveBeenCalled()
  })

  it('asks for consent in the card and starts again once given', async () => {
    const { client, emit } = await setup({ bodyHtml: '<p>text</p>' })
    client.composeAssistGrantConsent.mockResolvedValue({ connectionId: 'c1', baseUrl: 'https://api.example.test/v1' })
    fireEvent.click(screen.getByRole('button', { name: 'Escrita com IA' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Revisar' }))
    await screen.findByRole('region', { name: 'Revisar' })
    await emit({ runId: 'r1', seq: 2, kind: { type: 'state', state: 'awaitingConsent' } })
    await waitFor(() => expect(cardRegion()).toHaveTextContent('OpenAI'))
    fireEvent.click(within(cardRegion()).getByRole('button', { name: 'Permitir' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Concordar' }))
    await waitFor(() => expect(client.composeAssistGrantConsent).toHaveBeenCalled())
    await waitFor(() => expect(client.composeAssistStart).toHaveBeenCalledTimes(2))
  })

  it('drops the card when the text it is about is edited', async () => {
    const { emit, body } = await setup({ bodyHtml: '<p>text</p>' })
    fireEvent.click(screen.getByRole('button', { name: 'Escrita com IA' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Revisar' }))
    await screen.findByRole('region', { name: 'Revisar' })
    await emit(text('the text'), done(), completed)
    await waitFor(() => expect(screen.getByRole('region', { name: 'Revisar' })).toBeInTheDocument())
    // Type inside the rewritten text: the answer no longer describes it.
    fireEvent.click(body.querySelector('p')!)
    fireEvent.keyDown(body, { key: 'End' })
    fireEvent.keyPress(body, { key: '!' })
    fireEvent.input(body, { target: { textContent: 'text!' }, inputType: 'insertText' })
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Revisar' })).not.toBeInTheDocument())
  })

  it('drops section tags a model copied from its input, while streaming too', async () => {
    const { started, emit, body } = await setup()
    fireEvent.click(body)
    fireEvent.keyDown(body, { code: 'KeyJ', key: 'j', metaKey: true })
    const prompt = await screen.findByRole('textbox', { name: 'O que escrever' })
    fireEvent.change(prompt, { target: { value: 'Cumprimentar' } })
    fireEvent.submit(prompt.closest('form')!)
    await waitFor(() => expect(started).toHaveLength(1))
    await emit(text('<draft>\nOlá, '), text('recebi.\n</draft>', 3), { ...done(), seq: 4 }, { ...completed, seq: 5 })
    await waitFor(() => expect(cardRegion()).toHaveTextContent('recebi.'))
    expect(cardRegion()).not.toHaveTextContent('<draft>')
    expect(cardRegion()).not.toHaveTextContent('</draft>')
    fireEvent.keyDown(cardRegion(), { key: 'Enter' })
    await waitFor(() => expect(body).toHaveTextContent('recebi.'))
    expect(body.textContent).not.toContain('draft')
  })

  it('keeps the paragraphs a model wrote with single line breaks', async () => {
    const { started, emit, body } = await setup()
    fireEvent.click(body)
    fireEvent.keyDown(body, { code: 'KeyJ', key: 'j', metaKey: true })
    const prompt = await screen.findByRole('textbox', { name: 'O que escrever' })
    fireEvent.change(prompt, { target: { value: 'Cumprimentar' } })
    fireEvent.submit(prompt.closest('form')!)
    await waitFor(() => expect(started).toHaveLength(1))
    await emit(text('Olá!\nHá quanto tempo.'), text('\nAbraços\nGuqier', 3), { ...done(), seq: 4 }, { ...completed, seq: 5 })
    await waitFor(() => expect(cardRegion()).toHaveTextContent('Há quanto tempo.'))
    fireEvent.keyDown(cardRegion(), { key: 'Enter' })
    await waitFor(() => expect(body.textContent).toContain('Há quanto tempo.'))
    const paragraphs = [...body.querySelectorAll('p')].map((p) => p.textContent)
    expect(paragraphs).toEqual(['Olá!', 'Há quanto tempo.', 'Abraços', 'Guqier'])
  })

  it('shows exactly the HTML it inserts: the preview is the inserted content', async () => {
    const { started, emit, body } = await setup()
    fireEvent.click(body)
    fireEvent.keyDown(body, { code: 'KeyJ', key: 'j', metaKey: true })
    const prompt = await screen.findByRole('textbox', { name: 'O que escrever' })
    fireEvent.change(prompt, { target: { value: 'Cumprimentar' } })
    fireEvent.submit(prompt.closest('form')!)
    await waitFor(() => expect(started).toHaveLength(1))
    await emit(text('Olá!\nHá quanto tempo.\n- Primeira coisa\n- Segunda coisa'), { ...done(), seq: 3 }, { ...completed, seq: 4 })
    await waitFor(() => expect(cardRegion().querySelector('.mail-ai-preview')).not.toBeNull())
    const preview = cardRegion().querySelector('.mail-ai-preview')!
    const before = { paragraphs: preview.querySelectorAll('p').length, items: preview.querySelectorAll('li').length }
    fireEvent.keyDown(cardRegion(), { key: 'Enter' })
    await waitFor(() => expect(body.textContent).toContain('Segunda coisa'))
    expect({ paragraphs: body.querySelectorAll('p').length, items: body.querySelectorAll('li').length }).toEqual(before)
    expect([...body.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['Olá!', 'Há quanto tempo.', 'Primeira coisa', 'Segunda coisa'])
  })

  it('keeps the blank lines a model wrote as the space between paragraphs', async () => {
    const { started, emit, body } = await setup()
    fireEvent.click(body)
    fireEvent.keyDown(body, { code: 'KeyJ', key: 'j', metaKey: true })
    const prompt = await screen.findByRole('textbox', { name: 'O que escrever' })
    fireEvent.change(prompt, { target: { value: 'Cumprimentar' } })
    fireEvent.submit(prompt.closest('form')!)
    await waitFor(() => expect(started).toHaveLength(1))
    await emit(text('Olá!\n\nHá quanto tempo.\n\nAbraços\nGuqier'), { ...done(), seq: 3 }, { ...completed, seq: 4 })
    await waitFor(() => expect(cardRegion().querySelector('.mail-ai-preview')).not.toBeNull())
    // The blank lines are there before taking, in the same shape the draft will get.
    expect([...cardRegion().querySelectorAll('p')].filter((p) => !p.textContent)).toHaveLength(2)
    fireEvent.keyDown(cardRegion(), { key: 'Enter' })
    await waitFor(() => expect(body.textContent).toContain('Guqier'))
    expect([...body.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['Olá!', '', 'Há quanto tempo.', '', 'Abraços', 'Guqier'])
  })

  it('preserves fenced code blocks with internal blank lines and includes pre/hr in answerText', async () => {
    const { Editor } = await import('@tiptap/core')
    const { mailEditorOptions } = await import('../mail-body-editor-schema')
    const { answerHtml, answerText } = await import('./compose-ai')
    const editor = new Editor({ ...mailEditorOptions(), content: '<p></p>' })
    try {
      const sample = 'Passos:\n```sh\necho one\n\necho two\n```\n\n---\n\nConcluído'
      const html = answerHtml(editor, sample)
      expect(html).toBe('<p>Passos:</p><pre><code>echo one\n\necho two</code></pre><p></p><hr><p></p><p>Concluído</p>')
      expect(answerText(editor, sample)).toBe('Passos:\necho one\n\necho two\n\n---\n\nConcluído')
    } finally {
      editor.destroy()
    }
  })

  it('keeps a list in one list when the model separates its items with blank lines', async () => {
    const { Editor } = await import('@tiptap/core')
    const { mailEditorOptions } = await import('../mail-body-editor-schema')
    const { answerHtml } = await import('./compose-ai')
    const editor = new Editor({ ...mailEditorOptions(), content: '<p></p>' })
    try {
      // One list: the numbering belongs to the list, not to a `start` a client may ignore.
      const html = answerHtml(editor, '1. Reabilitação\n\n2. Comunicação\n\n3. Técnico\n4. Administrativo\n5. Cinco anos')
      expect(html).toBe('<ol><li><p>Reabilitação</p></li><li><p>Comunicação</p></li><li><p>Técnico</p></li><li><p>Administrativo</p></li><li><p>Cinco anos</p></li></ol>')
      expect(html).not.toContain('start=')
      // A paragraph between two lists ends the first, so the lists stay apart.
      expect(answerHtml(editor, '- Alfa\n\n- Beta\n\nNota\n\n- Gama')).toBe(
        '<ul><li><p>Alfa</p></li><li><p>Beta</p></li></ul><p></p><p>Nota</p><p></p><ul><li><p>Gama</p></li></ul>',
      )
    } finally {
      editor.destroy()
    }
  })

  it('opens the AI menu non-modally, dismisses open toolbar popups, and closes on Escape', async () => {
    await setup({ bodyHtml: '<p>Olá</p>' })
    // Open a MailFormatToolbar popup first (Paragraph style), then interact with Escrita com IA in leadingSlot.
    fireEvent.click(screen.getByRole('button', { name: /Estilo de parágrafo/ }))
    expect(await screen.findByRole('menu', { name: 'Estilo de parágrafo' })).toBeInTheDocument()

    const aiButton = screen.getByRole('button', { name: 'Escrita com IA' })
    fireEvent.pointerDown(aiButton)
    fireEvent.click(aiButton)

    await waitFor(() => expect(screen.queryByRole('menu', { name: 'Estilo de parágrafo' })).not.toBeInTheDocument())
    expect(await screen.findByRole('menuitem', { name: 'Redigir…' })).toBeInTheDocument()
    // Non-modal menu never mounts a full-window InternalBackdrop over the frameless title bar.
    expect(document.querySelectorAll('[role="presentation"][data-base-ui-inert]')).toHaveLength(0)

    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('menuitem', { name: 'Redigir…' })).not.toBeInTheDocument())
  })

  it('places the first-line selection bubble below the selection instead of over the toolbar and hides it when the toolbar menu opens', async () => {
    const { body, handle } = await setup({ bodyHtml: '<p>Primeira linha de texto</p>' })
    const surface = body.parentElement as HTMLElement
    vi.spyOn(surface, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 150, 600, 300))
    const editorView = (body as HTMLElement & { editor?: { view: { coordsAtPos: (pos: number) => { left: number; right: number; top: number; bottom: number } } } }).editor?.view
    if (editorView) {
      vi.spyOn(editorView, 'coordsAtPos').mockReturnValue({ left: 28, right: 90, top: 158, bottom: 178 })
    }

    fireEvent.focus(body)
    await act(async () => { handle.current?.setSelection({ from: 1, to: 6 }) })
    const bubble = await screen.findByRole('toolbar', { name: 'Ferramentas de escrita com IA' })
    expect(parseFloat(bubble.style.top)).toBeGreaterThanOrEqual(152)

    fireEvent.click(screen.getByRole('button', { name: 'Escrita com IA' }))
    await screen.findByRole('menuitem', { name: 'Redigir…' })
    expect(screen.queryByRole('toolbar', { name: 'Ferramentas de escrita com IA' })).not.toBeInTheDocument()
  })

  it('keeps focus on the prompt textarea after opening Draft from the AI menu', async () => {
    const frames: FrameRequestCallback[] = []
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback)
      return frames.length
    })
    try {
      await setup({ bodyHtml: '<p>Conteúdo do rascunho</p>' })
      fireEvent.click(screen.getByRole('button', { name: 'Escrita com IA' }))
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Redigir…' }))
      const prompt = await screen.findByRole('textbox', { name: 'O que escrever' })
      act(() => {
        for (const frame of frames.splice(0)) frame(0)
      })
      expect(document.activeElement).toBe(prompt)
    } finally {
      rafSpy.mockRestore()
    }
  })

  it('renders CJK bold labels ending with punctuation in preview and accepted body without literal stars', async () => {
    const { started, emit, body } = await setup({ bodyHtml: '<p>原文内容</p>' })
    fireEvent.click(screen.getByRole('button', { name: 'Escrita com IA' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Seu próprio pedido…' }))
    const prompt = await screen.findByRole('textbox', { name: 'Como reescrever' })
    fireEvent.change(prompt, { target: { value: '分点优化' } })
    fireEvent.submit(prompt.closest('form')!)
    await waitFor(() => expect(started).toHaveLength(1))
    await emit(
      text('**1.** 整体 UI 较为混乱，需要优化。\n\n**2. 智能体：**知识库稳定性较差。\n\n请确认**[时间]**并点击**“提测”**按钮。'),
      { ...done(), seq: 3 },
      { ...completed, seq: 4 },
    )
    await waitFor(() => expect(cardRegion().querySelector('.mail-ai-preview')).not.toBeNull())
    const preview = cardRegion().querySelector('.mail-ai-preview')!
    expect(preview.textContent).not.toContain('**')
    expect([...preview.querySelectorAll('strong')].map((node) => node.textContent)).toEqual([
      '1.',
      '2. 智能体：',
      '[时间]',
      '“提测”',
    ])
    fireEvent.click(within(cardRegion()).getByRole('button', { name: /Aceitar/ }))
    await waitFor(() => expect(body.textContent).toContain('知识库稳定性较差。'))
    expect(body.textContent).not.toContain('**')
    expect([...body.querySelectorAll('strong')].map((node) => node.textContent)).toEqual([
      '1.',
      '2. 智能体：',
      '[时间]',
      '“提测”',
    ])
  })

  it('round-trips existing CJK bold text through rangeMarkdown and answerHtml', async () => {
    const { Editor } = await import('@tiptap/core')
    const { mailEditorOptions } = await import('../mail-body-editor-schema')
    const { answerHtml, rangeMarkdown } = await import('./compose-ai')
    const editor = new Editor({ ...mailEditorOptions(), content: '<p><strong>2. 智能体：</strong>原内容</p>' })
    try {
      const markdown = rangeMarkdown(editor, { from: 0, to: editor.state.doc.content.size })
      expect(markdown).toBe('**2. 智能体：**原内容')
      expect(answerHtml(editor, '**2. 智能体：**新内容')).toBe('<p><strong>2. 智能体：</strong>新内容</p>')
    } finally {
      editor.destroy()
    }
  })

  it('isolates an unexpected ComposeAi failure under FailureBoundary so composing keeps working', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      const client = testClient([exampleAccount()])
      client.composeAssistState.mockResolvedValue({ usable: true, consented: true, service: 'OpenAI' })
      client.onAssistantEvent.mockImplementation(() => {
        throw new Error('compose ai crash')
      })
      render(<MailBodyEditor client={client} draft={draft('<p>Ainda dá para continuar escrevendo</p>')} />)
      const body = await screen.findByRole('textbox', { name: 'Corpo da mensagem' }, { timeout: 5000 })
      expect(body).toHaveTextContent('Ainda dá para continuar escrevendo')
      expect(screen.getByRole('button', { name: 'Negrito' })).toBeEnabled()
      await waitFor(() => expect(client.reportUiFailure).toHaveBeenCalledWith('assistant'))
    } finally {
      errorSpy.mockRestore()
    }
  })
})
