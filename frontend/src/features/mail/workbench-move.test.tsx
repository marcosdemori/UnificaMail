import { act, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Account, EmailDetail, EmailPage, EmailSummary, Folder } from '@/generated/accounts'
import { exampleAccount, exampleFolderSyncState, exampleSyncState, testClient } from '@/features/accounts/test-fixtures'
import { Toaster } from '@/components/ui/toast'
import { withTitleBar } from '@/test/title-bar'
import { Workbench } from './workbench'

const account = exampleAccount({ displayName: 'Trabalho' })
function folder(id: string, role: Folder['role'], name = id, parentId: string | null = null): Folder {
  return { id, accountId: account.id, parentId, name, role, selectable: true, countsKnown: true, unreadCount: 0, totalCount: 0, archivedCount: 0, origin: 'remote', archivedUnreadCount: 0 }
}
const inbox = folder('inbox', 'inbox')
const trash = folder('trash', 'trash')
const drafts = folder('drafts', 'drafts', 'Rascunhos')
const projects = folder('projects', 'other', 'Projetos')
const clients = folder('clients', 'other', 'Clientes', 'projects')
const all = [inbox, trash, drafts, projects, clients]

function email(id: string, overrides: Partial<EmailSummary> = {}): EmailSummary {
  return {
    senderGroup: null,
    id, accountId: account.id, folderId: inbox.id, subject: `Mensagem ${id}`,
    from: { name: 'Remetente', address: 'sender@example.com' }, preview: '',
    receivedAt: '2026-10-18T08:00:00.000Z', isRead: true, isStarred: false,
    hasAttachment: false, bodyState: 'ready', previewState: 'ready', offlineState: 'offlineReady', pendingChanges: false, matchSnippet: null, to: { addresses: [], total: 0 }, localOnly: false, archived: false, ...overrides,
  }
}

function page(items: EmailSummary[]): EmailPage {
  return { items, nextCursor: null, coverage: { headersComplete: true, bodiesComplete: false, indexedBodies: 0, syncedAfter: null, syncedBefore: null, windowCapped: false, historyReachedEnd: false } }
}

function detail(summary: EmailSummary): EmailDetail {
  return { summary, to: [], cc: [], replyTo: [], body: null, receivedAs: null, bodyFailure: null, attachments: [] }
}

async function setup(items: EmailSummary[], folderSet?: Folder[]) {
  localStorage.removeItem('unificamail.move.recent')
  const client = testClient([account])
  const listed = folderSet ?? all
  client.listFolders.mockResolvedValue(listed)
  client.listSyncStates.mockResolvedValue([exampleSyncState({ folders: listed.map((row) => exampleFolderSyncState(row.id)) })])
  client.listEmails.mockResolvedValue(page(items))
  client.getEmail.mockImplementation(async (id) => detail(items.find((item) => item.id === id)!))
  const user = userEvent.setup()
  render(<>{withTitleBar(<Workbench client={client} />)}<Toaster /></>)
  await screen.findByRole('list', { name: 'Lista de mensagens' })
  await waitFor(() => expect(client.getSettings).toHaveBeenCalled())
  return { client, user }
}

const rows = () => within(screen.getByRole('list', { name: 'Lista de mensagens' })).getAllByRole('listitem')
const reader = () => within(screen.getByRole('toolbar', { name: 'Ações da mensagem' }))

async function open(user: ReturnType<typeof userEvent.setup>, index: number, subject: string) {
  await user.click(rows()[index])
  expect(await screen.findByRole('heading', { name: subject })).toBeInTheDocument()
  await waitFor(() => expect(reader().getByRole('button', { name: 'Mover para…' })).toBeEnabled())
  act(() => (document.activeElement as HTMLElement | null)?.blur())
}

describe('moving mail to a folder', () => {
  it('picks a folder from the reader toolbar, moves the message and offers undo', async () => {
    const { client, user } = await setup([email('a'), email('b')])
    await open(user, 0, 'Mensagem a')
    await user.click(reader().getByRole('button', { name: 'Mover para…' }))
    const picker = await screen.findByRole('dialog', { name: 'Mover 1 mensagem' })
    // Drafts and the folder the message is in are not offered; subfolders are.
    const options = within(picker).getAllByRole('option').map((option) => [option.textContent, option.getAttribute('aria-disabled')])
    expect(options).toEqual([['Lixeira', 'false'], ['Projetos', 'false'], ['Clientes', 'false']])
    await user.click(within(picker).getByRole('option', { name: 'Clientes' }))
    await waitFor(() => expect(client.moveEmails).toHaveBeenCalledWith(['a'], 'clients', false))
    const toast = await screen.findByText('Movida para “Clientes”')
    await user.click(within(toast.closest('[data-slot="toast"]') ?? document.body).getByRole('button', { name: /^Desfazer$/ }))
    await waitFor(() => expect(client.undoMove).toHaveBeenCalledWith('move-1'))
  })

  it('v opens the picker for the opened message, typing filters and Enter moves; the folder is remembered', async () => {
    const { client, user } = await setup([email('a'), email('b')])
    await open(user, 0, 'Mensagem a')
    await user.keyboard('v')
    const picker = await screen.findByRole('dialog', { name: 'Mover 1 mensagem' })
    await user.keyboard('Proj')
    expect(within(picker).getAllByRole('option').map((option) => option.textContent)).toEqual(['Projetos'])
    await user.keyboard('{Enter}')
    await waitFor(() => expect(client.moveEmails).toHaveBeenCalledWith(['a'], 'projects', false))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Mover 1 mensagem' })).not.toBeInTheDocument())

    await open(user, 1, 'Mensagem b')
    await user.keyboard('v')
    const again = await screen.findByRole('dialog', { name: 'Mover 1 mensagem' })
    // The last target comes first, under "Recent"; Enter takes it.
    expect(within(again).getByText('Recentes')).toBeInTheDocument()
    expect(within(again).getAllByRole('option')[0]).toHaveTextContent('Projetos')
    await user.keyboard('{Enter}')
    await waitFor(() => expect(client.moveEmails).toHaveBeenLastCalledWith(['b'], 'projects', false))
  })

  it('moves mail in Trash back to the inbox in one step', async () => {
    const { client, user } = await setup([email('t', { folderId: trash.id })])
    await user.click(rows()[0])
    expect(await screen.findByRole('heading', { name: 'Mensagem t' })).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: /^Mover para a Caixa de entrada$/ }))
    await waitFor(() => expect(client.moveEmails).toHaveBeenCalledWith(['t'], 'inbox', false))
    expect(await screen.findByText('Movida de volta para a Caixa de entrada')).toBeInTheDocument()
  })

  it('shows no move button for an inbox message outside Trash, and none for a local sent copy', async () => {
    const { user } = await setup([email('a'), email('local', { localOnly: true })])
    await open(user, 0, 'Mensagem a')
    expect(reader().queryByRole('button', { name: /^Mover para a Caixa de entrada$/ })).not.toBeInTheDocument()
    await user.click(rows()[1])
    expect(await screen.findByRole('heading', { name: 'Mensagem local' })).toBeInTheDocument()
    await waitFor(() => expect(reader().queryByRole('button', { name: 'Mover para…' })).not.toBeInTheDocument())
  })

  it('cancelling the picker moves nothing', async () => {
    const { client, user } = await setup([email('a')])
    await open(user, 0, 'Mensagem a')
    await user.keyboard('v')
    await screen.findByRole('dialog', { name: 'Mover 1 mensagem' })
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Mover 1 mensagem' })).not.toBeInTheDocument())
    expect(client.moveEmails).not.toHaveBeenCalled()
  })
})

describe('moving mail into a local folder', () => {
  const pop3: Account = {
    id: 'pop3-account', revision: 1, displayName: 'POP3 Mail', color: null, senderName: null,
    useProviderIcon: false, syncWindow: null, emailAddress: 'alice@example.com', providerId: null,
    mailboxSourceId: 'source-pop3',
    authentication: { kind: 'pop3', pop3: { id: 'auth-p', generation: 1, credentialConfigured: true, trust: 'trusted' } },
    route: { kind: 'inherit' }, routeRevision: 1, defaultRouteRevision: null, connectionStatus: 'unverified',
    createdAt: '2026-10-16T00:00:00Z', updatedAt: '2026-10-16T00:00:00Z', backend: 'pop3',
    pop3: { host: 'pop3.example.com', port: 995, tls: 'implicit', username: 'alice', leaveOnServer: 'keepForever', deleteOnServerWhenDeletedLocally: false, markHistoryReadOnFirstSync: false },
  }
  const remote = (id: string, role: Folder['role'], name = id): Folder => ({
    ...folder(id, role, name), accountId: pop3.id, origin: 'remote',
  })
  const local = (id: string, role: Folder['role'], name = id): Folder => ({
    ...folder(id, role, name), accountId: pop3.id, origin: 'local',
  })
  const pop3Inbox = remote('p-inbox', 'inbox', 'Caixa de entrada')
  const pop3Sent = local('p-sent', 'sent', 'Enviados')
  const pop3Trash = local('p-trash', 'trash', 'Lixeira')
  const pop3Folders = [pop3Inbox, pop3Sent, pop3Trash]

  async function setupPop3(items: EmailSummary[]) {
    localStorage.removeItem('unificamail.move.recent')
    const client = testClient([pop3])
    client.listFolders.mockResolvedValue(pop3Folders)
    client.listSyncStates.mockResolvedValue([])
    client.listEmails.mockResolvedValue(page(items))
    client.getEmail.mockImplementation(async (id) => detail(items.find((item) => item.id === id)!))
    const user = userEvent.setup()
    render(<>{withTitleBar(<Workbench client={client} />)}<Toaster /></>)
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    await waitFor(() => expect(client.getSettings).toHaveBeenCalled())
    return { client, user }
  }

  it('offers only the account’s own folders to POP3 mail', async () => {
    const { client, user } = await setupPop3([{ ...email('p1'), accountId: pop3.id, folderId: pop3Inbox.id }])
    await open(user, 0, 'Mensagem p1')
    await user.click(reader().getByRole('button', { name: 'Mover para…' }))
    const picker = await screen.findByRole('dialog', { name: 'Mover 1 mensagem' })
    const options = within(picker).getAllByRole('option').map((option) => [option.textContent, option.getAttribute('aria-disabled')])
    // The server Inbox is not a target: POP3 has no server folders to file into.
    expect(options).toEqual([['Enviados', 'false'], ['Lixeira', 'false']])
    await user.click(within(picker).getByRole('option', { name: /^Enviados$/ }))
    await waitFor(() => expect(client.moveEmails).toHaveBeenCalledWith(['p1'], 'p-sent', false))
  })

  it('reports a local move without offering an undo, which has nothing to take back', async () => {
    const { client, user } = await setupPop3([{ ...email('p1'), accountId: pop3.id, folderId: pop3Inbox.id }])
    client.moveEmails.mockResolvedValue({ batchId: 'local-1', undoUntil: new Date().toISOString(), undoable: false, serverCopiesGone: 0, skippedIds: [] })
    await open(user, 0, 'Mensagem p1')
    await user.keyboard('v')
    const picker = await screen.findByRole('dialog', { name: 'Mover 1 mensagem' })
    await user.click(within(picker).getByRole('option', { name: 'Lixeira' }))
    const toast = await screen.findByText('Movida para “Lixeira”')
    expect(within(toast.closest('[data-slot="toast"]') ?? document.body).queryByRole('button', { name: /^Desfazer$/ })).not.toBeInTheDocument()
    expect(client.undoMove).not.toHaveBeenCalled()
  })

  it('restores POP3 mail from the local Trash back to the server Inbox', async () => {
    const { client, user } = await setupPop3([{ ...email('p1'), accountId: pop3.id, folderId: pop3Trash.id }])
    client.moveEmails.mockResolvedValue({ batchId: 'local-1', undoUntil: new Date().toISOString(), undoable: false, serverCopiesGone: 0, skippedIds: [] })
    await user.click(rows()[0])
    expect(await screen.findByRole('heading', { name: 'Mensagem p1' })).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: /^Mover para a Caixa de entrada$/ }))
    await waitFor(() => expect(client.moveEmails).toHaveBeenCalledWith(['p1'], 'p-inbox', false))
    expect(await screen.findByText('Movida de volta para a Caixa de entrada')).toBeInTheDocument()
  })

  it('says when a restored message is no longer on the server', async () => {
    const { client, user } = await setupPop3([{ ...email('p1'), accountId: pop3.id, folderId: pop3Trash.id }])
    client.moveEmails.mockResolvedValue({ batchId: 'local-1', undoUntil: new Date().toISOString(), undoable: false, serverCopiesGone: 1, skippedIds: [] })
    await user.click(rows()[0])
    await user.click(await screen.findByRole('button', { name: /^Mover para a Caixa de entrada$/ }))
    expect(await screen.findByText('1 mensagem não está mais no servidor e foi mantida apenas neste dispositivo')).toBeInTheDocument()
  })

  it('restores several POP3 Trash messages at once from the selection bar', async () => {
    const { client, user } = await setupPop3([
      { ...email('p1'), accountId: pop3.id, folderId: pop3Trash.id },
      { ...email('p2'), accountId: pop3.id, folderId: pop3Trash.id },
    ])
    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    await user.click(rows()[0])
    await user.click(rows()[1])
    const bar = within(screen.getByRole('toolbar', { name: 'Ações para mensagens selecionadas' }))
    await user.click(bar.getByRole('button', { name: /^Mover para a Caixa de entrada$/ }))
    await waitFor(() => expect(client.moveEmails).toHaveBeenCalledWith(['p1', 'p2'], 'p-inbox', true))
  })

  it('offers no "move back to inbox" for the local container, which has no inbox', async () => {
    const container: Account = {
      id: 'local-account', revision: 1, displayName: 'Local', color: null, senderName: null,
      useProviderIcon: false, syncWindow: null, emailAddress: '', providerId: null,
      mailboxSourceId: 'local', authentication: { kind: 'local' }, route: { kind: 'inherit' },
      routeRevision: 1, defaultRouteRevision: null, connectionStatus: 'unverified', backend: 'local',
      createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z',
    }
    const containerTrash: Folder = {
      ...folder('local-trash', 'trash', 'Lixeira'), accountId: container.id, origin: 'local',
    }
    const client = testClient([container])
    client.listFolders.mockResolvedValue([containerTrash])
    client.listSyncStates.mockResolvedValue([])
    const items = [{ ...email('l1'), accountId: container.id, folderId: containerTrash.id }]
    client.listEmails.mockResolvedValue(page(items))
    client.getEmail.mockImplementation(async (id) => detail(items.find((item) => item.id === id)!))
    const user = userEvent.setup()
    render(<>{withTitleBar(<Workbench client={client} />)}<Toaster /></>)
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    await user.click(rows()[0])
    expect(await screen.findByRole('heading', { name: 'Mensagem l1' })).toBeInTheDocument()
    expect(reader().queryByRole('button', { name: /^Mover para a Caixa de entrada$/ })).not.toBeInTheDocument()
  })

  it('leaves the move action disabled when there is nowhere to file the message', async () => {
    // An IMAP account whose only folder is the inbox the message already sits in.
    const { user } = await setup([email('a')], [inbox])
    await user.click(rows()[0])
    expect(await screen.findByRole('heading', { name: 'Mensagem a' })).toBeInTheDocument()
    // The entry stays visible but does nothing: the message has nowhere to go.
    await waitFor(() => expect(reader().getByRole('button', { name: 'Mover para…' })).toBeDisabled())
    act(() => (document.activeElement as HTMLElement | null)?.blur())
  })
})
