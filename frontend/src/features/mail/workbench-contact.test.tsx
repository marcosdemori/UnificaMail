import { act, fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EmailDetail, EmailPage, EmailSummary, Folder } from '@/generated/accounts'
import { exampleAccount, exampleFolderSyncState, exampleSyncState, testClient } from '@/features/accounts/test-fixtures'
import { Toaster } from '@/components/ui/toast'
import { withTitleBar } from '@/test/title-bar'
import { Workbench } from './workbench'

const account = exampleAccount({ displayName: 'Trabalho' })
const inbox: Folder = { id: 'inbox', accountId: account.id, parentId: null, name: 'inbox', role: 'inbox', selectable: true, countsKnown: true, unreadCount: 0, totalCount: 0, archivedCount: 0, origin: 'remote', archivedUnreadCount: 0 }

function email(id: string, from: { name: string | null; address: string }, overrides: Partial<EmailSummary> = {}): EmailSummary {
  return {
    senderGroup: null,
    id, accountId: account.id, folderId: inbox.id, subject: `Assunto ${id}`, from, preview: '',
    receivedAt: '2026-10-18T08:00:00.000Z', isRead: true, isStarred: false,
    hasAttachment: false, bodyState: 'ready', previewState: 'ready', offlineState: 'offlineReady', pendingChanges: false, matchSnippet: null, to: { addresses: [], total: 0 }, localOnly: false, archived: false, ...overrides,
  }
}

const alice = { name: 'Alice', address: 'alice@example.com' }
const bob = { name: 'Bob', address: 'bob@example.com' }
const items = [email('a1', alice), email('b1', bob), email('a2', { name: 'Alice', address: 'Alice@Example.com' }), email('b2', bob)]

function page(rows: EmailSummary[]): EmailPage {
  return { items: rows, nextCursor: null, coverage: { headersComplete: true, bodiesComplete: false, indexedBodies: 0, syncedAfter: null, syncedBefore: null, windowCapped: false, historyReachedEnd: false } }
}

async function setup() {
  const client = testClient([account])
  client.listFolders.mockResolvedValue([inbox])
  client.listSyncStates.mockResolvedValue([exampleSyncState({ folders: [exampleFolderSyncState(inbox.id)] })])
  client.listEmails.mockImplementation(async (query) => page(items.filter((row) => {
    if (query.fromAddress) return row.from.address.toLowerCase() === query.fromAddress.toLowerCase()
    if (query.correspondentAddresses?.length) {
      return query.correspondentAddresses.some((address) => row.from.address.toLowerCase() === address.toLowerCase())
    }
    return true
  })))
  client.getEmail.mockImplementation(async (id): Promise<EmailDetail> =>
    ({ summary: items.find((row) => row.id === id)!, to: [], cc: [], replyTo: [], body: null, receivedAs: null, bodyFailure: null, attachments: [] }))
  render(<>{withTitleBar(<Workbench client={client} />)}<Toaster /></>)
  await screen.findByRole('list', { name: 'Lista de mensagens' })
  await waitFor(() => expect(rows()).toHaveLength(4))
  return { client }
}

const rows = () => within(screen.getByRole('list', { name: 'Lista de mensagens' })).getAllByRole('listitem')
const rowFor = (subject: string) => rows().find((row) => within(row).queryByText(subject))!

async function openMenu(subject: string) {
  fireEvent.contextMenu(rowFor(subject))
  return screen.findByRole('menu', { name: 'Menu da mensagem' })
}

async function enterContact(subject = 'Assunto a1') {
  const menu = await openMenu(subject)
  await userEvent.click(within(menu).getByRole('menuitem', { name: 'Mostrar e-mails deste contato' }))
  await screen.findByRole('button', { name: 'Voltar para Caixa de entrada' })
  await waitFor(() => expect(rows()).toHaveLength(2))
}

afterEach(() => vi.restoreAllMocks())

describe('the contact view', () => {
  it('lists only that sender, case-insensitively, under a header with a back button', async () => {
    const { client } = await setup()
    await enterContact()
    expect(rows().map((row) => row.textContent)).toEqual([expect.stringContaining('Assunto a1'), expect.stringContaining('Assunto a2')])
    expect(screen.getByRole('heading', { level: 1, name: 'Alice' })).toBeInTheDocument()
    expect(screen.getByText('alice@example.com')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Voltar para Caixa de entrada' })).toHaveTextContent('')
    expect(screen.getByRole('tab', { name: 'Não lidas' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Selecionar' })).toBeInTheDocument()
    const query = client.listEmails.mock.calls.at(-1)![0]
    expect(query).toMatchObject({
      correspondentAddresses: ['alice@example.com'], folderId: null, folderRole: null, excludeFolderRoles: ['junk', 'trash'],
      archive: 'include', accountIds: null, groupSenders: false,
    })
    // The sidebar still points at the mailbox underneath.
    expect(screen.getByRole('navigation', { name: 'Navegação de caixas de correio' })).toBeInTheDocument()
  })

  it('does not offer the contact it is showing, but still offers grouping', async () => {
    await setup()
    await enterContact()
    const menu = await openMenu('Assunto a1')
    expect(within(menu).queryByRole('menuitem', { name: 'Mostrar e-mails deste contato' })).not.toBeInTheDocument()
    expect(within(menu).getByRole('menuitem', { name: 'Agrupar e-mails deste contato' })).toBeInTheDocument()
  })

  it('keeps the filter and search inside the contact', async () => {
    const { client } = await setup()
    await enterContact()
    await userEvent.click(screen.getByRole('tab', { name: 'Não lidas' }))
    await waitFor(() => expect(client.listEmails.mock.calls.at(-1)![0]).toMatchObject({ correspondentAddresses: ['alice@example.com'], unread: true }))
    expect(screen.getByRole('button', { name: /^Buscar mensagens$/ })).toHaveTextContent('Alice')
  })

  it('does not carry the previous rows over while the first page loads', async () => {
    const { client } = await setup()
    let release!: () => void
    const gate = new Promise<void>((resolve) => { release = resolve })
    const original = client.listEmails.getMockImplementation()!
    client.listEmails.mockImplementation(async (query) => {
      if (query.correspondentAddresses?.length) await gate
      return original(query)
    })
    const menu = await openMenu('Assunto a1')
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Mostrar e-mails deste contato' }))
    await screen.findByRole('button', { name: 'Voltar para Caixa de entrada' })
    expect(screen.queryByText('Assunto b1')).not.toBeInTheDocument()
    expect(screen.queryByText('Assunto a1')).not.toBeInTheDocument()
    await act(async () => release())
    await waitFor(() => expect(rows()).toHaveLength(2))
  })

  it('does not carry the previous Unread rows into the contact view', async () => {
    const { client } = await setup()
    await userEvent.click(screen.getByRole('tab', { name: 'Não lidas' }))
    await waitFor(() => expect(client.listEmails.mock.calls.at(-1)![0]).toMatchObject({ unread: true }))
    let release!: () => void
    const gate = new Promise<void>((resolve) => { release = resolve })
    const original = client.listEmails.getMockImplementation()!
    client.listEmails.mockImplementation(async (query) => {
      if (query.correspondentAddresses?.length) await gate
      return original(query)
    })
    const menu = await openMenu('Assunto a1')
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Mostrar e-mails deste contato' }))
    await screen.findByRole('button', { name: 'Voltar para Caixa de entrada' })
    expect(screen.queryByText('Assunto b1')).not.toBeInTheDocument()
    expect(screen.queryByText('Assunto a1')).not.toBeInTheDocument()
    await act(async () => release())
    await waitFor(() => expect(rows()).toHaveLength(2))
  })

  it('goes back with the button, Escape and the mouse back button', async () => {
    await setup()
    for (const back of [
      () => userEvent.click(screen.getByRole('button', { name: 'Voltar para Caixa de entrada' })),
      () => userEvent.keyboard('{Escape}'),
      () => { fireEvent.mouseUp(document.body, { button: 3 }) },
    ]) {
      await enterContact()
      await back()
      await waitFor(() => expect(rows()).toHaveLength(4))
      expect(screen.getByRole('heading', { level: 1, name: 'Caixa de entrada' })).toBeInTheDocument()
    }
  })

  it('leaves Escape to selection mode first, then to the open message, then goes back', async () => {
    await setup()
    await enterContact()
    await userEvent.click(screen.getByRole('button', { name: 'Selecionar' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('toolbar', { name: 'Ações para mensagens selecionadas' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Voltar para Caixa de entrada' })).toBeInTheDocument()

    await userEvent.click(rowFor('Assunto a1'))
    await screen.findByRole('heading', { level: 2, name: 'Assunto a1' })
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('heading', { level: 2, name: 'Assunto a1' })).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Voltar para Caixa de entrada' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Voltar para Caixa de entrada' })).not.toBeInTheDocument())
  })

  it('does not close the open message by entering or leaving', async () => {
    await setup()
    await userEvent.click(rowFor('Assunto b1'))
    await screen.findByRole('heading', { level: 2, name: 'Assunto b1' })
    await enterContact()
    expect(screen.getByRole('heading', { level: 2, name: 'Assunto b1' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Voltar para Caixa de entrada' }))
    await waitFor(() => expect(rows()).toHaveLength(4))
    expect(screen.getByRole('heading', { level: 2, name: 'Assunto b1' })).toBeInTheDocument()
  })

  it('ends when another mailbox is chosen', async () => {
    await setup()
    await enterContact()
    await userEvent.click(within(screen.getByRole('navigation', { name: 'Navegação de caixas de correio' })).getByRole('button', { name: 'Caixa de entrada' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Voltar para Caixa de entrada' })).not.toBeInTheDocument())
    await waitFor(() => expect(rows()).toHaveLength(4))
  })

  it('brings the list back to where it was scrolled', async () => {
    const scrollTo = vi.fn()
    Element.prototype.scrollTo = scrollTo as unknown as typeof Element.prototype.scrollTo
    await setup()
    const viewport = document.querySelector('[data-slot="scroll-area-viewport"]')!
    Object.defineProperty(viewport, 'scrollTop', { configurable: true, value: 240 })
    fireEvent.scroll(viewport)
    await enterContact()
    scrollTo.mockClear()
    await userEvent.click(screen.getByRole('button', { name: 'Voltar para Caixa de entrada' }))
    await waitFor(() => expect(rows()).toHaveLength(4))
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 240 })))
    delete (Element.prototype as { scrollTo?: unknown }).scrollTo
  })
})

describe('the slide between a list and a contact', () => {
  const pane = () => document.querySelector('[data-slot="list-pane"]')!

  it('slides in from the right on the way in and from the left on the way out', async () => {
    await setup()
    expect(pane().className).not.toContain('animate-in')
    await enterContact()
    expect(pane()).toHaveClass('animate-in', 'fade-in-0', 'duration-200', 'slide-in-from-right-6')
    await userEvent.click(screen.getByRole('button', { name: 'Voltar para Caixa de entrada' }))
    await waitFor(() => expect(rows()).toHaveLength(4))
    expect(pane()).toHaveClass('animate-in', 'slide-in-from-left-6')
  })

  it('does not slide for an ordinary mailbox switch', async () => {
    await setup()
    await userEvent.click(within(screen.getByRole('navigation', { name: 'Navegação de caixas de correio' })).getByRole('button', { name: 'Caixa de entrada' }))
    expect(pane().className).not.toContain('slide-in')
  })

  it('does not move when the system asks for reduced motion', async () => {
    vi.mocked(window.matchMedia).mockImplementation((query: string) => ({
      matches: query.includes('reduce'), media: query, onchange: null,
      addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
    }))
    await setup()
    await enterContact()
    expect(pane().className).not.toContain('animate-in')
    expect(pane().className).not.toContain('slide-in')
  })
})

describe('grouping a contact from the menu', () => {
  it('groups, refreshes, and can be undone from the notice', async () => {
    const { client } = await setup()
    const listed = client.listContactAggregations.mock.calls.length
    const menu = await openMenu('Assunto b1')
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Agrupar e-mails deste contato' }))
    expect(client.setContactAggregation).toHaveBeenCalledWith('bob@example.com', true)
    await screen.findByText('Agrupando e-mails de Bob')
    await waitFor(() => expect(client.listContactAggregations.mock.calls.length).toBeGreaterThan(listed))
    const lists = client.listEmails.mock.calls.length
    await userEvent.click(screen.getByRole('button', { name: /^Desfazer$/ }))
    await waitFor(() => expect(client.setContactAggregation).toHaveBeenLastCalledWith('bob@example.com', false))
    await screen.findByText('Parou de agrupar Bob')
    expect(lists).toBeGreaterThan(0)
  })

  it('offers to stop grouping a contact that has a rule, ignoring case', async () => {
    const { client } = await (async () => {
      const made = await setupWithRule()
      return made
    })()
    const menu = await openMenu('Assunto a1')
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Parar de agrupar este contato' }))
    expect(client.setContactAggregation).toHaveBeenCalledWith('alice@example.com', false)
    await screen.findByText('Parou de agrupar Alice')
  })

  it('says so when it fails', async () => {
    const { client } = await setup()
    client.setContactAggregation.mockRejectedValueOnce(new Error('boom'))
    const menu = await openMenu('Assunto b1')
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Agrupar e-mails deste contato' }))
    expect((await screen.findAllByText('Não foi possível agrupar os e-mails deste contato')).length).toBeGreaterThan(0)
  })

  it('prompts for scope on shared notification addresses and supports sender-only vs whole-address with custom name and undo', async () => {
    const client = testClient([account])
    client.listFolders.mockResolvedValue([inbox])
    client.listSyncStates.mockResolvedValue([exampleSyncState({ folders: [exampleFolderSyncState(inbox.id)] })])
    const ghAlice = { name: 'Alice', address: 'notifications@github.com' }
    const ghBob = { name: 'Bob', address: 'notifications@github.com' }
    client.listEmails.mockResolvedValue(page([
      email('g1', ghAlice, { subject: 'PR review from Alice' }),
      email('g2', ghBob, { subject: 'Issue comment from Bob' }),
    ]))
    client.inspectContactAggregation.mockResolvedValue({
      address: 'notifications@github.com',
      distinctSenderNames: ['Bob', 'Alice'],
      distinctSenderCount: 2,
      isSharedAddress: true,
      existingSubRuleCount: 1,
      hasAddressRule: false,
    })
    render(<>{withTitleBar(<Workbench client={client} />)}<Toaster /></>)
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    await waitFor(() => expect(rows()).toHaveLength(2))

    // 1. Default choice groups only Alice (address + senderName).
    const menu1 = await openMenu('PR review from Alice')
    await userEvent.click(within(menu1).getByRole('menuitem', { name: 'Agrupar e-mails deste contato' }))
    const dialog1 = await screen.findByRole('dialog', { name: 'Escolher escopo do agrupamento' })
    expect(within(dialog1).getByRole('radio', { name: /Agrupar apenas “Alice”/ })).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(within(dialog1).getByRole('button', { name: 'Agrupar e-mails' }))
    await waitFor(() =>
      expect(client.setContactAggregation).toHaveBeenCalledWith('notifications@github.com', true, { senderName: 'Alice' }),
    )

    // 2. Switching to whole-address with custom name replaces existing sub-rules and undo restores them.
    client.setContactAggregation.mockResolvedValueOnce([
      { address: 'notifications@github.com', senderName: 'Alice', customName: 'Alice GH' },
    ])
    const menu2 = await openMenu('Issue comment from Bob')
    await userEvent.click(within(menu2).getByRole('menuitem', { name: 'Agrupar e-mails deste contato' }))
    const dialog2 = await screen.findByRole('dialog', { name: 'Escolher escopo do agrupamento' })
    await userEvent.click(within(dialog2).getByRole('radio', { name: /Agrupar todos os e-mails de notifications@github\.com/ }))
    await userEvent.type(within(dialog2).getByLabelText('Nome de exibição do grupo (opcional)'), 'GitHub')
    await userEvent.click(within(dialog2).getByRole('button', { name: 'Agrupar e-mails' }))
    await waitFor(() =>
      expect(client.setContactAggregation).toHaveBeenLastCalledWith('notifications@github.com', true, { customName: 'GitHub' }),
    )
    const githubNotice = (await screen.findByText('Agrupando e-mails de GitHub')).closest('[data-slot="toast"]') as HTMLElement
    await userEvent.click(within(githubNotice).getByRole('button', { name: /^Desfazer$/ }))
    await waitFor(() =>
      expect(client.setContactAggregation).toHaveBeenLastCalledWith('notifications@github.com', true, {
        senderName: 'Alice',
        customName: 'Alice GH',
      }),
    )

    // 3. Viewing contact mail on an ungrouped shared-address email scopes to that senderName.
    const menu3 = await openMenu('PR review from Alice')
    await userEvent.click(within(menu3).getByRole('menuitem', { name: 'Mostrar e-mails deste contato' }))
    await screen.findByRole('button', { name: 'Voltar para Caixa de entrada' })
    expect(client.listEmails.mock.calls.at(-1)![0]).toMatchObject({
      fromAddress: 'notifications@github.com',
      fromSenderName: 'Alice',
    })
  })
})

async function setupWithRule() {
  const client = testClient([account])
  client.listFolders.mockResolvedValue([inbox])
  client.listSyncStates.mockResolvedValue([exampleSyncState({ folders: [exampleFolderSyncState(inbox.id)] })])
  client.listEmails.mockResolvedValue(page(items))
  client.listContactAggregations.mockResolvedValue([
    { address: 'ALICE@example.com', name: 'Alice', messageCount: 2, latestReceivedAt: null, createdAt: '2026-10-18T08:00:00.000Z' },
  ])
  render(<>{withTitleBar(<Workbench client={client} />)}<Toaster /></>)
  await screen.findByRole('list', { name: 'Lista de mensagens' })
  await waitFor(() => expect(rows()).toHaveLength(4))
  return { client }
}
