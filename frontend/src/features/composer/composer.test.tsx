import { act, cleanup, createEvent, fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Toaster } from '@/components/ui/toast'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import type { Account, Draft, SenderIdentity, Signature } from '@/generated/accounts'
import { UnificaMailClientError, type FileDragEvent } from '@/lib/unificamail-client'
import { MOD_KEY } from '@/features/mail/shortcuts'
import { Composer } from './composer'
import { invokeAppMenuCommand } from '@/features/app-menu/commands'
import { AUTOSAVE_DELAY_MS, SAVING_INDICATOR_DELAY_MS } from './use-draft-editor'
import { untouchedFingerprint } from './draft-html'


// The real editing engine is covered by mail-body-editor and composer-rich-text tests.
const bodyHandle = vi.hoisted(() => ({
  insertInlineImages: vi.fn(),
  dropTargetAt: vi.fn<(point: { x: number; y: number }) => unknown>(() => null),
}))
vi.mock('./mail-body-editor', async () => {
  const { useImperativeHandle } = await import('react')
  return {
    default: function MockBodyEditor({ value, onChange, readOnly, editorRef }: { value: string; onChange: (html: string) => void; readOnly?: boolean; editorRef?: React.Ref<unknown> }) {
      useImperativeHandle(editorRef, () => ({ focus: () => undefined, getSelection: () => null, setSelection: () => undefined, ...bodyHandle }), [])
      return <textarea aria-label="Corpo da mensagem" value={value} disabled={readOnly} onChange={(event) => onChange(event.target.value)} />
    },
  }
})

const DRAFT_ID = '3f2b8c1e-9a4d-4e6f-8b1a-2c3d4e5f6a7b'
const account = exampleAccount({ senderName: 'Lin Wei' })

function draft(overrides: Partial<Draft> = {}): Draft {
  return {
    id: DRAFT_ID, accountId: account.id, senderAddress: null, kind: 'new', origin: 'user', sourceEmailId: null, to: [], cc: [], bcc: [], subject: '', bodyText: overrides.bodyHtml?.replace(/<[^>]+>/g, '') ?? '', bodyHtml: '',
    inReplyTo: null, references: null, templateId: null, untouchedFingerprint: null, createdAt: '2026-10-23T00:00:00Z', updatedAt: '2026-10-23T00:00:00Z', revision: 1, attachments: [], ...overrides,
  }
}

function setup(initial: Draft = draft(), accounts: Account[] = [account], { identities, signatures, ...extra }: { headerActions?: React.ReactNode; dropAnywhere?: boolean; identities?: SenderIdentity[]; signatures?: Signature[] } = {}) {
  const client = testClient(accounts)
  if (identities) client.listIdentities.mockResolvedValue(identities)
  if (signatures) client.listSignatures.mockResolvedValue({ signatures, accountDefaults: [] })
  let current = initial
  client.getDraft.mockImplementation(async () => structuredClone(current))
  client.updateDraft.mockImplementation(async (request) => {
    current = { ...current, to: request.to, cc: request.cc, bcc: request.bcc, subject: request.subject, bodyHtml: request.bodyHtml, bodyText: request.bodyHtml.replace(/<[^>]+>/g, ''), revision: current.revision + 1 }
    return structuredClone(current)
  })
  const onSent = vi.fn()
  const onDiscarded = vi.fn()
  const controller = { current: null as import('./composer').ComposerController | null }
  const view = render(
    <>
      <Toaster />
      <Composer client={client} draftId={DRAFT_ID} accounts={accounts} onSent={onSent} onDiscarded={onDiscarded} controllerRef={controller} {...extra} />
    </>,
  )
  return { client, onSent, onDiscarded, controller, view, setCurrent: (next: Draft) => { current = next } }
}

const body = () => screen.findByRole('textbox', { name: 'Corpo da mensagem' })
const status = () => document.querySelector('[data-status]') as HTMLElement
/** The expanded sender and recipient rows (the collapsed summary repeats some of their text). */
const headerRows = () => document.querySelector('[data-slot="composer-header-rows"]') as HTMLElement

afterEach(() => vi.useRealTimers())

describe('composer layout', () => {
  it('shows sender, recipients, subject, body and the bottom bar, with Cc and Bcc collapsed', async () => {
    setup()
    await body()
    const rows = headerRows()
    expect(within(rows).getByText('De')).toBeInTheDocument()
    // A single account is plain text: its name, then the address in small type.
    expect(within(rows).getByRole('group', { name: 'De: Trabalho' })).toHaveTextContent('Trabalhowork@example.com')
    expect(screen.queryByRole('combobox', { name: 'De' })).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Para' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Cc' })).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Cco' })).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Assunto' })).toBeInTheDocument()
    for (const name of ['Enviar', 'Descartar']) expect(screen.getByRole('button', { name })).toBeInTheDocument()
    expect(status()).toHaveTextContent(/^$/)
    await userEvent.click(screen.getByRole('button', { name: 'Cc' }))
    expect(screen.getByRole('combobox', { name: 'Cc' })).toBeInTheDocument()
  })

  it('labels the draft Criado via MCP only when MCP created it', async () => {
    const first = setup()
    await body()
    expect(screen.queryByText('Criado via MCP')).not.toBeInTheDocument()
    first.view.unmount()
    setup(draft({ origin: 'mcp' }))
    await body()
    expect(within(headerRows()).getByText('Criado via MCP')).toBeInTheDocument()
    expect(screen.queryByText('Criado por IA')).not.toBeInTheDocument()
  })

  it('labels the draft Criado por IA only when the built-in AI created it', async () => {
    const first = setup()
    await body()
    expect(screen.queryByText('Criado por IA')).not.toBeInTheDocument()
    first.view.unmount()
    setup(draft({ origin: 'ai' }))
    await body()
    expect(within(headerRows()).getByText('Criado por IA')).toBeInTheDocument()
    expect(screen.queryByText('Criado via MCP')).not.toBeInTheDocument()
  })

  it('opens Cc and Bcc rows when the draft already has those recipients', async () => {
    setup(draft({ cc: [{ name: null, address: 'c@x.com' }], bcc: [{ name: null, address: 'b@x.com' }] }))
    expect(await screen.findByRole('combobox', { name: 'Cc' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Cco' })).toBeInTheDocument()
  })
})

describe('autosave', () => {
  it('saves once after typing stops for a second, naming the last saved revision', async () => {
    const { client } = setup()
    const text = await body()
    vi.useFakeTimers()
    fireEvent.change(text, { target: { value: 'a' } })
    fireEvent.change(text, { target: { value: 'ab' } })
    expect(status()).toHaveTextContent(/^$/)
    await act(async () => { vi.advanceTimersByTime(AUTOSAVE_DELAY_MS - 10) })
    expect(client.updateDraft).not.toHaveBeenCalled()
    await act(async () => { vi.advanceTimersByTime(20) })
    expect(client.updateDraft).toHaveBeenCalledTimes(1)
    expect(client.updateDraft).toHaveBeenCalledWith(expect.objectContaining({ id: DRAFT_ID, expectedRevision: 1, bodyHtml: 'ab', accountId: account.id }))
    expect(status()).toHaveTextContent('Salvo')
  })

  it('never has two saves in flight; edits made meanwhile go out afterwards at the new revision', async () => {
    const { client } = setup()
    const text = await body()
    let finish: (value: Draft) => void = () => undefined
    const first = new Promise<Draft>((resolve) => { finish = resolve })
    client.updateDraft.mockReset()
    client.updateDraft.mockReturnValueOnce(first).mockImplementation(async (request) => draft({ bodyHtml: request.bodyHtml, bodyText: request.bodyHtml.replace(/<[^>]+>/g, ''), revision: 3 }))
    vi.useFakeTimers()
    fireEvent.change(text, { target: { value: 'one' } })
    await act(async () => { vi.advanceTimersByTime(AUTOSAVE_DELAY_MS + 1) })
    expect(client.updateDraft).toHaveBeenCalledTimes(1)
    fireEvent.change(text, { target: { value: 'two' } })
    await act(async () => { vi.advanceTimersByTime(AUTOSAVE_DELAY_MS + 1) })
    expect(client.updateDraft).toHaveBeenCalledTimes(1)
    await act(async () => { finish(draft({ bodyHtml: 'one', revision: 2 })) })
    expect(client.updateDraft).toHaveBeenCalledTimes(2)
    expect(client.updateDraft).toHaveBeenLastCalledWith(expect.objectContaining({ expectedRevision: 2, bodyHtml: 'two' }))
  })

  it('reloads the latest draft and says so when the core reports a conflict', async () => {
    const { client, setCurrent } = setup()
    const text = await body()
    client.updateDraft.mockRejectedValueOnce(new UnificaMailClientError({ code: 'conflict', message: 'x', field: null }))
    setCurrent(draft({ bodyHtml: 'from elsewhere', revision: 5 }))
    fireEvent.change(text, { target: { value: 'mine' } })
    await waitFor(() => expect(client.updateDraft).toHaveBeenCalled(), { timeout: 3000 })
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Corpo da mensagem' })).toHaveValue('from elsewhere'))
    expect(await screen.findByText('Este rascunho foi alterado em outro lugar. A versão mais recente foi carregada.')).toBeInTheDocument()
    expect(status()).toHaveTextContent(/^$/)
  })

  it('turns read-only when the draft is locked by the send queue', async () => {
    const { client } = setup()
    const text = await body()
    client.updateDraft.mockRejectedValueOnce(new UnificaMailClientError({ code: 'draftLocked', message: 'x', field: null }))
    fireEvent.change(text, { target: { value: 'late' } })
    await waitFor(() => expect(client.updateDraft).toHaveBeenCalled(), { timeout: 3000 })
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Corpo da mensagem' })).toBeDisabled())
    expect(screen.getByText('Esta mensagem está na fila de envio e não pode mais ser editada.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })

  it('follows the queue: a lock event makes it read-only, an unlock reloads it', async () => {
    const client = testClient([account])
    client.getDraft.mockResolvedValue(draft())
    let emit: (change: { draftId: string; accountId: string; change: 'locked' | 'unlocked' | 'deleted' }) => void = () => undefined
    client.onDrafts.mockImplementation((listener) => { emit = listener; return () => undefined })
    render(<Composer client={client} draftId={DRAFT_ID} accounts={[account]} onSent={vi.fn()} onDiscarded={vi.fn()} />)
    const text = await body()
    act(() => emit({ draftId: DRAFT_ID, accountId: account.id, change: 'locked' }))
    expect(text).toBeDisabled()
    act(() => emit({ draftId: DRAFT_ID, accountId: account.id, change: 'unlocked' }))
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Corpo da mensagem' })).toBeEnabled())
  })

  it('shows a failed save and lets the user retry', async () => {
    const { client } = setup()
    const text = await body()
    client.updateDraft.mockRejectedValueOnce(new UnificaMailClientError({ code: 'storageUnavailable', message: 'x', field: null }))
    fireEvent.change(text, { target: { value: 'x' } })
    await waitFor(() => expect(status()).toHaveTextContent('Falha ao salvar'), { timeout: 3000 })
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    await waitFor(() => expect(status()).toHaveTextContent('Salvo'))
  })
})

describe('sending', () => {
  it('keeps confirmation when the core canonicalizes HTML during the preparation save', async () => {
    const { client } = setup(draft({ to: [{ name: null, address: 'li@example.org' }] }))
    const text = await body()
    client.updateDraft.mockResolvedValueOnce(draft({ to: [{ name: null, address: 'li@example.org' }], bodyHtml: '<p>&quot;quoted&quot;</p>', bodyText: '"quoted"', revision: 2 }))
    fireEvent.change(text, { target: { value: '<p>"quoted"</p>' } })
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    await screen.findByRole('button', { name: 'Sem assunto — confirmar envio' })
    await waitFor(() => expect(text).toHaveValue('<p>&quot;quoted&quot;</p>'))
    expect(screen.getByRole('button', { name: 'Sem assunto — confirmar envio' })).toBeInTheDocument()
    expect(client.queueSend).not.toHaveBeenCalled()
  })

  async function fillAndPrepare(client: ReturnType<typeof testClient>) {
    await body()
    await userEvent.type(screen.getByRole('combobox', { name: 'Para' }), 'li@example.org{Enter}')
    await userEvent.type(screen.getByRole('textbox', { name: 'Assunto' }), 'Olá')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirmar envio' })).toBeInTheDocument())
    expect(client.updateDraft).toHaveBeenCalled()
  }

  it('refuses without a recipient or with an invalid one, and explains', async () => {
    const { client } = setup()
    await body()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Informe pelo menos um destinatário.')
    await userEvent.type(screen.getByRole('combobox', { name: 'Para' }), 'nope{Enter}')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Alguns endereços de destinatários são inválidos')
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeInTheDocument()
    expect(client.queueSend).not.toHaveBeenCalled()
  })

  it('saves first, then queues the saved revision with a fresh mutation id and closes', async () => {
    const { client, onSent } = setup()
    client.queueSend.mockResolvedValue({} as never)
    await fillAndPrepare(client)
    const saved = (await client.updateDraft.mock.results.at(-1)!.value as Draft).revision
    await new Promise((resolve) => setTimeout(resolve, 450))
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar envio' }))
    await waitFor(() => expect(onSent).toHaveBeenCalled())
    expect(client.queueSend).toHaveBeenCalledWith({ draftId: DRAFT_ID, expectedRevision: saved, clientMutationId: expect.stringMatching(/^[0-9a-f-]{36}$/) })
  })

  it('reloads and reverts on a revision conflict instead of sending', async () => {
    const { client, onSent } = setup()
    client.queueSend.mockRejectedValue(new UnificaMailClientError({ code: 'conflict', message: 'x', field: null }))
    await fillAndPrepare(client)
    await new Promise((resolve) => setTimeout(resolve, 450))
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar envio' }))
    await waitFor(() => expect(client.getDraft.mock.calls.length).toBeGreaterThan(1))
    expect(onSent).not.toHaveBeenCalled()
    expect(await screen.findByRole('button', { name: 'Enviar' })).toBeInTheDocument()
  })

  it('does not prepare when the account needs its sending credential confirmed', async () => {
    const client = testClient([exampleAccount({ authentication: { ...exampleAccount().authentication, smtp: { ...exampleAccount().authentication.smtp, trust: 'needsConfirmation' } } })])
    client.getDraft.mockResolvedValue(draft({ to: [{ name: null, address: 'a@b.co' }] }))
    render(<Composer client={client} draftId={DRAFT_ID} accounts={[exampleAccount({ authentication: { ...exampleAccount().authentication, smtp: { ...exampleAccount().authentication.smtp, trust: 'needsConfirmation' } } })]} onSent={vi.fn()} onDiscarded={vi.fn()} />)
    await body()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Confirme primeiro as credenciais de envio desta conta')
  })
})

describe('discard', () => {
  it('deletes an empty draft at once', async () => {
    const { client, onDiscarded } = setup()
    await body()
    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }))
    await waitFor(() => expect(onDiscarded).toHaveBeenCalled())
    expect(client.deleteDraft).toHaveBeenCalledWith(DRAFT_ID)
  })

  it('asks before discarding a draft with content', async () => {
    const { client, onDiscarded } = setup(draft({ subject: 'Importante' }))
    await body()
    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(client.deleteDraft).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Continuar editando' }))
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Descartar' }))
    await waitFor(() => expect(onDiscarded).toHaveBeenCalled())
    expect(client.deleteDraft).toHaveBeenCalledWith(DRAFT_ID)
  })
})

describe('save status', () => {
  it('shows nothing when a fresh or a reopened draft opens', async () => {
    setup()
    await body()
    expect(status()).toHaveTextContent(/^$/)
    expect(status()).toHaveAttribute('data-status', 'idle')
    expect(screen.queryByText('Salvo')).not.toBeInTheDocument()
    cleanup()
    setup(draft({ subject: 'Hi', bodyHtml: 'text', revision: 4 }))
    await body()
    expect(status()).toHaveAttribute('data-status', 'idle')
    expect(screen.queryByText('Salvo')).not.toBeInTheDocument()
  })

  it('keeps the live region polite', async () => {
    setup()
    await body()
    expect(status()).toHaveAttribute('role', 'status')
    expect(status()).toHaveAttribute('aria-live', 'polite')
  })

  it('goes straight to Salvo when the save is fast, never showing Salvando…', async () => {
    setup()
    const text = await body()
    vi.useFakeTimers()
    fireEvent.change(text, { target: { value: 'hello' } })
    await act(async () => { vi.advanceTimersByTime(AUTOSAVE_DELAY_MS + 1) })
    expect(status()).toHaveTextContent('Salvo')
    expect(screen.queryByText('Salvando…')).not.toBeInTheDocument()
  })

  it('shows Salvando… only once a save has taken longer than the delay', async () => {
    const { client } = setup()
    const text = await body()
    let finish: (value: Draft) => void = () => undefined
    client.updateDraft.mockReset()
    client.updateDraft.mockReturnValueOnce(new Promise<Draft>((resolve) => { finish = resolve }))
    vi.useFakeTimers()
    fireEvent.change(text, { target: { value: 'slow' } })
    await act(async () => { vi.advanceTimersByTime(AUTOSAVE_DELAY_MS + 1) })
    expect(client.updateDraft).toHaveBeenCalledTimes(1)
    await act(async () => { vi.advanceTimersByTime(SAVING_INDICATOR_DELAY_MS - 50) })
    expect(status()).toHaveTextContent(/^$/)
    await act(async () => { vi.advanceTimersByTime(100) })
    expect(status()).toHaveTextContent('Salvando…')
    await act(async () => { finish(draft({ bodyHtml: 'slow', revision: 2 })) })
    expect(status()).toHaveTextContent('Salvo')
  })

  it('goes back to showing nothing when the content is cleared to blank', async () => {
    setup()
    const text = await body()
    vi.useFakeTimers()
    fireEvent.change(text, { target: { value: 'x' } })
    await act(async () => { vi.advanceTimersByTime(AUTOSAVE_DELAY_MS + 1) })
    expect(status()).toHaveTextContent('Salvo')
    fireEvent.change(text, { target: { value: '' } })
    await act(async () => { vi.advanceTimersByTime(AUTOSAVE_DELAY_MS + 1) })
    expect(status()).toHaveAttribute('data-status', 'idle')
    expect(status()).toHaveTextContent(/^$/)
  })

  it('says the draft is in the send queue instead of a save status when read-only', async () => {
    const client = testClient([account])
    client.getDraft.mockResolvedValue(draft({ bodyHtml: 'x' }))
    let emit: (change: { draftId: string; accountId: string; change: 'locked' | 'unlocked' | 'deleted' }) => void = () => undefined
    client.onDrafts.mockImplementation((listener) => { emit = listener; return () => undefined })
    render(<Composer client={client} draftId={DRAFT_ID} accounts={[account]} onSent={vi.fn()} onDiscarded={vi.fn()} />)
    await body()
    act(() => emit({ draftId: DRAFT_ID, accountId: account.id, change: 'locked' }))
    expect(status()).toHaveTextContent('Na fila de envio')
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument()
  })

  it('shows Falha ao salvar with a Tentar novamente button that saves again', async () => {
    const { client } = setup()
    const text = await body()
    client.updateDraft.mockRejectedValueOnce(new UnificaMailClientError({ code: 'storageUnavailable', message: 'x', field: null }))
    fireEvent.change(text, { target: { value: 'x' } })
    await waitFor(() => expect(status()).toHaveTextContent('Falha ao salvar'), { timeout: 3000 })
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    await waitFor(() => expect(status()).toHaveTextContent('Salvo'))
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument()
  })
})

describe('attachments', () => {
  const file = { id: 'a1', fileName: 'relatorio.pdf', mediaType: 'application/pdf', size: 2048, origin: 'user' as const, inline: false, contentId: null, fromTemplate: false }

  it('dispatches the attachment menu action through the draft revision and host picker', async () => {
    const { client } = setup()
    await body()
    client.addAttachments.mockResolvedValue(draft({ revision: 2, attachments: [file] }))
    await act(async () => { expect(invokeAppMenuCommand('attach')).toBe(true) })
    expect(client.addAttachments).toHaveBeenCalledWith(DRAFT_ID, 1)
    expect(await screen.findByText(file.fileName)).toBeInTheDocument()
  })

  it('attaches through the host picker at the saved revision and lists the file', async () => {
    const { client } = setup()
    await body()
    client.addAttachments.mockResolvedValue(draft({ revision: 2, attachments: [file] }))
    await userEvent.click(screen.getByRole('button', { name: 'Anexar arquivos' }))
    expect(client.addAttachments).toHaveBeenCalledWith(DRAFT_ID, 1)
    const list = await screen.findByRole('list', { name: 'Anexos' })
    expect(within(list).getByText('relatorio.pdf')).toBeInTheDocument()
    expect(within(list).getByText('2 KB')).toBeInTheDocument()
  })

  it('writes pending text first and keeps it: only the revision advances after an attachment command', async () => {
    const { client } = setup()
    const text = await body()
    fireEvent.change(text, { target: { value: '<p>Conteúdo novo</p>' } })
    client.addAttachments.mockResolvedValue(draft({ revision: 3, attachments: [file] }))
    await userEvent.click(screen.getByRole('button', { name: 'Anexar arquivos' }))
    expect(client.updateDraft).toHaveBeenCalled()
    expect(client.addAttachments).toHaveBeenCalledWith(DRAFT_ID, 2)
    expect(await body()).toHaveValue('<p>Conteúdo novo</p>')
    fireEvent.change(text, { target: { value: '<p>Outra alteração</p>' } })
    await waitFor(() => expect(client.updateDraft).toHaveBeenCalledTimes(2), { timeout: 3000 })
    expect(client.updateDraft.mock.calls[1][0].expectedRevision).toBe(3)
  })

  it('removes an attachment by id', async () => {
    const { client } = setup(draft({ attachments: [file] }))
    await body()
    client.removeAttachment.mockResolvedValue(draft({ revision: 2 }))
    await userEvent.click(await screen.findByRole('button', { name: 'Remover relatorio.pdf' }))
    expect(client.removeAttachment).toHaveBeenCalledWith({ draftId: DRAFT_ID, attachmentId: 'a1', expectedRevision: 1 })
    await waitFor(() => expect(screen.queryByText('relatorio.pdf')).not.toBeInTheDocument())
  })

  describe('files dragged from the OS', () => {
    const inside = { x: 50, y: 50 }
    const drag = (overrides: Partial<FileDragEvent> = {}): FileDragEvent => ({ dropId: 'd1', phase: 'drop', position: inside, files: 1, folders: 0, images: false, ...overrides })
    // jsdom lays nothing out; the composer occupies 0..100 on both axes.
    const placeComposer = () => {
      const region = document.querySelector('[data-slot="composer"]') as HTMLElement
      region.getBoundingClientRect = () => ({ left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100, x: 0, y: 0, toJSON: () => ({}) })
    }
    const ready = async () => {
      const result = setup()
      await body()
      placeComposer()
      const listener = result.client.onFilesDropped.mock.calls.at(-1)![0]
      return { ...result, listener }
    }
    afterEach(() => { bodyHandle.insertInlineImages.mockClear(); bodyHandle.dropTargetAt.mockReset(); bodyHandle.dropTargetAt.mockReturnValue(null) })

    it('attaches a drop on the composer, claiming it by its id', async () => {
      const { client, listener } = await ready()
      client.addDroppedAttachments.mockResolvedValue({ draft: draft({ revision: 2, attachments: [file] }), inserted: [], attachedInstead: 0 })
      act(() => listener(drag()))
      await waitFor(() => expect(client.addDroppedAttachments).toHaveBeenCalledWith({ draftId: DRAFT_ID, expectedRevision: 1, dropId: 'd1', placement: 'attachment' }))
      expect(await screen.findByText('relatorio.pdf')).toBeInTheDocument()
    })

    it('ignores a drop outside the composer', async () => {
      const { client, listener } = await ready()
      act(() => listener(drag({ position: { x: 300, y: 50 } })))
      await act(async () => {})
      expect(client.addDroppedAttachments).not.toHaveBeenCalled()
    })

    it('takes a drop anywhere on a composer window', async () => {
      const { client } = setup(draft(), [account], { dropAnywhere: true })
      await body()
      const listener = client.onFilesDropped.mock.calls.at(-1)![0]
      client.addDroppedAttachments.mockResolvedValue({ draft: draft({ revision: 2 }), inserted: [], attachedInstead: 0 })
      act(() => listener(drag({ position: { x: 300, y: 50 } })))
      await waitFor(() => expect(client.addDroppedAttachments).toHaveBeenCalledWith(expect.objectContaining({ placement: 'attachment' })))
    })

    it('highlights the composer while files are over it, and stops when they leave', async () => {
      const { listener } = await ready()
      act(() => listener(drag({ phase: 'enter' })))
      expect(await screen.findByText('Solte para anexar')).toBeInTheDocument()
      act(() => listener(drag({ phase: 'over', position: { x: 300, y: 50 } })))
      await waitFor(() => expect(screen.queryByText('Solte para anexar')).not.toBeInTheDocument())
      act(() => listener(drag({ phase: 'over' })))
      expect(await screen.findByText('Solte para anexar')).toBeInTheDocument()
      act(() => listener(drag({ phase: 'leave', position: null })))
      await waitFor(() => expect(screen.queryByText('Solte para anexar')).not.toBeInTheDocument())
    })

    it('puts images dropped on the body where they were dropped, and says when one had to be attached', async () => {
      const { client, listener } = await ready()
      bodyHandle.dropTargetAt.mockReturnValue({ position: 7, caret: { left: 40, top: 40, height: 18 } })
      act(() => listener(drag({ phase: 'enter', images: true, files: 2 })))
      expect(await screen.findByText('Solte para inserir na mensagem')).toBeInTheDocument()
      const inserted = [{ attachmentId: 'i1', contentId: 'c1@example.com', fileName: 'a.png' }]
      client.addDroppedAttachments.mockResolvedValue({ draft: draft({ revision: 3 }), inserted, attachedInstead: 1 })
      act(() => listener(drag({ images: true, files: 2 })))
      await waitFor(() => expect(client.addDroppedAttachments).toHaveBeenCalledWith(expect.objectContaining({ placement: 'inline' })))
      await waitFor(() => expect(bodyHandle.insertInlineImages).toHaveBeenCalledWith(inserted, 7))
      expect(await screen.findByText('1 imagem não pôde ser inserida na mensagem e foi anexada.')).toBeInTheDocument()
      expect(screen.queryByText('Solte para inserir na mensagem')).not.toBeInTheDocument()
    })

    it('attaches images dropped outside the body, and attaches them if finding the spot fails', async () => {
      const { client, listener } = await ready()
      client.addDroppedAttachments.mockResolvedValue({ draft: draft({ revision: 2 }), inserted: [], attachedInstead: 0 })
      act(() => listener(drag({ images: true })))
      await waitFor(() => expect(client.addDroppedAttachments).toHaveBeenLastCalledWith(expect.objectContaining({ placement: 'attachment' })))
      bodyHandle.dropTargetAt.mockImplementation(() => { throw new Error('layout') })
      act(() => listener(drag({ dropId: 'd2', images: true })))
      await waitFor(() => expect(client.addDroppedAttachments).toHaveBeenLastCalledWith(expect.objectContaining({ dropId: 'd2', placement: 'attachment' })))
      expect(bodyHandle.insertInlineImages).not.toHaveBeenCalled()
    })

    it('says folders were left out, and adds nothing when there was nothing else', async () => {
      const { client, listener } = await ready()
      act(() => listener(drag({ phase: 'enter', files: 0, folders: 2 })))
      await act(async () => {})
      expect(screen.queryByText('Solte para anexar')).not.toBeInTheDocument()
      act(() => listener(drag({ files: 0, folders: 2 })))
      expect(await screen.findByText('Não é possível anexar pastas. 2 pastas ignoradas.')).toBeInTheDocument()
      expect(client.addDroppedAttachments).not.toHaveBeenCalled()
    })

    it('shows a failed drop in the bottom bar', async () => {
      const { client, listener } = await ready()
      client.addDroppedAttachments.mockRejectedValue(new UnificaMailClientError({ code: 'attachmentTooLarge', message: 'x', field: null }))
      act(() => listener(drag()))
      expect(await screen.findByText('Os anexos excedem o limite de tamanho total.')).toBeInTheDocument()
    })
  })

  it('shows a typed core error and resyncs the list after a failed add', async () => {
    const { client } = setup()
    await body()
    client.addAttachments.mockRejectedValue(new UnificaMailClientError({ code: 'attachmentTooLarge', message: 'x', field: null }))
    client.getDraft.mockResolvedValue(draft({ revision: 2, attachments: [file] }))
    await userEvent.click(screen.getByRole('button', { name: 'Anexar arquivos' }))
    expect(await screen.findByText('Os anexos excedem o limite de tamanho total.')).toBeInTheDocument()
    expect(await screen.findByText('relatorio.pdf')).toBeInTheDocument()
  })

  it('shows attachments of a locked draft but offers no change', async () => {
    const { client } = setup(draft({ attachments: [file] }))
    const text = await body()
    client.updateDraft.mockRejectedValueOnce(new UnificaMailClientError({ code: 'draftLocked', message: 'x', field: null }))
    fireEvent.change(text, { target: { value: 'late' } })
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Corpo da mensagem' })).toBeDisabled(), { timeout: 3000 })
    expect(screen.getByText('relatorio.pdf')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remover relatorio.pdf' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Anexar arquivos' })).toBeDisabled()
  })

  it('marks an over-limit draft and still lets the core refuse the send', async () => {
    const big = { ...file, size: 25 * 1024 * 1024 }
    const { client } = setup(draft({ attachments: [big] }))
    client.attachmentPolicy.mockResolvedValue({ maxTotalBytes: 20 * 1024 * 1024, maxCount: 20, serverLimitMb: null })
    await body()
    expect(await screen.findByText(/Os anexos excedem o limite total de 20\.0 MB/)).toBeInTheDocument()
    client.queueSend.mockRejectedValue(new UnificaMailClientError({ code: 'attachmentTooLarge', message: 'x', field: null }))
    await userEvent.type(screen.getByRole('combobox', { name: 'Para' }), 'li@example.org{Enter}')
    await userEvent.type(screen.getByRole('textbox', { name: 'Assunto' }), 'Olá')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    await screen.findByRole('button', { name: 'Confirmar envio' })
    await new Promise((resolve) => setTimeout(resolve, 450))
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar envio' }))
    expect(await screen.findByText('Os anexos excedem o limite de tamanho total.')).toBeInTheDocument()
  })

  it('hints at a smaller server limit without blocking', async () => {
    const { client } = setup(draft({ attachments: [{ ...file, size: 3 * 1024 * 1024 }] }))
    client.attachmentPolicy.mockResolvedValue({ maxTotalBytes: 20 * 1024 * 1024, maxCount: 20, serverLimitMb: 2 })
    await body()
    expect(await screen.findByText(/cerca de 2 MB/)).toBeInTheDocument()
  })
})


it.each(['trusted', 'needsConfirmation'] as const)('checks the Exchange credential before preparing a send (%s)', async (trust) => {
  const { imap: _imap, smtp: _smtp, ...common } = account
  void _imap; void _smtp
  const sender: Account = { ...common, backend: 'ews', ews: { url: 'https://mail.example.com/EWS/Exchange.asmx', username: 'EXAMPLE\\alice' }, authentication: { kind: 'ewsNtlm', credential: { id: 'ews-secret', generation: 1, passwordConfigured: true, trust } } }
  const { client } = setup(draft({ to: [{ name: null, address: 'recipient@example.com' }], subject: 'Exchange' }), [sender])
  await body()
  await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
  if (trust === 'trusted') expect(await screen.findByRole('button', { name: 'Confirmar envio' })).toBeInTheDocument()
  else {
    expect(await screen.findByRole('alert')).toHaveTextContent('Confirme primeiro as credenciais de envio desta conta')
    expect(screen.queryByRole('button', { name: 'Confirmar envio' })).not.toBeInTheDocument()
  }
  expect(client.queueSend).not.toHaveBeenCalled()
})

const zhang = { name: 'Alex', address: 'zs@example.com' }
const li = { name: null, address: 'li@example.org' }
const wang = { name: 'Jordan', address: 'ww@example.com' }
const rowsCollapsed = () => headerRows().hasAttribute('data-collapsed')
const summary = () => document.querySelector('[data-slot="composer-header-summary"]') as HTMLElement

describe('sender picker', () => {
  const personal = exampleAccount({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', displayName: 'Pessoal', emailAddress: 'me@home.example', color: '#16a34a' })

  it('names accounts by account name, the address after it, and lists what recipients will see', async () => {
    setup(draft(), [account, personal])
    await body()
    const picker = screen.getByRole('combobox', { name: 'De' })
    expect(picker).toHaveTextContent('Trabalhowork@example.com')
    await userEvent.click(picker)
    const options = await screen.findAllByRole('option')
    // Each option: avatar, account name, then the sender line (the avatar's initial is decorative text).
    expect(options[0]).toHaveTextContent(/Trabalho\s*Lin Wei <work@example.com>$/)
    expect(options[1]).toHaveTextContent(/Pessoal\s*me@home.example$/)
    expect(options[0]).toHaveAttribute('aria-selected', 'true')
  })

  it('is plain text with one account, read as De: <name>', async () => {
    setup()
    await body()
    expect(within(headerRows()).getByRole('group', { name: 'De: Trabalho' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'De' })).not.toBeInTheDocument()
  })

  const alias = (address: string, extra: Partial<SenderIdentity> = {}): SenderIdentity => ({
    id: `id-${address}`, accountId: account.id, address, senderName: null, replyTo: null,
    signature: { mode: 'followAccount' }, smtp: null, sentFolder: null, template: [], bcc: [], isWildcard: false, hidden: false, isPrimary: false, isDefault: false, ...extra,
  })
  const primary: SenderIdentity = { ...alias(account.emailAddress), id: null, isPrimary: true, isDefault: true }

  it.each(['untrusted account', 'signed-out account', 'untrusted alias', 'missing alias password'])(
    'checks the resolved wildcard alias server before sending (%s)', async (scenario) => {
      const auth = exampleAccount().authentication
      const oauth = { id: 'grant', generation: 1, trust: 'trusted' as const, credentialConfigured: false }
      const owner: Account = { ...account, authentication: scenario === 'signed-out account' ? {
        kind: 'oauth2', state: 'needsReauthorization', imap: oauth, smtp: oauth,
        configuration: { providerId: 'test', issuer: 'issuer', clientRegistrationId: 'client', authorizationSubject: null, targetMailboxResource: null },
      } : { ...auth, smtp: { ...auth.smtp, trust: scenario === 'untrusted account' ? 'needsConfirmation' : 'trusted' } } }
      const identity = alias('*@relay.test', { isWildcard: true, smtp: { ...account.smtp,
        trust: scenario === 'untrusted alias' ? 'needsConfirmation' : 'trusted', passwordConfigured: scenario !== 'missing alias password' } })
      setup(draft({ senderAddress: 'desk@relay.test', subject: 'Project', to: [li] }), [owner], { identities: [primary, identity] })
      await body()
      await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
      if (scenario.endsWith('account')) expect(await screen.findByRole('button', { name: 'Confirmar envio' })).toBeVisible()
      else expect(await screen.findByRole('alert')).toHaveTextContent('Verifique a senha do servidor de saída deste alias')
    })

  it('lists an account\'s aliases under its name and saves the chosen address', async () => {
    const { client } = setup(draft(), [account], {
      identities: [primary, alias('sales@example.com', { senderName: 'Vendas' }), alias('secret@example.com', { hidden: true })],
    })
    await body()
    const picker = await screen.findByRole('combobox', { name: 'De' })
    await userEvent.click(picker)
    const options = await screen.findAllByRole('option')
    // The hidden alias is not offered; the others show what recipients will see.
    expect(options.map((option) => option.textContent)).toEqual(['Lin Wei <work@example.com>', 'Vendas <sales@example.com>'])
    await userEvent.click(options[1])
    expect(picker).toHaveTextContent('Trabalhosales@example.com')
    await waitFor(() => expect(client.updateDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({ accountId: account.id, senderAddress: 'sales@example.com' })), { timeout: 3000 })

    await userEvent.click(picker)
    await userEvent.click((await screen.findAllByRole('option'))[0])
    await waitFor(() => expect(client.updateDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({ senderAddress: null })), { timeout: 3000 })
  })

  it('keeps showing a hidden alias the draft already uses', async () => {
    setup(draft({ senderAddress: 'secret@example.com' }), [account], { identities: [primary, alias('secret@example.com', { hidden: true })] })
    await body()
    const picker = await screen.findByRole('combobox', { name: 'De' })
    expect(picker).toHaveTextContent('Trabalhosecret@example.com')
    await userEvent.click(picker)
    expect(await screen.findAllByRole('option')).toHaveLength(2)
  })

  it('asks for a new sender when the draft\'s alias was removed', async () => {
    setup(draft({ senderAddress: 'gone@example.com' }), [account], { identities: [primary] })
    await body()
    const picker = await screen.findByRole('combobox', { name: 'De' })
    await waitFor(() => expect(picker).toHaveTextContent('Escolher conta de envio'))
    expect(picker).not.toHaveTextContent('gone@example.com')
  })

  it('saves only a confirmed, valid concrete address from a wildcard', async () => {
    const { client } = setup(draft({ to: [li] }), [account, personal], {
      identities: [primary, alias('*@team.example', { accountId: personal.id, isWildcard: true, signature: { mode: 'specific', signatureId: 'team-signature' } })],
    })
    client.applyDraftSignature.mockResolvedValue(draft({ accountId: personal.id, senderAddress: 'Sales+tag@team.example', revision: 3 }))
    await body()
    const picker = await screen.findByRole('combobox', { name: 'De' })
    await userEvent.click(picker)
    await userEvent.click(await screen.findByRole('option', { name: 'Qualquer endereço @team.example' }))
    const local = await screen.findByRole('textbox', { name: 'Endereço antes de @' })
    await waitFor(() => expect(local).toHaveFocus())
    await userEvent.type(local, 'bad..name{Enter}')
    expect(local).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent('Digite um endereço válido antes de @.')
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
    expect(client.updateDraft).not.toHaveBeenCalled()
    await userEvent.clear(local)
    await userEvent.type(local, 'Sales+tag{Enter}')
    expect(picker).toHaveTextContent('PessoalSales+tag@team.example')
    await waitFor(() => expect(client.updateDraft).toHaveBeenLastCalledWith(expect.objectContaining({
      accountId: personal.id, senderAddress: 'Sales+tag@team.example',
    })), { timeout: 3000 })
    expect(client.applyDraftSignature).toHaveBeenCalledWith({ draftId: DRAFT_ID, expectedRevision: 2, signatureId: 'team-signature' })
  })

  it('marks the current hidden wildcard and resolves an exact alias on blur', async () => {
    const { client } = setup(draft({ senderAddress: 'Desk@example.com' }), [account], {
      identities: [primary, alias('*@example.com', { hidden: true, isWildcard: true, bcc: ['archive@a.test'] }),
        alias('Sales@example.com', { bcc: ['sales@a.test'] })],
    })
    await body()
    const picker = await screen.findByRole('combobox', { name: 'De' })
    expect(picker).toHaveTextContent('TrabalhoDesk@example.com')
    expect(await screen.findByText('Cco automático para archive@a.test')).toBeInTheDocument()
    await userEvent.click(picker)
    expect(await screen.findByRole('option', { name: /Desk@example.com/ })).toHaveAttribute('aria-selected', 'true')
    await userEvent.click(screen.getByRole('option', { name: 'Qualquer endereço @example.com' }))
    const local = await screen.findByRole('textbox', { name: 'Endereço antes de @' })
    expect(local).toHaveValue('Desk')
    await userEvent.clear(local)
    await userEvent.type(local, 'sales')
    await userEvent.tab()
    expect(picker).toHaveTextContent('Sales@example.com')
    expect(screen.getByText('Cco automático para sales@a.test')).toBeInTheDocument()
    await waitFor(() => expect(client.updateDraft).toHaveBeenLastCalledWith(expect.objectContaining({
      senderAddress: 'Sales@example.com',
    })), { timeout: 3000 })
  })

  it.each(['rename', 'hide', 'delete'])('cancels pending wildcard input on %s and never revives it', async (change) => {
    const wildcard = alias('*@team.test', { isWildcard: true })
    const { client } = setup(draft({ to: [li] }), [account], { identities: [primary, wildcard] })
    await body()
    const open = async () => {
      await userEvent.click(await screen.findByRole('combobox', { name: 'De' }))
      await userEvent.click(await screen.findByRole('option', { name: 'Qualquer endereço @team.test' }))
      return screen.findByRole('textbox', { name: 'Endereço antes de @' })
    }
    const local = await open()
    await userEvent.type(local, 'Unconfirmed')
    const changed = client.onIdentitiesChanged.mock.calls.at(-1)![0]
    await act(async () => changed(change === 'delete' ? [primary] : [primary, change === 'hide'
      ? { ...wildcard, hidden: true } : { ...wildcard, address: '*@other.test' }]))
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Endereço antes de @' })).toBeNull())
    await act(async () => changed([primary, wildcard]))
    await screen.findByRole('combobox', { name: 'De' })
    expect(screen.queryByRole('textbox', { name: 'Endereço antes de @' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled()
    expect(await open()).toHaveValue('')
    expect(client.updateDraft).not.toHaveBeenCalled()
  })

  it.each(['sender switch', 'manual selection'])('keeps edits and signature images when a %s response arrives late', async (mode) => {
    const image = '<img src="cid:stamp@team.test">'
    const signature = '<div data-unificamail-signature="team-signature"><p>Team' + image + '</p></div>'
    const oldSignature = mode === 'manual selection' ? '<div data-unificamail-signature="old"><p>Old signature</p></div>' : ''
    const initial = draft({ subject: 'Before', bodyHtml: '<p>Original</p>' + oldSignature, untouchedFingerprint: untouchedFingerprint('', '') })
    const { client } = setup(initial, [account], {
      identities: [primary, alias('help@team.test', { signature: { mode: 'specific', signatureId: 'team-signature' } })],
      signatures: [{ id: 'team-signature', name: 'Team', bodyHtml: '<p>Team</p>', bodyText: 'Team', editorMode: 'visual', images: [], isDefault: false, createdAt: '', updatedAt: '' }],
    })
    const editor = await body()
    let finish!: (draft: Draft) => void
    client.applyDraftSignature.mockImplementation(() => new Promise((resolve) => { finish = resolve }))
    if (mode === 'sender switch') {
      await userEvent.click(await screen.findByRole('combobox', { name: 'De' }))
      await userEvent.click(await screen.findByRole('option', { name: /help@team.test/ }))
    } else {
      await userEvent.click(screen.getByRole('button', { name: 'Escolher assinatura' }))
      await userEvent.click(await screen.findByRole('menuitem', { name: 'Team' }))
    }
    await waitFor(() => expect(client.applyDraftSignature).toHaveBeenCalledTimes(1))
    const revision = client.applyDraftSignature.mock.calls[0][0].expectedRevision + 1
    const subject = screen.getByRole('textbox', { name: 'Assunto' })
    fireEvent.change(subject, { target: { value: 'Latest subject' } })
    await userEvent.type(screen.getByRole('combobox', { name: 'Para' }), 'someone@example.org{Enter}')
    fireEvent.change(editor, { target: { value: '<p>New text</p>' + oldSignature } })
    await act(async () => finish({ ...initial, revision, bodyHtml: '<p>Original</p>' + signature,
      attachments: [{ id: 'image', fileName: 'stamp.png', mediaType: 'image/png', contentId: 'stamp@team.test', inline: true, size: 64, origin: 'user', fromTemplate: false }] }))
    expect(subject).toHaveValue('Latest subject')
    const html = (editor as HTMLTextAreaElement).value
    expect(html).toContain('<p>New text</p>')
    expect(html).toContain(signature)
    expect(html).not.toContain('Old signature')
    await waitFor(() => expect(client.updateDraft).toHaveBeenLastCalledWith(expect.objectContaining({
      expectedRevision: revision, subject: 'Latest subject', bodyHtml: html,
      to: [{ name: null, address: 'someone@example.org' }],
    })), { timeout: 3000 })
  })

  it('does not append a default signature when switching sender on an edit-as-new draft', async () => {
    const { client } = setup(draft({ subject: 'Weekly report', bodyHtml: '<p>Original body</p>' }), [account], {
      identities: [primary, alias('help@team.test', { signature: { mode: 'specific', signatureId: 'team-signature' } })],
      signatures: [{ id: 'team-signature', name: 'Team', bodyHtml: '<p>Team</p>', bodyText: 'Team', editorMode: 'visual', images: [], isDefault: false, createdAt: '', updatedAt: '' }],
    })
    await body()
    await userEvent.click(await screen.findByRole('combobox', { name: '发件人' }))
    await userEvent.click(await screen.findByRole('option', { name: /help@team.test/ }))
    await waitFor(() => expect(client.updateDraft).toHaveBeenLastCalledWith(expect.objectContaining({ senderAddress: 'help@team.test' })))
    expect(client.applyDraftSignature).not.toHaveBeenCalled()
  })

  it('does not append a default signature when switching sender on an empty-body edit-as-new draft', async () => {
    const { client } = setup(draft({ subject: 'Attachment only', bodyHtml: '', sourceEmailId: 'mail-1' }), [account], {
      identities: [primary, alias('help@team.test', { signature: { mode: 'specific', signatureId: 'team-signature' } })],
      signatures: [{ id: 'team-signature', name: 'Team', bodyHtml: '<p>Team</p>', bodyText: 'Team', editorMode: 'visual', images: [], isDefault: false, createdAt: '', updatedAt: '' }],
    })
    await body()
    await userEvent.click(await screen.findByRole('combobox', { name: '发件人' }))
    await userEvent.click(await screen.findByRole('option', { name: /help@team.test/ }))
    await waitFor(() => expect(client.updateDraft).toHaveBeenLastCalledWith(expect.objectContaining({ senderAddress: 'help@team.test' })))
    expect(client.applyDraftSignature).not.toHaveBeenCalled()
  })

  it('still applies the switched sender default signature on an empty-body mailto-style draft', async () => {
    const { client } = setup(draft({ to: [li], subject: 'Inquiry', bodyHtml: '', untouchedFingerprint: null, sourceEmailId: null }), [account], {
      identities: [primary, alias('help@team.test', { signature: { mode: 'specific', signatureId: 'team-signature' } })],
      signatures: [{ id: 'team-signature', name: 'Team', bodyHtml: '<p>Team</p>', bodyText: 'Team', editorMode: 'visual', images: [], isDefault: false, createdAt: '', updatedAt: '' }],
    })
    client.applyDraftSignature.mockResolvedValue(draft({
      to: [li],
      subject: 'Inquiry',
      senderAddress: 'help@team.test',
      bodyHtml: '<div data-unificamail-signature="team-signature"><p>Team</p></div>',
      revision: 3,
    }))
    await body()
    await userEvent.click(await screen.findByRole('combobox', { name: '发件人' }))
    await userEvent.click(await screen.findByRole('option', { name: /help@team.test/ }))
    await waitFor(() => expect(client.applyDraftSignature).toHaveBeenCalledWith({ draftId: DRAFT_ID, expectedRevision: 2, signatureId: 'team-signature' }))
  })

  it('shows the primary auto-Bcc count and full tooltip only in the expanded header', async () => {
    setup(draft({ to: [li] }), [account], { identities: [{ ...primary, bcc: ['one@example.net', 'two@example.net'] }] })
    const hint = await screen.findByRole('button', { name: 'Cco automático para 2 destinatários' })
    await userEvent.hover(hint)
    expect(await screen.findByText('one@example.net, two@example.net', { selector: '[data-slot="tooltip-content"]' })).toBeInTheDocument()
    fireEvent.focus(await body())
    await waitFor(() => expect(rowsCollapsed()).toBe(true))
    expect(screen.queryByText('Cco automático para 2 destinatários')).toBeNull()
  })

  it('puts the MCP note and the host controls at the end of the From row', async () => {
    setup(draft({ origin: 'mcp' }), [account], { headerActions: <button type="button">Fechar janela</button> })
    await body()
    const fromRow = document.getElementById('composer-from-label')!.parentElement!
    expect(within(fromRow).getByText('Criado via MCP')).toBeInTheDocument()
    const actions = document.querySelector('[data-slot="composer-header-actions"]') as HTMLElement
    expect(within(actions).getByRole('button', { name: 'Fechar janela' })).toBeInTheDocument()
  })
})

describe('Cc and Bcc rows', () => {
  it('open and take focus with Cmd/Ctrl+Alt+C and +B, matched by physical key', async () => {
    setup()
    await body()
    const subject = screen.getByRole('textbox', { name: 'Assunto' })
    // macOS Option changes the character (ç), so only `code` identifies the key.
    fireEvent.keyDown(subject, { key: 'ç', code: 'KeyC', metaKey: true, altKey: true })
    expect(await screen.findByRole('combobox', { name: 'Cc' })).toHaveFocus()
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Cc' }), { key: 'b', code: 'KeyB', ctrlKey: true, altKey: true })
    expect(await screen.findByRole('combobox', { name: 'Cco' })).toHaveFocus()
    // Already open: the shortcut only moves focus.
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Cco' }), { key: 'c', code: 'KeyC', ctrlKey: true, altKey: true })
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Cc' })).toHaveFocus())
  })

  it('leave AltGr (Ctrl+Alt on Windows layouts) typing alone', async () => {
    setup()
    await body()
    const subject = screen.getByRole('textbox', { name: 'Assunto' })
    const event = createEvent.keyDown(subject, { key: 'ć', code: 'KeyC', ctrlKey: true, altKey: true, modifierAltGraph: true })
    fireEvent(subject, event)
    expect(event.defaultPrevented).toBe(false)
    expect(screen.queryByRole('combobox', { name: 'Cc' })).not.toBeInTheDocument()
  })

  it('reach the shortcut before the body editor does', async () => {
    setup()
    const text = await body()
    const event = createEvent.keyDown(text, { key: 'ç', code: 'KeyC', metaKey: true, altKey: true })
    const inner = vi.fn()
    text.addEventListener('keydown', inner)
    fireEvent(text, event)
    expect(inner).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(true)
    expect(await screen.findByRole('combobox', { name: 'Cc' })).toHaveFocus()
  })

  it('show the shortcut in the toggle tooltips', async () => {
    setup()
    await body()
    await userEvent.hover(screen.getByRole('button', { name: 'Cco' }))
    // The platform's own modifier, never both.
    expect(await screen.findByText(`Cco (${MOD_KEY}+Alt+B)`)).toBeInTheDocument()
  })

  it('fold away when left empty, and stay when they have an address', async () => {
    setup()
    await body()
    await userEvent.click(screen.getByRole('button', { name: 'Cc' }))
    expect(screen.getByRole('combobox', { name: 'Cc' })).toHaveFocus()
    await userEvent.click(screen.getByRole('textbox', { name: 'Assunto' }))
    expect(screen.queryByRole('combobox', { name: 'Cc' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Cc' }))
    await userEvent.type(screen.getByRole('combobox', { name: 'Cc' }), 'c@x.com')
    await userEvent.click(screen.getByRole('textbox', { name: 'Assunto' }))
    expect(screen.getByRole('combobox', { name: 'Cc' })).toBeInTheDocument()
  })

  it('keep a draft’s Cc row open while its last address is removed, then fold once left', async () => {
    setup(draft({ cc: [li] }))
    const cc = await screen.findByRole('combobox', { name: 'Cc' })
    await userEvent.click(cc)
    await userEvent.keyboard('{Backspace}')
    expect(cc).toBeInTheDocument()
    await userEvent.click(screen.getByRole('textbox', { name: 'Assunto' }))
    expect(screen.queryByRole('combobox', { name: 'Cc' })).not.toBeInTheDocument()
  })
})

describe('moving recipients', () => {
  it('moves a chip to another row from its menu, keeping one copy and opening the row', async () => {
    const { client } = setup(draft({ to: [zhang, li], bcc: [li] }))
    await body()
    fireEvent.contextMenu(within(headerRows()).getByRole('button', { name: 'Alex' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Mover para Cc' }))
    const cc = screen.getByRole('combobox', { name: 'Cc' }).closest('[data-slot="recipient-field"]') as HTMLElement
    expect(within(cc).getByRole('button', { name: 'Alex' })).toBeInTheDocument()

    fireEvent.contextMenu(within(headerRows()).getAllByRole('button', { name: 'li@example.org' })[0])
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Mover para Cco' }))
    const bcc = screen.getByRole('combobox', { name: 'Cco' }).closest('[data-slot="recipient-field"]') as HTMLElement
    expect(within(bcc).getAllByRole('button', { name: 'li@example.org' })).toHaveLength(1)

    // The Cc row was emptied from elsewhere, so it folds away.
    fireEvent.contextMenu(within(cc).getByRole('button', { name: 'Alex' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Mover para Para' }))
    expect(screen.queryByRole('combobox', { name: 'Cc' })).not.toBeInTheDocument()
    await waitFor(() => expect(client.updateDraft).toHaveBeenLastCalledWith(expect.objectContaining({ to: [zhang], cc: [], bcc: [li] })), { timeout: 3000 })
  })
})

describe('header collapse', () => {
  it('folds sender and recipients into one line while the body has keyboard focus, keeping the subject', async () => {
    setup(draft({ to: [zhang, li], cc: [wang], subject: 'Relatório semanal' }))
    const text = await body()
    expect(rowsCollapsed()).toBe(false)
    act(() => text.focus())
    expect(rowsCollapsed()).toBe(true)
    // Nothing the user did caused it (a reply opens with the body focused), so it does not animate.
    expect(headerRows().className).not.toContain('transition')
    expect(headerRows().firstElementChild).toHaveAttribute('inert')
    expect(summary()).toHaveAccessibleName('Mostrar remetente e destinatários: Trabalho → Alex, li@example.org · Cc 1')
    expect(summary().parentElement).not.toHaveAttribute('inert')
    expect(screen.getByRole('textbox', { name: 'Assunto' })).toBeVisible()
    // The subject is part of the header that stays; focusing it keeps the summary.
    act(() => screen.getByRole('textbox', { name: 'Assunto' }).focus())
    expect(rowsCollapsed()).toBe(true)
  })

  it('shows Cc count clearly in the collapsed summary and reveals all Cc chips when expanded', async () => {
    const cc1 = { name: 'Copia Um', address: 'cc1@example.com' }
    const cc2 = { name: 'Copia Dois', address: 'cc2@example.com' }
    const cc3 = { name: 'Copia Tres', address: 'cc3@example.com' }
    setup(draft({ kind: 'replyAll', to: [zhang], cc: [cc1, cc2, cc3], subject: 'Re: Revisão' }))
    const text = await body()
    act(() => text.focus())
    expect(rowsCollapsed()).toBe(true)
    expect(summary()).toHaveAccessibleName('Mostrar remetente e destinatários: Trabalho → Alex · Cc 3')

    await userEvent.click(summary())
    expect(rowsCollapsed()).toBe(false)
    expect(screen.getByRole('combobox', { name: 'Cc' })).toBeVisible()
    expect(screen.getByText('Copia Um')).toBeInTheDocument()
    expect(screen.getByText('Copia Tres')).toBeInTheDocument()
  })

  it('waits for a click to finish before folding, so the text under the pointer stays put', async () => {
    setup(draft({ to: [zhang] }))
    const text = await body()
    await userEvent.click(text)
    expect(rowsCollapsed()).toBe(false)
    await waitFor(() => expect(rowsCollapsed()).toBe(true), { timeout: 2000 })
    expect(headerRows().className).toContain('duration-150')
  })

  it('folds at once when typing starts after a click', async () => {
    setup(draft({ to: [zhang] }))
    const text = await body()
    await userEvent.click(text)
    await userEvent.keyboard('a')
    expect(rowsCollapsed()).toBe(true)
  })

  it('expands from the summary by click or Enter and puts focus in the To field', async () => {
    setup(draft({ to: [zhang] }))
    const text = await body()
    act(() => text.focus())
    await userEvent.click(summary())
    expect(rowsCollapsed()).toBe(false)
    expect(screen.getByRole('combobox', { name: 'Para' })).toHaveFocus()

    act(() => text.focus())
    act(() => summary().focus())
    await userEvent.keyboard('{Enter}')
    expect(rowsCollapsed()).toBe(false)
    expect(screen.getByRole('combobox', { name: 'Para' })).toHaveFocus()
  })

  it('expands for the Cc shortcut', async () => {
    setup(draft({ to: [zhang] }))
    const text = await body()
    act(() => text.focus())
    fireEvent.keyDown(text, { key: 'ç', code: 'KeyC', metaKey: true, altKey: true })
    expect(rowsCollapsed()).toBe(false)
    expect(await screen.findByRole('combobox', { name: 'Cc' })).toHaveFocus()
  })

  it('stays expanded without recipients, with an invalid address or with an error showing', async () => {
    const first = setup()
    let text = await body()
    act(() => text.focus())
    expect(rowsCollapsed()).toBe(false)
    first.view.unmount()

    const second = setup()
    text = await body()
    await userEvent.type(screen.getByRole('combobox', { name: 'Para' }), 'nope,')
    act(() => text.focus())
    expect(rowsCollapsed()).toBe(false)
    second.view.unmount()

    setup(draft({ to: [zhang] }), [exampleAccount({ id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' })])
    text = await body()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    act(() => text.focus())
    expect(rowsCollapsed()).toBe(false)
  })
})

describe('forgotten attachment reminder', () => {
  const file = { id: 'a1', fileName: 'relatorio.pdf', mediaType: 'application/pdf', size: 2048, origin: 'user' as const, inline: false, contentId: null, fromTemplate: false }
  const reminder = () => document.querySelector('[data-slot="attachment-reminder"]') as HTMLElement | null
  const sendButton = () => document.querySelector('[data-stage]') as HTMLElement

  it('stops the first press when the body mentions an attachment and none is added', async () => {
    const { client } = setup(draft({ to: [zhang], subject: 'Orçamento', bodyHtml: '<p>The quote is attached.</p>' }))
    await body()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(await screen.findByText('Você mencionou um anexo, mas ainda não adicionou nenhum')).toBeInTheDocument()
    expect(sendButton()).toHaveAttribute('data-stage', 'idle')
    expect(client.queueSend).not.toHaveBeenCalled()
  })

  it('checks a new message’s subject too, in either language, and ignores inline images', async () => {
    setup(draft({ to: [zhang], subject: 'Contract attached', attachments: [{ ...file, inline: true, contentId: 'c1', fromTemplate: false }] }))
    await body()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(await screen.findByText('Você mencionou um anexo, mas ainda não adicionou nenhum')).toBeInTheDocument()
  })

  it('does not ask when a file is attached, or when only the quoted original mentions one', async () => {
    const first = setup(draft({ to: [zhang], bodyHtml: '<p>See attached</p>', attachments: [file] }))
    await body()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    await waitFor(() => expect(sendButton()).toHaveAttribute('data-stage', 'confirm'))
    expect(reminder()).toBeNull()
    first.view.unmount()

    setup(draft({ kind: 'reply', to: [zhang], subject: 'Re: Orçamento', bodyHtml: '<p>Recebido, obrigado</p><p>Em segunda-feira, Alex escreveu:</p><blockquote><p>The quote is attached</p></blockquote>' }))
    await body()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    await waitFor(() => expect(sendButton()).toHaveAttribute('data-stage', 'confirm'))
    expect(reminder()).toBeNull()
  })

  it('checks a forward above its header only, and never an inherited subject', async () => {
    const original = '<p></p><p>---------- Mensagem encaminhada ----------</p><p>De: Alex</p><p>Assunto: Contract attached</p><p>The contract is attached</p>'
    const first = setup(draft({ kind: 'forward', to: [zhang], subject: 'Fwd: Contract attached', bodyHtml: `<p>Dê uma olhada</p>${original}` }))
    await body()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    await waitFor(() => expect(sendButton()).toHaveAttribute('data-stage', 'confirm'))
    expect(reminder()).toBeNull()
    first.view.unmount()

    setup(draft({ kind: 'forward', to: [zhang], subject: 'Fwd: Contrato', bodyHtml: `<p>My notes are attached</p>${original}` }))
    await body()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(await screen.findByText('Você mencionou um anexo, mas ainda não adicionou nenhum')).toBeInTheDocument()
  })

  it('sits in its own row above the bottom bar, leaving the save status there', async () => {
    setup(draft({ to: [zhang], bodyHtml: '<p>The contract is attached</p>' }))
    await body()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(reminder()!.nextElementSibling).toContainElement(sendButton())
    expect(reminder()).toHaveTextContent('Você mencionou um anexo, mas ainda não adicionou nenhumAdicionar anexoEnviar mesmo assim')
    expect(status()).toBeVisible()
  })

  it('Enviar mesmo assim goes straight to the confirm stage, which still needs the second press', async () => {
    const { client } = setup(draft({ to: [zhang], bodyHtml: '<p>Please see the enclosed form.</p>' }))
    await body()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    await userEvent.click(within(reminder()!).getByRole('button', { name: 'Enviar mesmo assim' }))
    await waitFor(() => expect(sendButton()).toHaveAttribute('data-stage', 'confirm'))
    expect(sendButton()).toHaveFocus()
    expect(reminder()).toBeNull()
    expect(client.queueSend).not.toHaveBeenCalled()
    await new Promise((resolve) => setTimeout(resolve, 450))
    await userEvent.click(sendButton())
    expect(client.queueSend).toHaveBeenCalledTimes(1)
  })

  it('Adicionar anexo opens the picker; once a file is added the notice goes and the button stays at Enviar', async () => {
    const { client } = setup(draft({ to: [zhang], bodyHtml: '<p>The contract is attached</p>' }))
    await body()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    client.addAttachments.mockResolvedValue(draft({ revision: 2, to: [zhang], bodyHtml: '<p>The contract is attached</p>', attachments: [file] }))
    await userEvent.click(within(reminder()!).getByRole('button', { name: 'Adicionar anexo' }))
    expect(client.addAttachments).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(reminder()).toBeNull())
    expect(sendButton()).toHaveAttribute('data-stage', 'idle')
  })

  it('goes away on any edit and is checked again on the next press', async () => {
    setup(draft({ to: [zhang], bodyHtml: '<p>The contract is attached</p>' }))
    const text = await body()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(reminder()).not.toBeNull()
    fireEvent.change(text, { target: { value: '<p>The contract is attached!</p>' } })
    expect(reminder()).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(reminder()).not.toBeNull()
  })
})

describe('recipient suggestions in the composer', () => {
  it('asks the client, leaves out addresses in any row and keeps the header open while picking', async () => {
    const { client } = setup(draft({ cc: [li] }))
    await body()
    client.suggestContacts.mockResolvedValue([{ name: null, address: 'li@example.org' }, { name: 'Lily', address: 'lily@example.com' }])
    await userEvent.type(screen.getByRole('combobox', { name: 'Para' }), 'li')
    const list = await screen.findByRole('listbox')
    expect(client.suggestContacts).toHaveBeenCalledWith('li', expect.any(Number), true)
    expect(within(list).getAllByRole('option').map((option) => option.textContent)).toEqual(['Lilylily@example.com'])
    await userEvent.click(within(list).getByRole('option'))
    const to = screen.getByRole('combobox', { name: 'Para' }).closest('[data-slot="recipient-field"]') as HTMLElement
    expect(within(to).getByRole('button', { name: 'Lily' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Para' })).toHaveFocus()
    expect(rowsCollapsed()).toBe(false)
  })
})
