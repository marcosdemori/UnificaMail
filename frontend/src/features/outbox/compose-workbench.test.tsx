import { act, fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Toaster, toast } from '@/components/ui/toast'
import { i18n } from '@/i18n'
import { TooltipProvider } from '@/components/ui/tooltip'
import { exampleAccount, exampleFolderSyncState, exampleSyncState, testClient } from '@/features/accounts/test-fixtures'
import { Workbench } from '@/features/mail/workbench'
import type { Draft, DraftChanged, DraftSummary, EmailDetail, EmailSummary, Folder, OutboxChanged, OutboxItem } from '@/generated/accounts'
import { UnificaMailClientError } from '@/lib/unificamail-client'
import { withTitleBar } from '@/test/title-bar'
import { OutboxDetail } from './compose-details'

vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => true, convertFileSrc: () => 'unificamail-body://localhost/' }))

const account = exampleAccount()
const inbox: Folder = { id: 'inbox', accountId: account.id, parentId: null, name: 'INBOX', role: 'inbox', selectable: true, countsKnown: true, unreadCount: 0, totalCount: 1, archivedCount: 0, origin: 'remote', archivedUnreadCount: 0 }
const mail: EmailSummary = {
  senderGroup: null,
  id: 'mail-1', accountId: account.id, folderId: 'inbox', subject: 'Plano trimestral', from: { name: 'Camila Duarte', address: 'chen@example.com' }, preview: '',
  receivedAt: '2026-10-18T08:00:00.000Z', isRead: true, isStarred: false, hasAttachment: false, bodyState: 'ready', previewState: 'ready', offlineState: 'offlineReady', pendingChanges: false, matchSnippet: null, to: { addresses: [], total: 0 }, localOnly: false, archived: false,
}
const detail: EmailDetail = { summary: mail, to: [], cc: [], replyTo: [], body: { text: 'mensagem', hasHtml: false, truncated: false, remoteImagesBlocked: 0 }, receivedAs: null, bodyFailure: null, attachments: [] }

function draft(id = '3f2b8c1e-9a4d-4e6f-8b1a-2c3d4e5f6a7b'): Draft {
  return { id, accountId: account.id, senderAddress: null, kind: 'new', origin: 'user', sourceEmailId: null, to: [{ name: null, address: 'li@example.org' }], cc: [], bcc: [], subject: 'Assunto do rascunho', bodyHtml: '<p>Corpo do rascunho</p>', bodyText: 'Corpo do rascunho', inReplyTo: null, references: null, templateId: null, untouchedFingerprint: null, createdAt: '2026-10-23T00:00:00Z', updatedAt: '2026-10-23T00:00:00Z', revision: 2, attachments: [] }
}
const summary = (d: Draft): DraftSummary => ({ id: d.id, accountId: d.accountId, senderAddress: null, kind: d.kind, origin: d.origin, sourceEmailId: null, to: d.to, subject: d.subject, preview: d.bodyText, updatedAt: d.updatedAt, revision: d.revision })

function item(overrides: Partial<OutboxItem> = {}): OutboxItem {
  return {
    id: 'out-1', draftId: 'draft-1', accountId: account.id, senderEmailAddress: account.emailAddress, messageId: '<m@x>', subject: 'E-mail de saída', recipients: ['li@example.org'], recipientCount: 1,
    state: 'queued', notBefore: '2026-10-23T12:00:10.000Z', scheduledAt: null, dataStartedAt: null, attempts: 0, nextAttemptAt: null, firstQueuedAt: '2026-10-23T12:00:00.000Z',
    error: null, acceptedAt: null, serverReply: null, serverCopyMessageId: null, copyStatus: 'notNeeded', copyError: null, resolution: null, supersededBy: null, createdAt: '2026-10-23T12:00:00.000Z', updatedAt: '2026-10-23T12:00:00.000Z', ...overrides,
  }
}

const second = exampleAccount({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', displayName: 'Pessoal', emailAddress: 'me@example.com', mailboxSourceId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' })
const secondInbox: Folder = { ...inbox, id: 'inbox-2', accountId: second.id }
const secondMail: EmailSummary = { ...mail, id: 'mail-2', accountId: second.id, folderId: 'inbox-2', subject: 'Planos do fim de semana' }

function setup(options: { drafts?: Draft[]; outbox?: OutboxItem[]; defaultAccountId?: string; twoAccounts?: boolean } = {}) {
  const client = testClient(options.twoAccounts ? [account, second] : [account])
  if (options.defaultAccountId) {
    const base = client.getSettings.getMockImplementation()!
    const fixed = options.defaultAccountId
    client.getSettings.mockImplementation(async () => {
      const snapshot = await base()
      return { ...snapshot, settings: { ...snapshot.settings, compose: { ...snapshot.settings.compose, defaultAccountId: fixed } } }
    })
  }
  client.listFolders.mockResolvedValue([inbox])
  client.listSyncStates.mockResolvedValue([exampleSyncState({ folders: [exampleFolderSyncState('inbox')] })])
  client.listEmails.mockResolvedValue({ items: [mail], nextCursor: null, coverage: { headersComplete: true, bodiesComplete: true, indexedBodies: 0, syncedAfter: null, syncedBefore: null, windowCapped: false, historyReachedEnd: false } })
  client.getEmail.mockResolvedValue(detail)
  const drafts = options.drafts ?? []
  const outbox = { current: options.outbox ?? [] }
  client.listDrafts.mockImplementation(async () => drafts.map(summary))
  client.getDraft.mockImplementation(async (id) => drafts.find((d) => d.id === id) ?? draft(id))
  client.listOutbox.mockImplementation(async () => structuredClone(outbox.current))
  client.createDraft.mockResolvedValue(draft('11111111-1111-4111-8111-111111111111'))
  client.createDraftFrom.mockResolvedValue(draft('22222222-2222-4222-8222-222222222222'))
  const draftListeners = new Set<(change: DraftChanged) => void>()
  client.onDrafts.mockImplementation((listener) => { draftListeners.add(listener); return () => { draftListeners.delete(listener) } })
  const listeners: {
    outbox: (change: OutboxChanged) => void
    open: (request: { accountId: string; emailId: string | null; outboxId?: string | null }) => void
  } = { outbox: () => undefined, open: () => undefined }
  client.onOutbox.mockImplementation((listener) => { listeners.outbox = listener; return () => undefined })
  client.onNotificationOpen.mockImplementation((listener) => { listeners.open = listener; return () => undefined })
  if (options.twoAccounts) {
    client.listFolders.mockResolvedValue([inbox, secondInbox])
    client.listSyncStates.mockResolvedValue([
      exampleSyncState({ folders: [exampleFolderSyncState('inbox')] }),
      exampleSyncState({ accountId: second.id, mailboxSourceId: second.mailboxSourceId, folders: [exampleFolderSyncState('inbox-2')] }),
    ])
    client.listEmails.mockResolvedValue({ items: [secondMail, mail], nextCursor: null, coverage: { headersComplete: true, bodiesComplete: true, indexedBodies: 0, syncedAfter: null, syncedBefore: null, windowCapped: false, historyReachedEnd: false } })
    client.getEmail.mockImplementation(async (id) => id === secondMail.id ? { ...detail, summary: secondMail } : detail)
  }
  render(withTitleBar(<TooltipProvider><Toaster /><Workbench client={client} /></TooltipProvider>))
  return { client, listeners, outbox, drafts, emitDraft: (change: DraftChanged) => draftListeners.forEach((listener) => listener(change)) }
}

/** The island's rows; navigation items are list items too. */
const rows = (label: string) => within(screen.getByRole('list', { name: label })).getAllByRole('listitem')
const row = async (label: string) => (await screen.findByRole('list', { name: label }) && rows(label)[0])
afterEach(() => vi.restoreAllMocks())

describe('compose entry points', () => {
  it('"Escrever" in the navigation creates a draft for the context account and opens its window', async () => {
    const { client } = setup()
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    await userEvent.click(screen.getByRole('button', { name: 'Escrever' }))
    await waitFor(() => expect(client.openComposer).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111111', true))
    // The unified inbox is not one account, so the host's default applies.
    expect(client.createDraft).toHaveBeenCalledWith(expect.objectContaining({ accountId: null, to: [], subject: '', bodyHtml: '' }))
  })

  it('uses the account of the folder being viewed', async () => {
    const { client } = setup()
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    // One account: the sidebar's Caixa de entrada is the view across accounts, so open the folder itself.
    await userEvent.click(screen.getByRole('button', { name: 'Buscar mensagens' }))
    await userEvent.click(await screen.findByRole('option', { name: `${account.displayName} · Caixa de entrada` }))
    await screen.findByRole('heading', { name: 'Caixa de entrada' })
    await userEvent.click(screen.getByRole('button', { name: 'Escrever' }))
    await waitFor(() => expect(client.createDraft).toHaveBeenCalledWith(expect.objectContaining({ accountId: account.id })))
  })

  it('with no fixed sender, writes from the account of the message open in the unified inbox', async () => {
    const { client } = setup({ twoAccounts: true })
    await userEvent.click(await row('Lista de mensagens'))
    await screen.findByRole('heading', { level: 2, name: 'Planos do fim de semana' })
    await userEvent.click(screen.getByRole('button', { name: 'Escrever' }))
    await waitFor(() => expect(client.createDraft).toHaveBeenCalledWith(expect.objectContaining({ accountId: second.id })))
  })

  it('a fixed sender wins over the open message in the unified inbox', async () => {
    const { client } = setup({ twoAccounts: true, defaultAccountId: account.id })
    await userEvent.click(await row('Lista de mensagens'))
    await screen.findByRole('heading', { level: 2, name: 'Planos do fim de semana' })
    await userEvent.click(screen.getByRole('button', { name: 'Escrever' }))
    await waitFor(() => expect(client.createDraft).toHaveBeenCalledWith(expect.objectContaining({ accountId: null })))
  })

  it('Cmd+N does the same', async () => {
    const { client } = setup()
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    await userEvent.keyboard('{Meta>}n{/Meta}')
    await waitFor(() => expect(client.createDraft).toHaveBeenCalledTimes(1))
    await userEvent.keyboard('{Control>}n{/Control}')
    await waitFor(() => expect(client.createDraft).toHaveBeenCalledTimes(2))
  })

  it('the command palette offers Escrever', async () => {
    const { client } = setup()
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    await userEvent.click(screen.getByRole('button', { name: 'Buscar mensagens' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Escrever' }))
    await waitFor(() => expect(client.createDraft).toHaveBeenCalled())
    await waitFor(() => expect(client.openComposer).toHaveBeenCalled())
  })

  it.each([['Responder', 'reply'], ['Responder a todos', 'replyAll'], ['Encaminhar', 'forward']] as const)('the reader button %s creates a %s draft from the open message', async (label, kind) => {
    const { client } = setup()
    await userEvent.click(await row('Lista de mensagens'))
    await screen.findByRole('heading', { level: 2, name: 'Plano trimestral' })
    await userEvent.click(screen.getByRole('button', { name: label }))
    await waitFor(() => expect(client.createDraftFrom).toHaveBeenCalledWith({ emailId: 'mail-1', kind, clientMutationId: expect.any(String) }))
    await waitFor(() => expect(client.openComposer).toHaveBeenCalledWith('22222222-2222-4222-8222-222222222222', true))
  })

  it('the reader more menu edits the open message as a brand-new mail', async () => {
    const { client } = setup()
    await userEvent.click(await row('Lista de mensagens'))
    await screen.findByRole('heading', { level: 2, name: 'Plano trimestral' })
    await screen.findByText('mensagem')
    const toolbar = screen.getByRole('toolbar', { name: 'Ações da mensagem' })
    // jsdom has no layout, so pointerdown is claimed by the panel resize handle;
    // fireEvent.click opens Base UI menus (see workbench-conversation.test.tsx).
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Mais ações' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Editar como novo' }))
    await waitFor(() => expect(client.createDraftFrom).toHaveBeenCalledWith({ emailId: 'mail-1', kind: 'new', clientMutationId: expect.any(String) }))
    await waitFor(() => expect(client.openComposer).toHaveBeenCalledWith('22222222-2222-4222-8222-222222222222', true))
  })

  it('fetches the body and retries once when the core says bodyNotCached', async () => {
    const { client } = setup()
    client.createDraftFrom.mockRejectedValueOnce(new UnificaMailClientError({ code: 'bodyNotCached', message: 'x', field: null }))
    client.fetchBody.mockResolvedValue(detail)
    await userEvent.click(await row('Lista de mensagens'))
    await screen.findByRole('heading', { level: 2, name: 'Plano trimestral' })
    await userEvent.click(screen.getByRole('button', { name: 'Responder' }))
    await waitFor(() => expect(client.openComposer).toHaveBeenCalledWith('22222222-2222-4222-8222-222222222222', true))
    expect(client.fetchBody).toHaveBeenCalledWith('mail-1')
    expect(client.createDraftFrom).toHaveBeenCalledTimes(2)
    // The retry reuses the mutation id, so a landed first attempt cannot make two drafts.
    expect(client.createDraftFrom.mock.calls[0][0].clientMutationId).toBe(client.createDraftFrom.mock.calls[1][0].clientMutationId)
  })

  it('says so when the body cannot be fetched', async () => {
    const { client } = setup()
    client.createDraftFrom.mockRejectedValue(new UnificaMailClientError({ code: 'bodyNotCached', message: 'x', field: null }))
    client.fetchBody.mockRejectedValue(new UnificaMailClientError({ code: 'storageUnavailable', message: 'Erro de rede', field: null }))
    await userEvent.click(await row('Lista de mensagens'))
    await screen.findByRole('heading', { level: 2, name: 'Plano trimestral' })
    await userEvent.click(screen.getByRole('button', { name: 'Responder' }))
    expect((await screen.findAllByText('Não foi possível abrir o compositor')).length).toBeGreaterThan(0)
    expect(client.openComposer).not.toHaveBeenCalled()
  })
})

describe('drafts and outbox navigation', () => {
  it('always lists Rascunhos without a standing number, and hides Caixa de saída while nothing is unfinished', async () => {
    setup({ drafts: [draft()] })
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    // The count is in the row's tooltip, not a badge that never clears itself.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Rascunhos' })).toHaveAttribute('title', 'Rascunhos · 1 rascunho'))
    expect(screen.getByRole('button', { name: 'Rascunhos' }).closest('li')).not.toHaveTextContent('1')
    expect(screen.queryByRole('button', { name: 'Caixa de saída' })).not.toBeInTheDocument()
  })

  it('shows Caixa de saída with its count once something is queued, sending, failed or unknown', async () => {
    setup({ outbox: [item(), item({ id: 'out-2', draftId: 'draft-2', state: 'failed' })] })
    const outbox = await screen.findByRole('button', { name: 'Caixa de saída' })
    expect(within(outbox.closest('li')!).getByLabelText('2 mensagens pendentes')).toHaveTextContent('2')
  })

  it('marks only drafts created via MCP in the list', async () => {
    const mcp = { ...draft('33333333-3333-4333-8333-333333333333'), origin: 'mcp' as const, subject: 'Rascunho do agente' }
    setup({ drafts: [draft(), mcp] })
    await userEvent.click((await screen.findAllByRole('button', { name: 'Rascunhos' }))[0])
    await screen.findByRole('list', { name: 'Lista de rascunhos' })
    const items = rows('Lista de rascunhos')
    expect(items).toHaveLength(2)
    const marked = items.filter((item) => within(item).queryByText('Criado via MCP'))
    expect(marked).toHaveLength(1)
    expect(marked[0]).toHaveTextContent('Rascunho do agente')
  })

  it('marks only drafts created by the built-in AI with Criado por IA', async () => {
    const ai = { ...draft('44444444-4444-4444-8444-444444444444'), origin: 'ai' as const, subject: 'Rascunho de IA' }
    setup({ drafts: [draft(), ai] })
    await userEvent.click((await screen.findAllByRole('button', { name: 'Rascunhos' }))[0])
    await screen.findByRole('list', { name: 'Lista de rascunhos' })
    const items = rows('Lista de rascunhos')
    expect(items).toHaveLength(2)
    const marked = items.filter((item) => within(item).queryByText('Criado por IA'))
    expect(marked).toHaveLength(1)
    expect(marked[0]).toHaveTextContent('Rascunho de IA')
    expect(items.filter((item) => within(item).queryByText('Criado via MCP'))).toHaveLength(0)
  })

  it('lists drafts in the island and shows a preview with Continuar editando and Excluir', async () => {
    const d = draft()
    const { client } = setup({ drafts: [d] })
    await userEvent.click((await screen.findAllByRole('button', { name: 'Rascunhos' }))[0])
    const draftRow = await row('Lista de rascunhos')
    expect(draftRow).toHaveTextContent('Assunto do rascunho')
    await userEvent.click(draftRow)
    expect(await screen.findByRole('heading', { level: 2, name: 'Assunto do rascunho' })).toBeInTheDocument()
    expect(await within(screen.getByRole('article')).findByTitle('Corpo HTML da mensagem')).toHaveAttribute('sandbox', 'allow-scripts')
    expect(client.prepareDraftBody).toHaveBeenCalledWith(d.id, d.revision)
    const edit = screen.getByRole('button', { name: 'Continuar editando' })
    for (let i = 0; i < 40 && document.activeElement !== edit; i++) await userEvent.tab()
    expect(await screen.findByText('Continuar editando')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Continuar editando' }))
    await waitFor(() => expect(client.openComposer).toHaveBeenCalledWith(d.id, false))

    await userEvent.click(screen.getByRole('button', { name: 'Excluir' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(client.deleteDraft).toHaveBeenCalledWith(d.id))
  })

  it('clears the selection instead of showing Este rascunho não existe mais when the selected draft is deleted', async () => {
    const d = draft()
    const { drafts, emitDraft } = setup({ drafts: [d] })
    await userEvent.click((await screen.findAllByRole('button', { name: 'Rascunhos' }))[0])
    await userEvent.click(await row('Lista de rascunhos'))
    await screen.findByRole('heading', { level: 2, name: 'Assunto do rascunho' })
    drafts.splice(0)
    act(() => emitDraft({ draftId: d.id, accountId: account.id, change: 'deleted' }))
    await waitFor(() => expect(screen.queryByRole('heading', { level: 2, name: 'Assunto do rascunho' })).not.toBeInTheDocument())
    expect(screen.queryByText('Este rascunho não existe mais')).not.toBeInTheDocument()
  })
})

async function openOutbox(entry: OutboxItem) {
  const ctx = setup({ outbox: [entry] })
  await userEvent.click(await screen.findByRole('button', { name: 'Caixa de saída' }))
  await userEvent.click(await row('Lista da Caixa de saída'))
  await screen.findByRole('heading', { level: 2, name: entry.subject })
  return ctx
}

describe('outbox items', () => {
  it.each([
    ['notNeeded', 'Não salva no servidor pelo UnificaMail'],
    ['pending', 'Salvando'],
    ['written', 'Salva'],
  ] as const)('accepted: shows the %s copy state', async (copyStatus, label) => {
    await openOutbox(item({ state: 'accepted', copyStatus }))
    expect(await row('Lista da Caixa de saída')).toHaveTextContent('Enviada')
    expect(await row('Lista da Caixa de saída')).toHaveTextContent(label)
    expect(screen.getByRole('region', { name: 'Cópia enviada' })).toHaveTextContent(label)
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument()
  })

  it('retries a failed copy from the main window and refreshes after a background change', async () => {
    const entry = item({ state: 'accepted', copyStatus: 'failed', copyError: 'noFolder' })
    const { client, outbox } = await openOutbox(entry)
    const copy = screen.getByRole('region', { name: 'Cópia enviada' })
    expect(copy).toHaveTextContent('Falha ao salvar')
    expect(copy).toHaveTextContent('Nenhuma pasta Enviados foi encontrada.')
    client.retrySentCopy.mockImplementation(async () => {
      const pending = item({ state: 'accepted', copyStatus: 'pending' })
      outbox.current = [pending]
      return pending
    })
    await userEvent.click(within(copy).getByRole('button', { name: 'Tentar novamente' }))
    expect(client.retrySentCopy).toHaveBeenCalledWith(entry.id)
    expect(client.retryOutboxNow).not.toHaveBeenCalled()
    await waitFor(() => expect(copy).toHaveTextContent('Salvando'))
    expect(within(copy).queryByRole('button')).not.toBeInTheDocument()

    outbox.current = []
    const onCopies = client.onSentCopiesChanged.mock.lastCall![0]
    await act(async () => onCopies({ accountId: account.id }))
    expect(await screen.findByRole('heading', { name: 'Caixa de entrada' })).toBeInTheDocument()
  })

  it('shows the copy error without a retry button when rendered without the main-window action', () => {
    const failed = item({ state: 'accepted', copyStatus: 'failed', copyError: 'sourceChanged' })
    render(<OutboxDetail client={testClient([account])} item={failed} accounts={[account]} onEdit={vi.fn()} />)
    expect(screen.getByText('A caixa de entrada da conta foi alterada.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument()
  })

  it('queued: Desfazer cancels and reopens the composer; Tentar agora only when a retry is scheduled', async () => {
    const { client } = await openOutbox(item())
    client.cancelOutbox.mockResolvedValue(item({ state: 'canceled' }))
    expect(screen.queryByRole('button', { name: 'Tentar agora' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(client.cancelOutbox).toHaveBeenCalledWith('out-1'))
    await waitFor(() => expect(client.openComposer).toHaveBeenCalledWith('draft-1', false))
  })

  it('queued with a scheduled retry offers Tentar agora', async () => {
    const { client } = await openOutbox(item({ attempts: 1, nextAttemptAt: '2026-10-23T12:00:30.000Z', error: { reason: 'connect', smtpCode: null, text: null, rejected: [] } }))
    client.retryOutboxNow.mockResolvedValue(item())
    expect(screen.getByText(/Não foi possível conectar ao servidor de envio/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tentar agora' }))
    await waitFor(() => expect(client.retryOutboxNow).toHaveBeenCalledWith('out-1'))
  })

  it('queued but held for sign-in shows why in the list and the detail instead of a send time', async () => {
    const reason = 'O login da sua caixa de correio expirou. Faça login novamente nas configurações da conta e o envio continuará automaticamente'
    await openOutbox(item({
      scheduledAt: '2026-10-23T12:00:10.000Z',
      error: { reason: 'authorizationRequired', smtpCode: null, text: null, rejected: [] },
    }))
    const listed = screen.getByTitle(reason)
    expect(listed).toHaveTextContent('Aguardando envio')
    expect(listed).toHaveClass('text-amber-600')
    expect(screen.getByText(reason)).toBeInTheDocument()
    expect(screen.queryByText(/Será enviada automaticamente em/)).not.toBeInTheDocument()
    expect(screen.queryByText('Envio agendado')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enviar agora' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tentar agora' })).not.toBeInTheDocument()
  })

  it('failed: shows rejected recipients and the localized reason, and Editar e reenviar opens the draft', async () => {
    const { client } = await openOutbox(item({
      state: 'failed', attempts: 1,
      error: { reason: 'recipientsRejected', smtpCode: 550, text: null, rejected: [{ address: 'bad@example.org', code: 550, text: 'no such user' }] },
    }))
    expect(screen.getByText('O servidor rejeitou alguns destinatários. A mensagem não foi enviada.')).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Destinatários rejeitados' })
    expect(list).toHaveTextContent('bad@example.org')
    expect(list).toHaveTextContent('no such user')
    await userEvent.click(screen.getByRole('button', { name: 'Editar e reenviar' }))
    expect(client.openComposer).toHaveBeenCalledWith('draft-1', false)
  })

  it('failed: Excluir asks first, then deletes the item with its draft', async () => {
    const { client, outbox } = await openOutbox(item({ state: 'failed', attempts: 1, error: { reason: 'permanent', smtpCode: 554, text: 'nope', rejected: [] } }))
    client.deleteFailedOutbox.mockImplementation(async () => { outbox.current = [] })
    await userEvent.click(screen.getByRole('button', { name: 'Excluir' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('A mensagem e seu rascunho serão excluídos deste computador.')
    expect(client.deleteFailedOutbox).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(client.deleteFailedOutbox).toHaveBeenCalledWith('out-1'))
    // The outbox empties and closes once its last item is gone.
    expect(await screen.findByRole('heading', { name: 'Caixa de entrada' })).toBeInTheDocument()
  })

  it('failed without a draft: Excluir still works and says only the message goes', async () => {
    const { client } = await openOutbox(item({ state: 'failed', draftId: null, attempts: 1, error: { reason: 'permanent', smtpCode: 554, text: 'nope', rejected: [] } }))
    client.deleteFailedOutbox.mockResolvedValue(undefined)
    expect(screen.getByRole('button', { name: 'Editar e reenviar' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Excluir' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('A mensagem será removida da Caixa de saída.')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(client.deleteFailedOutbox).toHaveBeenCalledWith('out-1'))
  })

  it('a deleted draft refreshes the outbox, which may have held its failed send', async () => {
    const { client, emitDraft, outbox } = await openOutbox(item({ state: 'failed', attempts: 1, error: { reason: 'permanent', smtpCode: 554, text: 'nope', rejected: [] } }))
    const before = client.listOutbox.mock.calls.length
    outbox.current = []
    await act(async () => emitDraft({ draftId: 'draft-1', accountId: account.id, change: 'deleted' }))
    await waitFor(() => expect(client.listOutbox.mock.calls.length).toBeGreaterThan(before))
    expect(await screen.findByRole('heading', { name: 'Caixa de entrada' })).toBeInTheDocument()
  })

  it('unknown: explains, marks as sent directly, and confirms before a resend', async () => {
    const { client } = await openOutbox(item({ state: 'unknown', error: { reason: 'unknown', smtpCode: null, text: 'connectionLost', rejected: [] } }))
    client.resolveUnknown.mockResolvedValue(item({ state: 'accepted' }))
    expect(screen.getByText('O servidor pode ter recebido esta mensagem')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar que não foi enviada e reenviar' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(client.resolveUnknown).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Marcar como enviada' }))
    await waitFor(() => expect(client.resolveUnknown).toHaveBeenCalledWith({ id: 'out-1', resolution: 'markSent', clientMutationId: expect.any(String) }))

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar que não foi enviada e reenviar' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirmar que não foi enviada e reenviar' }))
    await waitFor(() => expect(client.resolveUnknown).toHaveBeenLastCalledWith({ id: 'out-1', resolution: 'resend', clientMutationId: expect.any(String) }))
  })

  it('hides a failed item whose draft was sent again', async () => {
    setup({ outbox: [
      item({ id: 'old', state: 'failed', createdAt: '2026-10-23T11:00:00.000Z' }),
      item({ id: 'new', state: 'sending', createdAt: '2026-10-23T12:00:00.000Z' }),
    ] })
    await userEvent.click(await screen.findByRole('button', { name: 'Caixa de saída' }))
    await screen.findByRole('list', { name: 'Lista da Caixa de saída' })
    expect(rows('Lista da Caixa de saída')).toHaveLength(1)
  })

  it('falls back to the inbox when the last unfinished item completes', async () => {
    const { listeners, outbox } = await openOutbox(item())
    outbox.current = []
    await act(async () => listeners.outbox({ accountId: account.id, outboxId: 'out-1', draftId: 'draft-1', state: 'accepted', attempts: 1, nextAttemptAt: null, errorReason: null }))
    expect(await screen.findByRole('heading', { name: 'Caixa de entrada' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Caixa de saída' })).not.toBeInTheDocument()
  })
})

describe('send toasts and notifications', () => {
  it('queued with an undo window: "Enviando em N segundos" with Desfazer, which cancels and reopens the composer', async () => {
    const { client, listeners } = setup()
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    const now = Date.now()
    client.getOutbox.mockResolvedValue(item({ firstQueuedAt: new Date(now).toISOString(), notBefore: new Date(now + 10_000).toISOString() }))
    client.cancelOutbox.mockResolvedValue(item({ state: 'canceled' }))
    await act(async () => listeners.outbox({ accountId: account.id, outboxId: 'out-1', draftId: 'draft-1', state: 'queued', attempts: 0, nextAttemptAt: null, errorReason: null }))
    expect((await screen.findAllByText('Enviando em 10 segundos')).length).toBeGreaterThan(0)
    await userEvent.click((await screen.findAllByRole('button', { name: 'Desfazer', hidden: true }))[0])
    await waitFor(() => expect(client.cancelOutbox).toHaveBeenCalledWith('out-1'))
    await waitFor(() => expect(client.openComposer).toHaveBeenCalledWith('draft-1', false))
  })

  it('counts the undo window down by wall clock even while hovered and keeps its initial language', async () => {
    const { client, listeners } = setup()
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2026-10-23T12:00:00.000Z'))
      client.getOutbox.mockResolvedValue(item({
        firstQueuedAt: '2026-10-23T12:00:00.000Z',
        notBefore: '2026-10-23T12:00:05.000Z',
      }))
      await act(async () => {
        listeners.outbox({ accountId: account.id, outboxId: 'out-1', draftId: 'draft-1', state: 'queued', attempts: 0, nextAttemptAt: null, errorReason: null })
        await Promise.resolve()
      })
      expect(screen.getAllByText('Enviando em 5 segundos').length).toBeGreaterThan(0)

      fireEvent.mouseEnter(screen.getByLabelText('Notificações'))
      await act(async () => { await i18n.changeLanguage('en') })
      await act(async () => { await vi.advanceTimersByTimeAsync(1_100) })

      expect(screen.getAllByText('Enviando em 4 segundos').length).toBeGreaterThan(0)
      expect(screen.queryByText('Enviando em 5 segundos')).not.toBeInTheDocument()
      expect(screen.queryByText('Sending in 4 seconds')).not.toBeInTheDocument()
    } finally {
      act(() => toast.close())
      vi.useRealTimers()
    }
  })

  it('ignores a stale getOutbox response when a newer outbox event arrives first', async () => {
    const { client, listeners } = setup()
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    let resolveQueued!: (value: OutboxItem) => void
    client.getOutbox.mockImplementation(() => new Promise((resolve) => { resolveQueued = resolve }))
    const now = Date.now()
    await act(async () => listeners.outbox({ accountId: account.id, outboxId: 'out-1', draftId: 'draft-1', state: 'queued', attempts: 0, nextAttemptAt: null, errorReason: null }))
    await act(async () => listeners.outbox({ accountId: account.id, outboxId: 'out-1', draftId: 'draft-1', state: 'sending', attempts: 1, nextAttemptAt: null, errorReason: null }))
    await act(async () => {
      resolveQueued(item({ firstQueuedAt: new Date(now).toISOString(), notBefore: new Date(now + 10_000).toISOString() }))
      await Promise.resolve()
    })
    expect(screen.queryByText(/Enviando em \d+ segundos/)).not.toBeInTheDocument()
    expect(screen.getAllByText('Enviando…').length).toBeGreaterThan(0)
  })

  it('says it cannot undo once sending has started', async () => {
    const { client, listeners } = setup()
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    const now = Date.now()
    client.getOutbox.mockResolvedValue(item({ firstQueuedAt: new Date(now).toISOString(), notBefore: new Date(now + 10_000).toISOString() }))
    client.cancelOutbox.mockRejectedValue(new UnificaMailClientError({ code: 'alreadySending', message: 'x', field: null }))
    await act(async () => listeners.outbox({ accountId: account.id, outboxId: 'out-1', draftId: 'draft-1', state: 'queued', attempts: 0, nextAttemptAt: null, errorReason: null }))
    await userEvent.click((await screen.findAllByRole('button', { name: 'Desfazer', hidden: true }))[0])
    expect((await screen.findAllByText('O envio já começou e não pode ser desfeito')).length).toBeGreaterThan(0)
    expect(client.openComposer).not.toHaveBeenCalled()
  })

  it('announces sending, sent, failed and unknown; failures link to the outbox item', async () => {
    const { listeners, outbox } = setup({ outbox: [item({ state: 'failed' })] })
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    const emit = (state: OutboxChanged['state'], errorReason: string | null = null) =>
      act(async () => listeners.outbox({ accountId: account.id, outboxId: 'out-1', draftId: 'draft-1', state, attempts: 1, nextAttemptAt: null, errorReason }))
    await emit('sending')
    expect((await screen.findAllByText('Enviando…')).length).toBeGreaterThan(0)
    await emit('accepted')
    expect((await screen.findAllByText('Enviada')).length).toBeGreaterThan(0)
    await emit('failed', 'authRejected')
    expect((await screen.findAllByText(/Falha no envio: O servidor de envio recusou o login/)).length).toBeGreaterThan(0)
    await userEvent.click((await screen.findAllByRole('button', { name: 'Visualizar', hidden: true }))[0])
    expect(await screen.findByRole('heading', { name: 'Caixa de saída' })).toBeInTheDocument()
    expect(outbox.current).toHaveLength(1)
    await emit('unknown')
    expect((await screen.findAllByText('Pode ter sido enviada — confirmação necessária')).length).toBeGreaterThan(0)
  })

  it('selects the outbox item named by a clicked notification', async () => {
    const { listeners } = setup({ outbox: [item({ id: 'out-9', subject: 'E-mail da notificação', state: 'failed' })] })
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    await act(async () => listeners.open({ accountId: account.id, emailId: null, outboxId: 'out-9' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'E-mail da notificação' })).toBeInTheDocument()
    expect(rows('Lista da Caixa de saída')[0]).toHaveAttribute('aria-current', 'true')
  })

  it('queued scheduled item shows scheduled toast with Visualizar instead of undo countdown', async () => {
    const { client, listeners, outbox } = setup()
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    const scheduledTime = new Date(Date.now() + 2 * 3_600_000).toISOString()
    const scheduled = item({ id: 'out-sched', scheduledAt: scheduledTime, notBefore: scheduledTime })
    outbox.current = [scheduled]
    client.getOutbox.mockResolvedValue(scheduled)
    await act(async () => listeners.outbox({ accountId: account.id, outboxId: 'out-sched', draftId: 'draft-1', state: 'queued', attempts: 0, nextAttemptAt: null, errorReason: null }))
    expect((await screen.findAllByText(/Agendada para .+/)).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Desfazer' })).not.toBeInTheDocument()
    await userEvent.click((await screen.findAllByRole('button', { name: 'Visualizar', hidden: true }))[0])
    expect(await screen.findByRole('heading', { name: 'Caixa de saída' })).toBeInTheDocument()
  })
})

describe('scheduled send in outbox', () => {
  const scheduledTime = '2026-12-20T09:00:00.000Z'
  const scheduledItem = (overrides: Partial<OutboxItem> = {}) => item({
    id: 'out-sched',
    subject: 'Relatório agendado',
    scheduledAt: scheduledTime,
    notBefore: scheduledTime,
    ...overrides,
  })

  it('keeps Outbox visible, displays scheduled label in list, and renders icon buttons for edit, cancel, send now, and delete', async () => {
    const { client, outbox } = setup({ outbox: [scheduledItem()] })
    const outboxNav = await screen.findByRole('button', { name: 'Caixa de saída' })
    await userEvent.click(outboxNav)
    const list = await screen.findByRole('list', { name: 'Lista da Caixa de saída' })
    expect(list).toHaveTextContent(/Agendado · /)
    await userEvent.click(rows('Lista da Caixa de saída')[0])

    expect(await screen.findByText(/Será enviada automaticamente em .+ Mantenha o UnificaMail aberto/)).toBeInTheDocument()

    // Send now
    client.sendOutboxNow.mockResolvedValue(scheduledItem({ scheduledAt: null }))
    await userEvent.click(screen.getByRole('button', { name: 'Enviar agora' }))
    await waitFor(() => expect(client.sendOutboxNow).toHaveBeenCalledWith('out-sched'))

    // Cancel schedule (moves back to drafts without opening composer)
    client.cancelOutbox.mockResolvedValue(scheduledItem({ state: 'canceled' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar agendamento' }))
    await waitFor(() => expect(client.cancelOutbox).toHaveBeenCalledWith('out-sched'))
    expect(client.openComposer).not.toHaveBeenCalled()
    expect((await screen.findAllByText('Envio agendado cancelado. A mensagem voltou para Rascunhos.')).length).toBeGreaterThan(0)

    // Re-edit (cancels outbox and opens composer)
    await userEvent.click(screen.getByRole('button', { name: 'Editar mensagem' }))
    await waitFor(() => expect(client.openComposer).toHaveBeenCalledWith('draft-1', false))

    // Delete with confirmation
    client.deleteOutbox.mockImplementation(async () => { outbox.current = [] })
    await userEvent.click(screen.getByRole('button', { name: 'Excluir' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('O envio agendado será cancelado, e a mensagem e seu rascunho serão excluídos deste computador.')
    expect(client.deleteOutbox).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(client.deleteOutbox).toHaveBeenCalledWith('out-sched'))
    expect(await screen.findByRole('heading', { name: 'Caixa de entrada' })).toBeInTheDocument()
  })

  it('hides Enviar agora and shows Tentar agora when a scheduled item enters retry backoff', async () => {
    const { client } = setup({
      outbox: [scheduledItem({
        attempts: 1,
        nextAttemptAt: '2026-12-20T09:05:00.000Z',
        error: { reason: 'connect', smtpCode: null, text: null, rejected: [] },
      })],
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Caixa de saída' }))
    await screen.findByRole('list', { name: 'Lista da Caixa de saída' })
    await userEvent.click(rows('Lista da Caixa de saída')[0])

    expect(screen.queryByRole('button', { name: 'Enviar agora' })).not.toBeInTheDocument()
    client.retryOutboxNow.mockResolvedValue(scheduledItem())
    await userEvent.click(screen.getByRole('button', { name: 'Tentar agora' }))
    await waitFor(() => expect(client.retryOutboxNow).toHaveBeenCalledWith('out-sched'))
  })
})
