import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EmailDetail, EmailPage, EmailSummary, Folder } from '@/generated/accounts'
import { exampleAccount, exampleFolderSyncState, exampleSyncState, testClient } from '@/features/accounts/test-fixtures'
import { Toaster } from '@/components/ui/toast'
import { withTitleBar } from '@/test/title-bar'
import { Workbench } from './workbench'

const account = exampleAccount({ displayName: 'Trabalho' })
const folder = (id: string, role: Folder['role']): Folder => ({ id, accountId: account.id, parentId: null, name: id, role, selectable: true, countsKnown: true, unreadCount: 0, totalCount: 0, archivedCount: 0, origin: 'remote', archivedUnreadCount: 0 })
const inbox = folder('inbox', 'inbox')
const sent = folder('sent', 'sent')

function email(id: string, from: { name: string | null; address: string }, overrides: Partial<EmailSummary> = {}): EmailSummary {
  return {
    senderGroup: null,
    id, accountId: account.id, folderId: inbox.id, subject: `Assunto ${id}`, from, preview: `Prévia ${id}`,
    receivedAt: '2026-10-18T08:00:00.000Z', isRead: true, isStarred: false,
    hasAttachment: false, bodyState: 'ready', previewState: 'ready', offlineState: 'offlineReady', pendingChanges: false, matchSnippet: null, to: { addresses: [], total: 0 }, localOnly: false, archived: false, ...overrides,
  }
}

const alice = { name: 'Alice', address: 'alice@example.com' }
const bob = { name: 'Bob', address: 'bob@example.com' }
// Newest first, as the host lists them.
const items = [
  email('a3', alice, { isRead: false }),
  email('b1', bob),
  email('a2', alice, { isRead: false }),
  email('a1', alice),
]

function page(rows: EmailSummary[]): EmailPage {
  return { items: rows, nextCursor: null, coverage: { headersComplete: true, bodiesComplete: false, indexedBodies: 0, syncedAfter: null, syncedBefore: null, windowCapped: false, historyReachedEnd: false } }
}

/** What the host does for `groupSenders`: Alice's mail collapses into her newest message. */
function listRows(query: { groupSenders: boolean; fromAddress: string | null; correspondentAddresses?: string[] | null }) {
  const wanted = query.fromAddress ? [query.fromAddress] : (query.correspondentAddresses ?? [])
  const rows = items.filter((row) => wanted.length === 0 || wanted.some((address) => row.from.address === address))
  if (!query.groupSenders) return rows
  const mine = rows.filter((row) => row.from.address === alice.address)
  return rows.filter((row) => row.from.address !== alice.address || row.id === mine[0].id).map((row) =>
    row.from.address === alice.address
      ? { ...row, senderGroup: { address: alice.address, total: mine.length, unread: mine.filter((m) => !m.isRead).length } }
      : row)
}

async function setup() {
  const client = testClient([account])
  client.listFolders.mockResolvedValue([inbox, sent])
  client.listSyncStates.mockResolvedValue([exampleSyncState({ folders: [exampleFolderSyncState(inbox.id), exampleFolderSyncState(sent.id)] })])
  client.listEmails.mockImplementation(async (query) => page(listRows(query)))
  client.selectEmails.mockResolvedValue({
    items: [items[1]].map((row) => ({ id: row.id, accountId: account.id, folderId: inbox.id, isRead: true, isStarred: false, archived: false, localOnly: false })),
    truncated: false,
  })
  client.getEmail.mockImplementation(async (id): Promise<EmailDetail> =>
    ({ summary: items.find((row) => row.id === id)!, to: [], cc: [], replyTo: [], body: null, receivedAs: null, bodyFailure: null, attachments: [] }))
  render(<>{withTitleBar(<Workbench client={client} />)}<Toaster /></>)
  await screen.findByRole('list', { name: 'Lista de mensagens' })
  await waitFor(() => expect(rows()).toHaveLength(2))
  return { client }
}

const rows = () => within(screen.getByRole('list', { name: 'Lista de mensagens' })).getAllByRole('listitem')
const groupRow = () => rows().find((row) => row.hasAttribute('data-sender-group'))!
const bobRow = () => rows().find((row) => within(row).queryByText('Assunto b1'))!
const lastQuery = (client: Awaited<ReturnType<typeof setup>>['client']) => client.listEmails.mock.calls.at(-1)![0]

afterEach(() => vi.restoreAllMocks())

describe('grouped sender rows', () => {
  it('collapses a grouped sender into one row with counts, only in inbox views', async () => {
    const { client } = await setup()
    expect(lastQuery(client)).toMatchObject({ folderRole: 'inbox', groupSenders: true })
    const row = groupRow()
    expect(row).toBeDefined()
    expect(within(row).getByRole('button', { name: 'Alice, 3 mensagens, 2 não lida(s)' })).toBeInTheDocument()
    expect(within(row).getByText('Alice')).toBeInTheDocument()
    expect(within(row).getByText('3 mensagens')).toBeInTheDocument()
    expect(within(row).getByText('2 não lidas')).toBeInTheDocument()
    expect(within(row).getByText('Assunto a3')).toBeInTheDocument()
    expect(within(row).getByText('Prévia a3')).toBeInTheDocument()
    expect(row.className).toBe(bobRow().className)

    const nav = within(screen.getByRole('navigation', { name: 'Navegação de caixas de correio' }))
    await userEvent.click(nav.getByRole('button', { name: /^Enviados$/ }))
    await waitFor(() => expect(lastQuery(client)).toMatchObject({ folderRole: 'sent', groupSenders: false }))
    await userEvent.click(nav.getByRole('button', { name: 'Com estrela' }))
    await waitFor(() => expect(lastQuery(client)).toMatchObject({ starred: true, groupSenders: false }))
  })

  it('opens the contact view on click and Enter, never the reader', async () => {
    const { client } = await setup()
    await userEvent.click(groupRow())
    await screen.findByRole('button', { name: 'Voltar para Caixa de entrada' })
    await waitFor(() => expect(rows()).toHaveLength(3))
    expect(lastQuery(client)).toMatchObject({ correspondentAddresses: ['alice@example.com'], groupSenders: false })
    expect(screen.getByRole('heading', { level: 1, name: 'Alice' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 2, name: 'Assunto a3' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Voltar para Caixa de entrada' }))
    await waitFor(() => expect(rows()).toHaveLength(2))
    within(groupRow()).getByRole('button').focus()
    await userEvent.keyboard('{Enter}')
    await screen.findByRole('button', { name: 'Voltar para Caixa de entrada' })
    expect(screen.queryByRole('heading', { level: 2, name: 'Assunto a3' })).not.toBeInTheDocument()
  })

  it('is never shown as the opened message and has no quick actions', async () => {
    await setup()
    await userEvent.click(bobRow())
    await screen.findByRole('heading', { level: 2, name: 'Assunto b1' })
    await userEvent.hover(groupRow())
    expect(groupRow().querySelector('[data-row-action]')).toBeNull()
    expect(within(groupRow()).getAllByRole('button')).toHaveLength(1)
    expect(groupRow()).not.toHaveAttribute('aria-current')
    expect(bobRow()).toHaveAttribute('aria-current', 'true')
  })

  it('offers only the contact items in its right-click menu', async () => {
    await setup()
    fireEvent.contextMenu(groupRow())
    const menu = await screen.findByRole('menu', { name: 'Menu da mensagem' })
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Mostrar e-mails deste contato',
      'Editar nome do grupo…',
      'Parar de agrupar este contato',
      'Marcar como prioritário',
      'Bloquear remetente',
      'Categorizar como',
    ])
  })

  it('stops grouping from the menu', async () => {
    const { client } = await setup()
    fireEvent.contextMenu(groupRow())
    const menu = await screen.findByRole('menu', { name: 'Menu da mensagem' })
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Parar de agrupar este contato' }))
    expect(client.setContactAggregation).toHaveBeenCalledWith('alice@example.com', false)
  })

  it('cannot be picked, and select all and ranges leave it out', async () => {
    const { client } = await setup()
    await userEvent.click(screen.getByRole('button', { name: 'Selecionar' }))
    expect(within(groupRow()).queryByRole('checkbox')).not.toBeInTheDocument()
    expect(groupRow()).not.toHaveAttribute('data-picked')
    // A click on it neither picks nor opens the contact view.
    await userEvent.click(groupRow())
    expect(screen.queryByRole('button', { name: 'Voltar para Caixa de entrada' })).not.toBeInTheDocument()
    expect(screen.getByText('Selecionar mensagens')).toBeInTheDocument()

    // Shift-range from Bob across the group row picks only Bob.
    await userEvent.click(bobRow())
    await userEvent.keyboard('{Shift>}')
    await userEvent.click(groupRow())
    await userEvent.keyboard('{/Shift}')
    const toolbar = within(screen.getByRole('toolbar', { name: 'Ações para mensagens selecionadas' }))
    expect(toolbar.getByText('1 selecionada')).toBeInTheDocument()

    await userEvent.click(toolbar.getByRole('button', { name: 'Selecionar tudo' }))
    await waitFor(() => expect(client.selectEmails).toHaveBeenCalled())
    await waitFor(() => expect(toolbar.getByRole('button', { name: 'Desmarcar tudo' })).toBeInTheDocument())
    expect(toolbar.getByText('1 selecionada')).toBeInTheDocument()
  })

  it('does not start picking on Cmd+click', async () => {
    await setup()
    await userEvent.keyboard('{Meta>}')
    await userEvent.click(groupRow())
    await userEvent.keyboard('{/Meta}')
    expect(screen.queryByRole('toolbar', { name: 'Ações para mensagens selecionadas' })).not.toBeInTheDocument()
  })

  it('renames an aggregated row from its right-click menu and preserves error input on failure', async () => {
    const { client } = await setup()
    fireEvent.contextMenu(groupRow())
    const menu = await screen.findByRole('menu', { name: 'Menu da mensagem' })
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Editar nome do grupo…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Editar nome de exibição do grupo' })
    expect(within(dialog).getByText(/alice@example\.com/)).toBeInTheDocument()
    const input = within(dialog).getByLabelText('Nome de exibição')

    client.renameContactAggregation.mockRejectedValueOnce(new Error('disk full'))
    await userEvent.type(input, 'Gerente de produto Alice')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(await within(dialog).findByText('Não foi possível atualizar o nome de exibição do grupo')).toBeInTheDocument()
    expect(input).toHaveValue('Gerente de produto Alice')

    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.renameContactAggregation).toHaveBeenLastCalledWith('alice@example.com', 'Gerente de produto Alice', null))
    await screen.findByText('Nome de exibição do grupo atualizado')
  })

  it('opens a sub-sender grouped row with fromSenderName filter and custom display title', async () => {
    const client = testClient([account])
    client.listFolders.mockResolvedValue([inbox, sent])
    client.listSyncStates.mockResolvedValue([exampleSyncState({ folders: [exampleFolderSyncState(inbox.id), exampleFolderSyncState(sent.id)] })])
    const dep = { name: 'dependabot[bot]', address: 'notifications@github.com' }
    const depMail = email('d1', dep, { isRead: false })
    client.listEmails.mockImplementation(async (query) => {
      if (query.fromAddress) return page([depMail])
      return page([{
        ...depMail,
        senderGroup: {
          address: 'notifications@github.com',
          senderName: 'dependabot[bot]',
          displayName: 'Dependabot',
          customName: 'Dependabot',
          total: 3,
          unread: 1,
        },
      }])
    })
    render(<>{withTitleBar(<Workbench client={client} />)}<Toaster /></>)
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    const row = await waitFor(() => groupRow())
    expect(within(row).getByText('Dependabot')).toBeInTheDocument()
    await userEvent.click(row)
    await screen.findByRole('button', { name: 'Voltar para Caixa de entrada' })
    expect(lastQuery(client)).toMatchObject({
      fromAddress: 'notifications@github.com',
      fromSenderName: 'dependabot[bot]',
      groupSenders: false,
    })
    expect(screen.getByRole('heading', { level: 1, name: 'Dependabot' })).toBeInTheDocument()
  })
})
