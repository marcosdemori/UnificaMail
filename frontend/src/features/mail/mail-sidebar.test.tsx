import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMockClient } from '@/lib/mock-client'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import type { DraftSummary, Folder, OutboxItem } from '@/generated/accounts'
import { Workbench } from './workbench'
import { expandAccount } from '@/test/sidebar'
import { withTitleBar } from '@/test/title-bar'

async function renderSidebar(client = createMockClient()) {
  render(withTitleBar(<Workbench client={client} />))
  await screen.findByRole('list', { name: 'Lista de mensagens' })
  return within(screen.getByRole('navigation', { name: 'Navegação de caixas de correio' }))
}

/** The top row with this label (the first match: account trees come later). */
const topRow = (nav: ReturnType<typeof within>, name: string) => nav.getAllByRole('button', { name })[0].closest('li')!
const accountRow = (nav: ReturnType<typeof within>, name: string) => nav.getByRole('button', { name }).closest('li')!

afterEach(() => localStorage.clear())

describe('mail sidebar', () => {
  it('shows views across accounts at the top and every folder in each account, collapsed by default', async () => {
    const nav = await renderSidebar()
    for (const name of ['Caixa de entrada', 'Com estrela', 'Rascunhos', 'Enviados', 'Mais']) expect(nav.getByRole('button', { name })).toBeInTheDocument()
    expect(nav.getByText('Caixas de correio')).toBeInTheDocument()
    expect(nav.getByRole('button', { name: 'Trabalho' })).toHaveAttribute('aria-expanded', 'false')
    expect(nav.queryByRole('button', { name: 'UnificaMail' })).not.toBeInTheDocument()

    await expandAccount('Trabalho')
    const work = accountRow(nav, 'Trabalho')
    for (const name of ['Caixa de entrada', 'Enviados', 'Spam', 'Lixeira', 'UnificaMail', 'Leste']) expect(within(work).getByRole('button', { name })).toBeInTheDocument()
    // The server's own archive and drafts folders keep their names: the top's Arquivar and Rascunhos are local.
    // The mock's server archive folder is also called Arquivados, like the account's local archived row (listed first).
    expect(within(work).getAllByRole('button', { name: /^Arquivados$/ })).toHaveLength(2)
    expect(within(work).getByRole('button', { name: /^Rascunhos$/ })).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('unificamail.sidebar.expanded') ?? '[]')).toEqual([expect.stringMatching(/^account:/)])
  })

  it('opens the account of a folder chosen elsewhere, without remembering it', async () => {
    const nav = await renderSidebar()
    await userEvent.click(screen.getByRole('button', { name: /^Buscar mensagens$/ }))
    await userEvent.click(await screen.findByRole('option', { name: 'Pessoal · Viagens' }))
    expect(await screen.findByRole('heading', { name: 'Viagens' })).toBeInTheDocument()
    expect(within(accountRow(nav, 'Pessoal')).getByRole('button', { name: 'Viagens' })).toHaveAttribute('data-active')
    expect(localStorage.getItem('unificamail.sidebar.expanded')).toBeNull()
    // Closing it is the user's choice and sticks.
    await userEvent.click(nav.getByRole('button', { name: 'Pessoal' }))
    expect(nav.queryByRole('button', { name: 'Viagens' })).not.toBeInTheDocument()
  })

  it('keeps archive, junk and trash under Mais, opening it on demand and remembering it', async () => {
    const nav = await renderSidebar()
    expect(nav.queryByRole('button', { name: /^Spam$/ })).not.toBeInTheDocument()
    await userEvent.click(nav.getByRole('button', { name: 'Mais' }))
    expect(nav.getByRole('button', { name: /^Spam$/ })).toBeInTheDocument()
    expect(nav.getByRole('button', { name: 'Lixeira' })).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('unificamail.sidebar.expanded') ?? '[]')).toContain('more')

    await userEvent.click(nav.getByRole('button', { name: 'Lixeira' }))
    expect(screen.getByRole('heading', { name: 'Lixeira' })).toBeInTheDocument()
    await userEvent.click(nav.getByRole('button', { name: 'Mais' }))
    expect(nav.queryByRole('button', { name: 'Lixeira' })).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('unificamail.sidebar.expanded') ?? '[]')).not.toContain('more')
    // A view under Mais chosen elsewhere opens it again.
    await userEvent.click(screen.getByRole('button', { name: /^Buscar mensagens$/ }))
    await userEvent.click(await screen.findByRole('option', { name: /^Spam$/ }))
    expect(await nav.findByRole('button', { name: /^Spam$/ })).toBeInTheDocument()
  })

  it('lists each account under a top row and opens that account folder', async () => {
    const nav = await renderSidebar()
    const inbox = topRow(nav, 'Caixa de entrada')
    expect(within(inbox).queryByRole('button', { name: 'Trabalho' })).not.toBeInTheDocument()
    await userEvent.click(within(inbox).getByRole('button', { name: 'Expandir Caixa de entrada por conta' }))
    await userEvent.click(within(inbox).getByRole('button', { name: 'Trabalho' }))
    expect(screen.getByRole('heading', { name: 'Caixa de entrada' })).toBeInTheDocument()
    expect(within(inbox).getByRole('button', { name: 'Recolher Caixa de entrada por conta' })).toBeInTheDocument()

    await userEvent.click(within(inbox).getByRole('button', { name: 'Caixa de entrada' }))
    expect(screen.getByRole('heading', { name: 'Caixa de entrada' })).toBeInTheDocument()
    expect(within(screen.getByRole('heading', { name: 'Caixa de entrada' }).parentElement!).getByText('Todas as contas')).toBeInTheDocument()
  })

  it('shows starred mail across accounts, archived mail included and junk or trash left out', async () => {
    const nav = await renderSidebar()
    await userEvent.click(nav.getByRole('button', { name: 'Com estrela' }))
    expect(screen.getByRole('heading', { name: 'Com estrela' })).toBeInTheDocument()
    const rows = within(screen.getByRole('list', { name: 'Lista de mensagens' })).getAllByRole('listitem')
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) expect(within(row).getByLabelText('Com estrela')).toBeInTheDocument()
  })

  it('collapses an opened account again and remembers it', async () => {
    const nav = await renderSidebar()
    await expandAccount('Trabalho')
    await userEvent.click(nav.getByRole('button', { name: 'Trabalho' }))
    expect(nav.queryByRole('button', { name: 'UnificaMail' })).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('unificamail.sidebar.expanded') ?? '[]')).toEqual([])
  })

  it('shows child unread mail on a collapsed parent folder', async () => {
    const nav = await renderSidebar()
    await expandAccount('Trabalho')
    const projects = nav.getByRole('button', { name: 'Projetos' }).closest('li')!
    expect(within(projects).getAllByText('1')).toHaveLength(1)

    await userEvent.click(nav.getByRole('button', { name: 'Recolher Projetos' }))
    expect(nav.queryByRole('button', { name: 'UnificaMail' })).not.toBeInTheDocument()
    expect(within(projects).getByText('1')).toBeInTheDocument()
    expect(nav.getByRole('button', { name: 'Expandir Projetos' })).toBeInTheDocument()
  })

  it('opens a folder from the tree and treats container folders as toggles only', async () => {
    const nav = await renderSidebar()
    await expandAccount('Trabalho')
    await userEvent.click(nav.getByRole('button', { name: 'UnificaMail' }))
    expect(screen.getByRole('heading', { name: 'UnificaMail' })).toBeInTheDocument()

    await userEvent.click(nav.getByRole('button', { name: 'Clientes' }))
    expect(nav.queryByRole('button', { name: 'Leste' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'UnificaMail' })).toBeInTheDocument()
  })
})

describe('sidebar unread numbers follow read changes', () => {
  // A row's own number comes before those of the accounts listed below it.
  const numberIn = (row: HTMLElement) => {
    const text = within(row).queryAllByText(/^\d+$/)[0]?.textContent
    return text === undefined ? null : Number(text)
  }

  it('drops the inbox numbers when a message is read, and restores them when it is unread again', async () => {
    const nav = await renderSidebar()
    const inbox = () => topRow(nav, 'Caixa de entrada')
    await userEvent.click(within(inbox()).getByRole('button', { name: 'Expandir Caixa de entrada por conta' }))
    const workInbox = () => within(inbox()).getByRole('button', { name: 'Trabalho' }).closest('li')!
    const before = { all: numberIn(inbox()), work: numberIn(workInbox()) }
    expect(before.work).toBeGreaterThan(0)

    await userEvent.click(within(inbox()).getByRole('button', { name: 'Trabalho' }))
    const unreadRows = (await screen.findAllByRole('listitem')).filter((row) => within(row).queryByLabelText('Não lidas'))
    await userEvent.click(unreadRows[0])
    // Opening marks it read; the sidebar must follow without any sync event.
    await waitFor(() => expect(numberIn(workInbox())).toBe((before.work ?? 0) - 1 || null))
    expect(numberIn(inbox())).toBe((before.all ?? 0) - 1 || null)

    await userEvent.click(within(screen.getByRole('toolbar', { name: 'Ações da mensagem' })).getByRole('button', { name: /^Marcar como não lida$/ }))
    await waitFor(() => expect(numberIn(workInbox())).toBe(before.work))
    expect(numberIn(inbox())).toBe(before.all)
  })

  it('lists locally archived mail under Arquivados, per account too, and keeps it out of the inbox', async () => {
    const nav = await renderSidebar()
    await userEvent.click(nav.getByRole('button', { name: 'Mais' }))
    const archive = () => topRow(nav, 'Arquivar')
    await userEvent.click(within(archive()).getByRole('button', { name: 'Expandir Arquivar por conta' }))

    await userEvent.click(nav.getByRole('button', { name: 'Caixa de entrada' }))
    const rows = () => within(screen.getByRole('list', { name: 'Lista de mensagens' })).getAllByRole('listitem')
    const before = rows().length
    // A work inbox message, so the work account's archive gets it.
    await userEvent.click(rows().find((row) => within(row).queryByText('Revisão do roteiro de produto do 3º trimestre'))!)
    const archiveButton = () => within(screen.getByRole('toolbar', { name: 'Ações da mensagem' })).getByRole('button', { name: /^Arquivar$/ })
    await waitFor(() => expect(archiveButton()).toBeEnabled())
    await userEvent.click(archiveButton())
    await waitFor(() => expect(rows()).toHaveLength(before - 1))

    await userEvent.click(within(archive()).getByRole('button', { name: 'Trabalho' }))
    expect(screen.getByRole('heading', { name: /^Arquivados$/ })).toBeInTheDocument()
    await waitFor(() => expect(rows()).toHaveLength(1))
    expect(within(rows()[0]).getByText(/^Arquivada$/)).toBeInTheDocument()
    await userEvent.click(rows()[0])
    expect(within(screen.getByRole('toolbar', { name: 'Ações da mensagem' })).getByRole('button', { name: /^Mover de volta para a Caixa de entrada$/ })).toBeInTheDocument()

    await userEvent.click(within(archive()).getByRole('button', { name: /^Arquivar$/ }))
    expect(screen.getByRole('heading', { name: /^Arquivados$/ })).toBeInTheDocument()
    expect(within(screen.getByRole('heading', { name: /^Arquivados$/ }).parentElement!).getByText('Todas as contas')).toBeInTheDocument()
  })

  it('excludes trash, drafts, sent and junk from folder badges and account totals, even when their counts are unknown', async () => {
    const client = createMockClient()
    const baseListFolders = client.listFolders.bind(client)
    client.listFolders = async (...args) => (await baseListFolders(...args)).map((folder) => {
      if (folder.role === 'trash') return { ...folder, unreadCount: 9, countsKnown: false }
      if (folder.role === 'drafts') return { ...folder, unreadCount: 5, countsKnown: false }
      if (folder.role === 'sent') return { ...folder, unreadCount: 4, countsKnown: false }
      if (folder.role === 'junk') return { ...folder, unreadCount: 7, countsKnown: false }
      if (folder.role === 'inbox') return { ...folder, unreadCount: 2, countsKnown: true }
      if (folder.role === 'archive') return { ...folder, unreadCount: 3, countsKnown: true }
      if (folder.role === 'other') return { ...folder, unreadCount: folder.name === 'UnificaMail' ? 1 : 0, countsKnown: true }
      return folder
    })

    const nav = await renderSidebar(client)
    const work = accountRow(nav, 'Trabalho')
    expect(numberIn(work)).toBe(6)
    expect(within(work).queryByText('—')).not.toBeInTheDocument()

    await expandAccount('Trabalho')
    // The account's local archived row comes first, the server's own Arquivados folder second.
    const folderRow = (name: string) => within(work).getAllByRole('button', { name })[name === 'Arquivados' ? 1 : 0].closest('li')!
    expect(numberIn(folderRow('Caixa de entrada'))).toBe(2)
    expect(numberIn(folderRow('Arquivados'))).toBe(3)
    expect(numberIn(folderRow('UnificaMail'))).toBe(1)

    for (const name of ['Rascunhos', 'Enviados', 'Lixeira', 'Spam']) {
      expect(numberIn(folderRow(name))).toBeNull()
      expect(within(folderRow(name)).queryByText('—')).not.toBeInTheDocument()
    }
    expect(within(folderRow('Spam')).queryByLabelText(/Há mensagens não lidas/)).not.toBeInTheDocument()
  })

  it('renders unknown dash on inbox, archive and custom folders and rolls it up to collapsed parents and accounts', async () => {
    const client = createMockClient()
    const baseListFolders = client.listFolders.bind(client)
    client.listFolders = async (...args) => (await baseListFolders(...args)).map((folder) => {
      if (folder.name === 'UnificaMail' || folder.role === 'archive') return { ...folder, unreadCount: 0, countsKnown: false }
      return folder
    })

    const nav = await renderSidebar(client)
    const work = accountRow(nav, 'Trabalho')
    expect(within(work).getByText('—')).toBeInTheDocument()

    await expandAccount('Trabalho')
    // The account's local archived row comes first, the server's own Arquivados folder second.
    const folderRow = (name: string) => within(work).getAllByRole('button', { name })[name === 'Arquivados' ? 1 : 0].closest('li')!
    expect(within(folderRow('Arquivados')).getByText('—')).toBeInTheDocument()
    expect(within(folderRow('UnificaMail')).getByText('—')).toBeInTheDocument()

    await userEvent.click(nav.getByRole('button', { name: 'Recolher Projetos' }))
    expect(within(folderRow('Projetos')).getByText('—')).toBeInTheDocument()
  })

  it('marks a folder read immediately when known unread is 50 or fewer, and omits mark-all-read on drafts and sent', async () => {
    const user = userEvent.setup()
    const client = createMockClient()
    const markScopeRead = vi.spyOn(client, 'markScopeRead')
    const [work] = await client.listAccounts()
    const workFolders = await client.listFolders(work.id)
    const projects = workFolders.find((folder) => folder.name === 'Projetos')!

    const nav = await renderSidebar(client)
    await expandAccount('Trabalho')
    const workNode = accountRow(nav, 'Trabalho')

    // Drafts and Sent have right-click Open, but never Mark all as read.
    for (const name of ['Rascunhos', 'Enviados']) {
      fireEvent.contextMenu(within(workNode).getByRole('button', { name }))
      const menu = await screen.findByRole('menu', { name: `Menu da pasta ${name}` })
      expect(within(menu).getByRole('menuitem', { name: 'Abrir' })).toBeInTheDocument()
      expect(within(menu).queryByRole('menuitem', { name: /^Marcar todas como lidas$/ })).not.toBeInTheDocument()
      await user.keyboard('{Escape}')
    }

    // Folder with <= 50 unread runs immediately with no confirmation dialog.
    fireEvent.contextMenu(within(workNode).getByRole('button', { name: 'Projetos' }))
    const projectsMenu = await screen.findByRole('menu', { name: 'Menu da pasta Projetos' })
    await user.click(within(projectsMenu).getByRole('menuitem', { name: /^Marcar todas como lidas$/ }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    await waitFor(() => expect(markScopeRead).toHaveBeenCalledWith({ kind: 'folder', folderId: projects.id }))
  })

  it('asks for confirmation before marking a folder with more than 50 unread messages or a whole account read', async () => {
    const user = userEvent.setup()
    const client = createMockClient()
    const baseListFolders = client.listFolders.bind(client)
    client.listFolders = async (...args) => (await baseListFolders(...args)).map((folder) => (
      folder.name === 'UnificaMail' ? { ...folder, unreadCount: 55, countsKnown: true } : folder
    ))
    const markScopeRead = vi.spyOn(client, 'markScopeRead').mockResolvedValue({ changedCount: 55 })
    const [work] = await client.listAccounts()
    const workFolders = await client.listFolders(work.id)
    const unificamailFolder = workFolders.find((folder) => folder.name === 'UnificaMail')!

    const nav = await renderSidebar(client)
    await expandAccount('Trabalho')
    const workNode = accountRow(nav, 'Trabalho')

    // Folder > 50 unread opens confirmation AlertDialog.
    fireEvent.contextMenu(within(workNode).getByRole('button', { name: 'UnificaMail' }))
    const folderMenu = await screen.findByRole('menu', { name: 'Menu da pasta UnificaMail' })
    await user.click(within(folderMenu).getByRole('menuitem', { name: /^Marcar todas como lidas$/ }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('55')
    expect(markScopeRead).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: /^Marcar todas como lidas$/ }))
    await waitFor(() => expect(markScopeRead).toHaveBeenCalledWith({ kind: 'folder', folderId: unificamailFolder.id }))

    // Whole account always asks for confirmation.
    markScopeRead.mockClear()
    fireEvent.contextMenu(nav.getByRole('button', { name: 'Trabalho' }))
    const accountMenu = await screen.findByRole('menu', { name: 'Menu da conta Trabalho' })
    await user.click(within(accountMenu).getByRole('menuitem', { name: /^Marcar todas como lidas$/ }))
    const accountDialog = await screen.findByRole('alertdialog')
    expect(markScopeRead).not.toHaveBeenCalled()
    await user.click(within(accountDialog).getByRole('button', { name: /^Marcar todas como lidas$/ }))
    await waitFor(() => expect(markScopeRead).toHaveBeenCalledWith({ kind: 'account', accountId: work.id }))
  })

  it('supports right-click mark-all-read on per-account archived rows and non-selectable parent containers', async () => {
    const user = userEvent.setup()
    const client = createMockClient()
    const baseListFolders = client.listFolders.bind(client)
    client.listFolders = async (...args) => (await baseListFolders(...args)).map((folder) => {
      if (folder.role === 'inbox') return { ...folder, archivedUnreadCount: 2 }
      if (folder.name === 'Leste') return { ...folder, unreadCount: 3, countsKnown: true }
      return folder
    })
    const markScopeRead = vi.spyOn(client, 'markScopeRead').mockResolvedValue({ changedCount: 2 })
    const [work] = await client.listAccounts()
    const workFolders = await client.listFolders(work.id)
    const clientsContainer = workFolders.find((folder) => folder.name === 'Clientes')!

    const nav = await renderSidebar(client)
    await expandAccount('Trabalho')
    const workNode = accountRow(nav, 'Trabalho')

    // Per-account Archived row marks archived unread immediately when <= 50.
    fireEvent.contextMenu(within(workNode).getAllByRole('button', { name: /^Arquivados$/ })[0])
    const archivedMenu = await screen.findByRole('menu', { name: 'Menu da pasta Arquivados' })
    await user.click(within(archivedMenu).getByRole('menuitem', { name: /^Marcar todas como lidas$/ }))
    await waitFor(() => expect(markScopeRead).toHaveBeenCalledWith({ kind: 'archived', accountId: work.id }))

    // Non-selectable parent container offers Mark all as read (for its subtree) without Open.
    markScopeRead.mockClear()
    fireEvent.contextMenu(within(workNode).getByRole('button', { name: 'Clientes' }))
    const containerMenu = await screen.findByRole('menu', { name: 'Menu da pasta Clientes' })
    expect(within(containerMenu).queryByRole('menuitem', { name: 'Abrir' })).not.toBeInTheDocument()
    await user.click(within(containerMenu).getByRole('menuitem', { name: /^Marcar todas como lidas$/ }))
    await waitFor(() => expect(markScopeRead).toHaveBeenCalledWith({ kind: 'folder', folderId: clientsContainer.id }))
  })
})

describe('expandable top-level views and scope subtitles', () => {
  it('expands Unread, Starred, Drafts, Outbox and Blocked by account and narrows each list to that account', async () => {
    const user = userEvent.setup()
    const work = exampleAccount({ id: 'work', displayName: 'Trabalho', emailAddress: 'work@example.com', color: '#2563eb' })
    const personal = exampleAccount({ id: 'personal', displayName: 'Pessoal', emailAddress: 'me@example.com', color: '#16a34a' })
    const makeInbox = (accountId: string, unreadCount: number): Folder => ({
      id: `inbox-${accountId}`, accountId, parentId: null, name: 'INBOX', role: 'inbox', selectable: true,
      countsKnown: true, unreadCount, totalCount: unreadCount + 2, archivedCount: 0, origin: 'remote', archivedUnreadCount: 0,
    })
    const client = testClient([work, personal])
    client.listFolders.mockImplementation(async (accountId) => [makeInbox(accountId, accountId === work.id ? 4 : 2)])
    client.listSenderRules.mockResolvedValue({
      rules: [{
        address: 'spammer@example.com', name: 'Spammer', isPriority: false, isBlocked: true,
        messageCount: 1, latestReceivedAt: '2026-10-18T08:00:00.000Z', updatedAt: '2026-10-18T08:00:00.000Z',
      }],
      ownAddresses: [],
    })
    const drafts: DraftSummary[] = [
      { id: 'd-work', accountId: work.id, senderAddress: null, kind: 'new', sourceEmailId: null, to: [{ name: 'Alice', address: 'alice@example.com' }], subject: 'Rascunho de trabalho', preview: '', updatedAt: '2026-10-18T08:00:00.000Z', origin: 'user', revision: 1 },
      { id: 'd-personal', accountId: personal.id, senderAddress: null, kind: 'new', sourceEmailId: null, to: [{ name: 'Bob', address: 'bob@example.com' }], subject: 'Rascunho pessoal', preview: '', updatedAt: '2026-10-18T08:01:00.000Z', origin: 'user', revision: 1 },
    ]
    const makeOutbox = (id: string, accountId: string, senderEmailAddress: string, recipient: string, subject: string): OutboxItem => ({
      id, draftId: `draft-${id}`, accountId, senderEmailAddress, messageId: `<${id}@example.com>`, subject,
      recipients: [recipient], recipientCount: 1, state: 'queued', notBefore: '2026-10-18T08:05:00.000Z',
      scheduledAt: null, dataStartedAt: null, attempts: 0, nextAttemptAt: '2026-10-18T08:05:00.000Z',
      firstQueuedAt: '2026-10-18T08:00:00.000Z', error: null, acceptedAt: null, serverReply: null,
      serverCopyMessageId: null, copyStatus: 'pending', copyError: null, resolution: null, supersededBy: null,
      createdAt: '2026-10-18T08:00:00.000Z', updatedAt: '2026-10-18T08:00:00.000Z',
    })
    const outbox: OutboxItem[] = [
      makeOutbox('o-work', work.id, work.emailAddress, 'Alice', 'Envio pendente de trabalho'),
      makeOutbox('o-personal', personal.id, personal.emailAddress, 'Bob', 'Envio pendente pessoal'),
    ]
    client.listDrafts.mockResolvedValue(drafts)
    client.listOutbox.mockResolvedValue(outbox)

    render(withTitleBar(<Workbench client={client} />))
    const nav = within(await screen.findByRole('navigation', { name: 'Navegação de caixas de correio' }))
    await screen.findByRole('heading', { name: 'Caixa de entrada' })

    // 1. Unread: expands per account with unread badges and narrows query.
    const unreadRow = topRow(nav, 'Não lidas')
    await user.click(within(unreadRow).getByRole('button', { name: 'Expandir Não lidas por conta' }))
    expect(within(unreadRow).getByText('4')).toBeInTheDocument()
    expect(within(unreadRow).getByText('2')).toBeInTheDocument()
    await user.click(within(unreadRow).getByRole('button', { name: 'Trabalho' }))
    await waitFor(() => expect(client.listEmails).toHaveBeenLastCalledWith(expect.objectContaining({ unread: true, accountIds: [work.id] })))
    expect(within(screen.getByRole('heading', { name: 'Não lidas' }).parentElement!).getByText('Trabalho')).toBeInTheDocument()
    await user.click(within(unreadRow).getByRole('button', { name: 'Não lidas' }))
    expect(within(screen.getByRole('heading', { name: 'Não lidas' }).parentElement!).getByText('Todas as contas')).toBeInTheDocument()

    // 2. Starred: expands per account and narrows query.
    const starredRow = topRow(nav, 'Com estrela')
    await user.click(within(starredRow).getByRole('button', { name: 'Expandir Com estrela por conta' }))
    await user.click(within(starredRow).getByRole('button', { name: 'Pessoal' }))
    await waitFor(() => expect(client.listEmails).toHaveBeenLastCalledWith(expect.objectContaining({ starred: true, accountIds: [personal.id] })))
    expect(within(screen.getByRole('heading', { name: 'Com estrela' }).parentElement!).getByText('Pessoal')).toBeInTheDocument()

    // 3. Drafts: expands per account and filters DraftList + header subtitle.
    const draftsRow = topRow(nav, 'Rascunhos')
    await user.click(within(draftsRow).getByRole('button', { name: /^Rascunhos$/ }))
    expect(await screen.findByText('Rascunho de trabalho')).toBeInTheDocument()
    expect(screen.getByText('Rascunho pessoal')).toBeInTheDocument()
    expect(within(screen.getByRole('heading', { name: /^Rascunhos$/ }).parentElement!).getByText('Todas as contas')).toBeInTheDocument()
    await user.click(within(draftsRow).getByRole('button', { name: 'Expandir Rascunhos por conta' }))
    await user.click(within(draftsRow).getByRole('button', { name: 'Trabalho' }))
    expect(screen.getByText('Rascunho de trabalho')).toBeInTheDocument()
    expect(screen.queryByText('Rascunho pessoal')).not.toBeInTheDocument()
    expect(within(screen.getByRole('heading', { name: /^Rascunhos$/ }).parentElement!).getByText('Trabalho')).toBeInTheDocument()

    // 4. Outbox: expands accounts with pending items and filters OutboxList + header subtitle.
    const outboxRow = topRow(nav, 'Caixa de saída')
    await user.click(within(outboxRow).getByRole('button', { name: 'Expandir Caixa de saída por conta' }))
    await user.click(within(outboxRow).getByRole('button', { name: 'Pessoal' }))
    expect(await screen.findByText('Envio pendente pessoal')).toBeInTheDocument()
    expect(screen.queryByText('Envio pendente de trabalho')).not.toBeInTheDocument()
    expect(within(screen.getByRole('heading', { name: 'Caixa de saída' }).parentElement!).getByText('Pessoal')).toBeInTheDocument()

    // 5. More -> Blocked: expands per account and narrows blocked query.
    await user.click(nav.getByRole('button', { name: 'Mais' }))
    const blockedRow = topRow(nav, 'Bloqueados')
    await user.click(within(blockedRow).getByRole('button', { name: 'Expandir Bloqueados por conta' }))
    await user.click(within(blockedRow).getByRole('button', { name: 'Trabalho' }))
    await waitFor(() => expect(client.listEmails).toHaveBeenLastCalledWith(expect.objectContaining({ blocked: 'only', accountIds: [work.id] })))
    expect(within(screen.getByRole('heading', { name: 'Bloqueados' }).parentElement!).getByText('Trabalho')).toBeInTheDocument()
  })

  it('shows Todas as contas subtitle in unified views even when only a single account is configured', async () => {
    const solo = exampleAccount({ id: 'solo', displayName: 'Conta principal', emailAddress: 'solo@example.com' })
    const client = testClient([solo])
    client.listFolders.mockResolvedValue([{
      id: 'inbox-solo', accountId: solo.id, parentId: null, name: 'INBOX', role: 'inbox', selectable: true,
      countsKnown: true, unreadCount: 0, totalCount: 0, archivedCount: 0, origin: 'remote', archivedUnreadCount: 0,
    }])
    render(withTitleBar(<Workbench client={client} />))
    const heading = await screen.findByRole('heading', { name: 'Caixa de entrada' })
    expect(within(heading.parentElement!).getByText('Todas as contas')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^Rascunhos$/ }))
    const draftHeading = await screen.findByRole('heading', { name: /^Rascunhos$/ })
    expect(within(draftHeading.parentElement!).getByText('Todas as contas')).toBeInTheDocument()
  })
})
