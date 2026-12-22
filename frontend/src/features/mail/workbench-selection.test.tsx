import { act, fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { EmailDetail, EmailPage, EmailSummary, Folder } from '@/generated/accounts'
import { exampleAccount, exampleFolderSyncState, exampleSyncState, testClient } from '@/features/accounts/test-fixtures'
import { Toaster } from '@/components/ui/toast'
import { withTitleBar } from '@/test/title-bar'
import { Workbench } from './workbench'

const account = exampleAccount({ displayName: 'Trabalho' })
function folder(id: string, role: Folder['role']): Folder {
  return { id, accountId: account.id, parentId: null, name: id, role, selectable: true, countsKnown: true, unreadCount: 0, totalCount: 0, archivedCount: 0, origin: 'remote', archivedUnreadCount: 0 }
}
const inbox = folder('inbox', 'inbox')
const trash = folder('trash', 'trash')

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

async function setup(items: EmailSummary[], folders: Folder[] = [inbox, trash]) {
  const client = testClient([account])
  client.listFolders.mockResolvedValue(folders)
  client.listSyncStates.mockResolvedValue([exampleSyncState({ folders: folders.map((row) => exampleFolderSyncState(row.id)) })])
  client.listEmails.mockResolvedValue(page(items))
  client.getEmail.mockImplementation(async (id) => detail(items.find((item) => item.id === id)!))
  const user = userEvent.setup()
  render(<>{withTitleBar(<Workbench client={client} />)}<Toaster /></>)
  await screen.findByRole('list', { name: 'Lista de mensagens' })
  return { client, user }
}

const rows = () => within(screen.getByRole('list', { name: 'Lista de mensagens' })).getAllByRole('listitem')
const toolbar = () => within(screen.getByRole('toolbar', { name: 'Ações para mensagens selecionadas' }))

describe('selecting messages in the list', () => {
  it('turns the header into the selection bar and back, with actions disabled until something is picked', async () => {
    const { user } = await setup([email('a'), email('b')])
    expect(screen.getByRole('tab', { name: 'Todas' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    expect(screen.queryByRole('tab', { name: 'Todas' })).not.toBeInTheDocument()
    expect(toolbar().getByText('Selecionar mensagens')).toBeInTheDocument()
    for (const name of ['Marcar como lida', 'Adicionar estrela', 'Arquivar', 'Excluir']) {
      expect(toolbar().getByRole('button', { name })).toBeDisabled()
    }
    // A plain click now picks instead of opening.
    await user.click(rows()[0])
    expect(toolbar().getByText('1 selecionada')).toBeInTheDocument()
    expect(within(rows()[0]).getByRole('checkbox')).toHaveAttribute('aria-checked', 'true')
    expect(rows()[0]).toHaveAttribute('data-picked')
    expect(toolbar().getByRole('button', { name: 'Excluir' })).toBeEnabled()
    expect(screen.getByText('1 selecionada')).toBeInTheDocument()
    await user.click(toolbar().getByRole('button', { name: /^(?:Concluído|Concluir)$/ }))
    expect(screen.getByRole('tab', { name: 'Todas' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('offers the right-click menu outside selection mode only', async () => {
    const { user } = await setup([email('a'), email('b')])
    fireEvent.contextMenu(rows()[0])
    expect(await screen.findByRole('menu', { name: 'Menu da mensagem' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    // The selection bar holds the batch actions; a per-message menu would blur what is acted on.
    fireEvent.contextMenu(rows()[0])
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(toolbar().getByText('Selecionar mensagens')).toBeInTheDocument()
  })

  it('starts with only the clicked row on Cmd+click, leaves on Esc and shows the opened message again', async () => {
    const { user } = await setup([email('a'), email('b'), email('c')])
    await user.click(rows()[0])
    expect(await screen.findByRole('heading', { name: 'Mensagem a' })).toBeInTheDocument()
    await user.keyboard('{Meta>}')
    await user.click(rows()[2])
    await user.keyboard('{/Meta}')
    expect(toolbar().getByText('1 selecionada')).toBeInTheDocument()
    expect(within(rows()[0]).getByRole('checkbox')).toHaveAttribute('aria-checked', 'false')
    expect(screen.queryByRole('heading', { name: 'Mensagem a' })).not.toBeInTheDocument()
    // Shift picks the range from the last clicked row.
    await user.keyboard('{Shift>}')
    await user.click(rows()[0])
    await user.keyboard('{/Shift}')
    expect(toolbar().getByText('3 selecionadas')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('toolbar', { name: 'Ações para mensagens selecionadas' })).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Mensagem a' })).toBeInTheDocument()
  })

  it('starts and toggles multi-select directly by clicking sender avatars, and exits when the last one is unchecked', async () => {
    const { user } = await setup([email('a'), email('b'), email('c')])
    await user.click(rows()[0])
    expect(await screen.findByRole('heading', { name: 'Mensagem a' })).toBeInTheDocument()

    // Clicking the sender avatar enters selection mode with that message, without opening it.
    await user.click(within(rows()[1]).getByRole('button', { name: 'Selecionar mensagem' }))
    expect(toolbar().getByText('1 selecionada')).toBeInTheDocument()
    expect(rows()[1]).toHaveAttribute('data-picked')
    expect(screen.queryByRole('heading', { name: 'Mensagem b' })).not.toBeInTheDocument()
    // Once in selection mode, each row exposes only a single checkbox control (no duplicate toggle button).
    expect(within(rows()[1]).getByRole('checkbox')).toHaveAttribute('aria-checked', 'true')
    expect(within(rows()[1]).queryByRole('button', { name: /Selecionar mensagem/ })).not.toBeInTheDocument()

    // Clicking another avatar adds it to the selection.
    await user.click(rows()[2].querySelector('[data-slot="email-avatar-select"]')!)
    expect(toolbar().getByText('2 selecionadas')).toBeInTheDocument()
    expect(rows()[2]).toHaveAttribute('data-picked')

    // Unchecking both avatars automatically leaves selection mode and restores the opened message.
    await user.click(rows()[1].querySelector('[data-slot="email-avatar-select"]')!)
    expect(toolbar().getByText('1 selecionada')).toBeInTheDocument()
    await user.click(rows()[2].querySelector('[data-slot="email-avatar-select"]')!)
    expect(screen.queryByRole('toolbar', { name: 'Ações para mensagens selecionadas' })).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Mensagem a' })).toBeInTheDocument()
  })

  it('selects everything in scope through the host, including messages not loaded, and says when it stopped at 500', async () => {
    const { client, user } = await setup([email('a'), email('b')])
    client.selectEmails.mockResolvedValue({
      items: ['a', 'b', 'c'].map((id) => ({ id, accountId: account.id, folderId: inbox.id, isRead: true, isStarred: false, archived: false, localOnly: false })),
      truncated: true,
    })
    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    await user.click(toolbar().getByRole('button', { name: 'Selecionar tudo' }))
    expect(await toolbar().findByText('3 selecionadas')).toBeInTheDocument()
    expect(client.selectEmails).toHaveBeenCalledWith(expect.objectContaining({ folderRole: 'inbox', limit: null, cursor: null }))
    expect(screen.getByText('Até 500 mensagens por vez')).toBeInTheDocument()
    await user.click(toolbar().getByRole('button', { name: 'Desmarcar tudo' }))
    expect(toolbar().getByText('Selecionar mensagens')).toBeInTheDocument()
    expect(screen.queryByText('Até 500 mensagens por vez')).not.toBeInTheDocument()
  })

  it('limits All Unread to the matching selection and restores failed read changes', async () => {
    const items = Array.from({ length: 500 }, (_, i) => email(String(i), { isRead: false }))
    const { client, user } = await setup(items.slice(0, 2))
    client.selectEmails.mockResolvedValue({ items, truncated: true })
    client.setFlags.mockRejectedValueOnce(new Error('offline'))
    await user.click(screen.getByRole('button', { name: 'Não lidas' }))
    expect(screen.queryByRole('tab', { name: 'Não lidas' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Buscar mensagens$/ }))
    const input = await screen.findByRole('combobox')
    await user.type(input, 'report')
    const scope = {
      folderId: null, folderRole: null, accountIds: null, unread: true, text: 'report',
      excludeFolderRoles: ['junk', 'trash', 'drafts', 'sent'], archive: 'exclude', snooze: 'exclude', blocked: 'exclude',
      focusedInbox: false, groupSenders: false,
    }
    await waitFor(() => expect(client.listEmails).toHaveBeenLastCalledWith(expect.objectContaining(scope)))
    await user.keyboard('{Enter}')
    await waitFor(() => expect(client.listEmails).toHaveBeenLastCalledWith(expect.objectContaining({ ...scope, limit: 100 })))
    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    await user.click(toolbar().getByRole('button', { name: 'Selecionar tudo' }))
    expect(await toolbar().findByText('500 selecionadas')).toBeInTheDocument()
    expect(client.selectEmails).toHaveBeenCalledWith(expect.objectContaining({ ...scope, limit: null, cursor: null }))
    expect(screen.getByText('Até 500 mensagens por vez')).toBeInTheDocument()
    await user.click(toolbar().getByRole('button', { name: /^Marcar como lida$/ }))
    expect(await screen.findByText('Não foi possível alterar o status de leitura', { selector: 'h2' })).toBeInTheDocument()
    expect(client.setFlags).toHaveBeenCalledWith(items.map(({ id }) => id), 'read', true)
    expect(client.markScopeRead).not.toHaveBeenCalled()
    expect(toolbar().getByRole('button', { name: /^Marcar como lida$/ })).toBeEnabled()
  })

  it('offers "mark as read" while any picked message is unread, and changes them in one call', async () => {
    const { client, user } = await setup([email('a', { isRead: false }), email('b')])
    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    await user.click(rows()[1])
    expect(toolbar().getByRole('button', { name: /^Marcar como não lida$/ })).toBeEnabled()
    await user.click(rows()[0])
    await user.click(toolbar().getByRole('button', { name: /^Marcar como lida$/ }))
    await waitFor(() => expect(client.setFlags).toHaveBeenCalledWith(expect.arrayContaining(['a', 'b']), 'read', true))
    expect(await screen.findByText('2 mensagens marcadas como lidas')).toBeInTheDocument()
    // Now all are read, so the button turns the other way; the selection stays.
    expect(toolbar().getByRole('button', { name: /^Marcar como não lida$/ })).toBeInTheDocument()
    expect(toolbar().getByText('2 selecionadas')).toBeInTheDocument()
  })

  it('deletes with one toast and undo, keeping what could not be deleted selected', async () => {
    const { client, user } = await setup([email('a'), email('b'), email('c')])
    client.deleteEmails.mockResolvedValue({ batchId: 'batch-9', undoUntil: '2099-01-01T00:00:00.000Z', permanent: false, skippedIds: ['c'] })
    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    for (const row of rows()) await user.click(row)
    client.listEmails.mockResolvedValue(page([email('c')]))
    await user.click(toolbar().getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(client.deleteEmails).toHaveBeenCalledWith(['a', 'b', 'c'], false, true))
    expect(await screen.findByText('2 excluídas, 1 não puderam ser excluídas')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Desfazer$/ })).toHaveLength(1)
    expect(await toolbar().findByText('1 selecionada')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Desfazer$/ }))
    await waitFor(() => expect(client.undoDelete).toHaveBeenCalledWith('batch-9'))
  })

  it('asks once, with a count, when some picked messages would be deleted for good', async () => {
    const { client, user } = await setup([email('a'), email('b', { folderId: trash.id }), email('c', { folderId: trash.id })])
    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    for (const row of rows()) await user.click(row)
    await user.click(toolbar().getByRole('button', { name: 'Excluir' }))
    const dialog = within(await screen.findByRole('alertdialog'))
    expect(dialog.getByText('Excluir 3 mensagens?')).toBeInTheDocument()
    expect(dialog.getByText(/2 delas serão excluídas para sempre/)).toBeInTheDocument()
    expect(client.deleteEmails).not.toHaveBeenCalled()
    await user.click(dialog.getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(client.deleteEmails).toHaveBeenCalledWith(['a', 'b', 'c'], true, true))
  })

  it('never sends local copies to deleteEmails and removes them via removeLocalCopy after confirmation', async () => {
    const { client, user } = await setup([email('a'), email('local', { localOnly: true })])
    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    // Ordinary inbox view never renders a permanently disabled "Move to inbox" button.
    expect(toolbar().queryByRole('button', { name: 'Mover para a Caixa de entrada' })).not.toBeInTheDocument()
    for (const row of rows()) await user.click(row)
    await user.click(toolbar().getByRole('button', { name: 'Excluir' }))
    const dialog = within(await screen.findByRole('alertdialog'))
    expect(dialog.getByText('Excluir 2 mensagens?')).toBeInTheDocument()
    expect(dialog.getByText(/1 delas será excluída para sempre/)).toBeInTheDocument()
    await user.click(dialog.getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(client.deleteEmails).toHaveBeenCalledWith(['a'], true, true))
    await waitFor(() => expect(client.removeLocalCopy).toHaveBeenCalledExactlyOnceWith('local'))
    expect((await screen.findAllByText('1 cópia somente local foi removida permanentemente; Desfazer restaura apenas as mensagens do servidor')).length).toBeGreaterThan(0)
  })

  it('batch-removes local-only sent copies without calling deleteEmails', async () => {
    const { client, user } = await setup([
      email('local-1', { localOnly: true }),
      email('local-2', { localOnly: true }),
    ])
    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    for (const row of rows()) await user.click(row)
    await user.click(toolbar().getByRole('button', { name: 'Excluir' }))
    const dialog = within(await screen.findByRole('alertdialog'))
    await user.click(dialog.getByRole('button', { name: 'Excluir para sempre' }))
    await waitFor(() => expect(client.removeLocalCopy).toHaveBeenCalledTimes(2))
    expect(client.deleteEmails).not.toHaveBeenCalled()
    expect(await screen.findByText('2 cópias locais removidas deste dispositivo')).toBeInTheDocument()
  })

  it('cannot archive outside the inbox and says why', async () => {
    const sent = folder('sent', 'sent')
    const { client, user } = await setup([email('a', { folderId: sent.id })], [inbox, sent, trash])
    client.listEmails.mockResolvedValue(page([email('a', { folderId: sent.id })]))
    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    await user.click(rows()[0])
    expect(toolbar().getByRole('button', { name: /^Arquivar$/ })).toBeDisabled()
    expect(toolbar().getByText('1 selecionada')).toBeInTheDocument()
  })

  it('archives the picked inbox messages in one partial call with undo', async () => {
    const { client, user } = await setup([email('a'), email('b')])
    client.archiveEmails.mockResolvedValue({ processedCount: 2, changedCount: 2, undoToken: 'archive-9', skippedIds: [] })
    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    for (const row of rows()) await user.click(row)
    await user.click(toolbar().getByRole('button', { name: /^Arquivar$/ }))
    await waitFor(() => expect(client.archiveEmails).toHaveBeenCalledWith(['a', 'b'], true))
    expect(await screen.findByText('2 mensagens arquivadas')).toBeInTheDocument()
    await act(async () => { await user.click(screen.getByRole('button', { name: /^Desfazer$/ })) })
    await waitFor(() => expect(client.undoArchive).toHaveBeenCalledWith('archive-9'))
  })

  it('enters selection mode and selects all messages on Ctrl+A directly or while the list right-click menu is open', async () => {
    const { client, user } = await setup([email('a'), email('b')])
    client.selectEmails.mockResolvedValue({
      items: ['a', 'b'].map((id) => ({ id, accountId: account.id, folderId: inbox.id, isRead: true, isStarred: false, archived: false, localOnly: false })),
      truncated: false,
    })

    // Right-clicking a list row opens the context menu; pressing Ctrl+A closes it and selects all messages.
    fireEvent.contextMenu(rows()[0])
    expect(await screen.findByRole('menu', { name: 'Menu da mensagem' })).toBeInTheDocument()
    await user.keyboard('{Control>}a{/Control}')
    expect(await toolbar().findByText('2 selecionadas')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('menu', { name: 'Menu da mensagem' })).not.toBeInTheDocument())

    // Esc exits selection mode; pressing Ctrl+A again outside selection mode selects all again.
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('toolbar', { name: 'Ações para mensagens selecionadas' })).not.toBeInTheDocument()
    await user.keyboard('{Control>}a{/Control}')
    expect(await toolbar().findByText('2 selecionadas')).toBeInTheDocument()

    // Ctrl+A inside a text input never steals list selection.
    await user.keyboard('{Escape}')
    client.selectEmails.mockClear()
    const input = document.createElement('input')
    document.body.appendChild(input)
    try {
      input.focus()
      await user.keyboard('{Control>}a{/Control}')
      expect(client.selectEmails).not.toHaveBeenCalled()
      expect(screen.queryByRole('toolbar', { name: 'Ações para mensagens selecionadas' })).not.toBeInTheDocument()
    } finally {
      input.remove()
    }
  })

  it('selects unread messages in one click, deselects individual items by avatar, and marks read or deletes', async () => {
    const { client, user } = await setup([
      email('u1', { isRead: false }),
      email('r1', { isRead: true }),
      email('u2', { isRead: false }),
    ])
    client.selectEmails.mockResolvedValue({
      items: ['u1', 'u2'].map((id) => ({ id, accountId: account.id, folderId: inbox.id, isRead: false, isStarred: false, archived: false, localOnly: false })),
      truncated: false,
    })

    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    await user.click(toolbar().getByRole('button', { name: 'Selecionar não lidas' }))
    expect(await toolbar().findByText('2 selecionadas')).toBeInTheDocument()
    expect(client.selectEmails).toHaveBeenCalledWith(expect.objectContaining({
      folderRole: 'inbox',
      unread: true,
      keepIds: [],
      limit: null,
      cursor: null,
    }))
    expect(toolbar().getByRole('button', { name: 'Selecionar não lidas' })).toHaveAttribute('aria-pressed', 'true')
    expect(toolbar().getByRole('button', { name: 'Selecionar tudo' })).toBeInTheDocument()

    // Hover/picked avatar advertises deselecting and toggles off the single row on click.
    const firstAvatar = rows()[0].querySelector('[data-slot="email-avatar-select"]')!
    expect(firstAvatar).toHaveAttribute('title', 'Desmarcar mensagem')
    await user.click(firstAvatar)
    expect(toolbar().getByText('1 selecionada')).toBeInTheDocument()
    expect(toolbar().getByRole('button', { name: 'Selecionar não lidas' })).toHaveAttribute('aria-pressed', 'false')

    // Mark remaining selected unread message as read in one click.
    await user.click(toolbar().getByRole('button', { name: 'Marcar como lida' }))
    await waitFor(() => expect(client.setFlags).toHaveBeenCalledWith(['u2'], 'read', true))
    expect(await screen.findByText('1 mensagem marcada como lida')).toBeInTheDocument()

    // Remaining item stays selected and can be deleted right away.
    await user.click(toolbar().getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(client.deleteEmails).toHaveBeenCalledWith(['u2'], false, true))
  })

  it('notifies without clearing existing selection when no unread messages match Select unread', async () => {
    const { client, user } = await setup([email('a', { isRead: true }), email('b', { isRead: true })])
    client.selectEmails.mockResolvedValue({ items: [], truncated: false })

    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    await user.click(rows()[0])
    expect(toolbar().getByText('1 selecionada')).toBeInTheDocument()

    await user.click(toolbar().getByRole('button', { name: 'Selecionar não lidas' }))
    expect(await screen.findByText('Nenhuma mensagem não lida para selecionar')).toBeInTheDocument()
    expect(toolbar().getByText('1 selecionada')).toBeInTheDocument()
    expect(within(rows()[0]).getByRole('checkbox')).toHaveAttribute('aria-checked', 'true')
  })

  it('hides Select unread when the view already filters to unread messages', async () => {
    const { user } = await setup([email('u1', { isRead: false })])
    // Unread filter tab
    await user.click(screen.getByRole('tab', { name: 'Não lidas' }))
    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    expect(toolbar().queryByRole('button', { name: 'Selecionar não lidas' })).not.toBeInTheDocument()
    await user.click(toolbar().getByRole('button', { name: 'Concluir' }))

    // All Unread sidebar view
    await user.click(screen.getByRole('button', { name: 'Não lidas' }))
    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    expect(toolbar().queryByRole('button', { name: 'Selecionar não lidas' })).not.toBeInTheDocument()
  })

  it('keeps Mark as read and Delete visible at tight widths while folding Select unread and secondary actions into More', async () => {
    const observers: { instance: FakeResizeObserver; cb: ResizeObserverCallback; target: Element }[] = []
    class FakeResizeObserver {
      private cb: ResizeObserverCallback
      constructor(cb: ResizeObserverCallback) { this.cb = cb }
      observe(target: Element) { observers.push({ instance: this, cb: this.cb, target }) }
      unobserve(target: Element) {
        for (let i = observers.length - 1; i >= 0; i--) {
          if (observers[i].instance === this && observers[i].target === target) observers.splice(i, 1)
        }
      }
      disconnect() {
        for (let i = observers.length - 1; i >= 0; i--) {
          if (observers[i].instance === this) observers.splice(i, 1)
        }
      }
    }
    const originalRO = globalThis.ResizeObserver
    globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver
    const emitToolbarWidth = (width: number) => {
      const bar = screen.getByRole('toolbar', { name: 'Ações para mensagens selecionadas' })
      let matched = 0
      act(() => {
        for (const { cb, target } of observers) {
          if (target !== bar) continue
          matched += 1
          cb([{
            target,
            contentRect: { width },
            borderBoxSize: [{ inlineSize: width, blockSize: 48 }],
            contentBoxSize: [{ inlineSize: width, blockSize: 48 }],
          } as unknown as ResizeObserverEntry], {} as ResizeObserver)
        }
      })
      expect(matched).toBeGreaterThan(0)
    }

    try {
      const { client, user } = await setup([email('u1', { isRead: false }), email('r1', { isRead: true })])
      client.selectEmails.mockResolvedValue({
        items: [{ id: 'u1', accountId: account.id, folderId: inbox.id, isRead: false, isStarred: false, archived: false, localOnly: false }],
        truncated: false,
      })

      await user.click(screen.getByRole('button', { name: 'Selecionar' }))
      emitToolbarWidth(400)
      expect(toolbar().getByRole('button', { name: 'Arquivar' })).toBeInTheDocument()
      expect(toolbar().queryByRole('button', { name: 'Selecionar não lidas' })).not.toBeInTheDocument()
      expect(toolbar().queryByRole('button', { name: 'Adicionar estrela' })).not.toBeInTheDocument()

      emitToolbarWidth(320)

      expect(toolbar().getByRole('button', { name: 'Marcar como lida' })).toBeInTheDocument()
      expect(toolbar().getByRole('button', { name: 'Excluir' })).toBeInTheDocument()
      expect(toolbar().queryByRole('button', { name: 'Selecionar não lidas' })).not.toBeInTheDocument()
      expect(toolbar().queryByRole('button', { name: 'Adicionar estrela' })).not.toBeInTheDocument()
      expect(toolbar().queryByRole('button', { name: 'Arquivar' })).not.toBeInTheDocument()

      // jsdom has no layout, so pointerdown at (0, 0) is claimed by the panel resize handle;
      // fireEvent.click opens Base UI menus just as in mail-rail.test.tsx.
      fireEvent.click(toolbar().getByRole('button', { name: 'Mais ações' }))
      const menu = await screen.findByRole('menu')
      expect(within(menu).getByRole('menuitem', { name: 'Adicionar estrela' })).toBeInTheDocument()
      expect(within(menu).getByRole('menuitem', { name: 'Arquivar' })).toBeInTheDocument()
      await user.click(within(menu).getByRole('menuitem', { name: 'Selecionar não lidas' }))
      expect(await toolbar().findByText('1 selecionada')).toBeInTheDocument()
    } finally {
      globalThis.ResizeObserver = originalRO
    }
  })

  it('restores Junk and cross-account Trash messages to their own account inboxes with combined undo', async () => {
    const acc1 = exampleAccount({ id: 'acc-1', displayName: 'Trabalho', emailAddress: 'work@example.com' })
    const acc2 = exampleAccount({ id: 'acc-2', displayName: 'Pessoal', emailAddress: 'me@example.com' })
    const f1Inbox: Folder = { ...folder('i1', 'inbox'), accountId: acc1.id }
    const f1Junk: Folder = { ...folder('j1', 'junk'), accountId: acc1.id }
    const f2Inbox: Folder = { ...folder('i2', 'inbox'), accountId: acc2.id }
    const f2Trash: Folder = { ...folder('t2', 'trash'), accountId: acc2.id }
    const client = testClient([acc1, acc2])
    client.listFolders.mockResolvedValue([f1Inbox, f1Junk, f2Inbox, f2Trash])
    client.listSyncStates.mockResolvedValue([])
    const items = [
      email('m1', { accountId: acc1.id, folderId: f1Junk.id }),
      email('m2', { accountId: acc2.id, folderId: f2Trash.id }),
    ]
    client.listEmails.mockResolvedValue(page(items))
    client.moveEmails
      .mockResolvedValueOnce({ batchId: 'b1', undoUntil: '2099-01-01T00:00:00Z', undoable: true, serverCopiesGone: 0, skippedIds: [] })
      .mockResolvedValueOnce({ batchId: 'b2', undoUntil: '2099-01-01T00:00:00Z', undoable: true, serverCopiesGone: 0, skippedIds: [] })
    const user = userEvent.setup()
    render(<>{withTitleBar(<Workbench client={client} />)}<Toaster /></>)
    await screen.findByRole('list', { name: 'Lista de mensagens' })

    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    for (const row of rows()) await user.click(row)
    await user.click(toolbar().getByRole('button', { name: 'Mover para a Caixa de entrada' }))

    await waitFor(() => expect(client.moveEmails).toHaveBeenCalledTimes(2))
    expect(client.moveEmails).toHaveBeenNthCalledWith(1, ['m1'], f1Inbox.id, true)
    expect(client.moveEmails).toHaveBeenNthCalledWith(2, ['m2'], f2Inbox.id, true)
    expect(await screen.findByText('Movida de volta para a Caixa de entrada')).toBeInTheDocument()
    await act(async () => { await user.click(screen.getByRole('button', { name: 'Desfazer' })) })
    await waitFor(() => expect(client.undoMove).toHaveBeenCalledTimes(2))
    expect(client.undoMove).toHaveBeenCalledWith('b1')
    expect(client.undoMove).toHaveBeenCalledWith('b2')
  })

  it('hides archive/snooze and batch-unblocks distinct senders in the Blocked view', async () => {
    const client = testClient([account])
    client.listFolders.mockResolvedValue([inbox, trash])
    client.listSyncStates.mockResolvedValue([])
    client.listSenderRules.mockResolvedValue({
      ownAddresses: [account.emailAddress],
      rules: [
        { address: 'spam1@example.com', name: null, messageCount: 2, latestReceivedAt: '2026-10-18T08:00:00Z', isPriority: false, isBlocked: true, showInMainList: false, detectedCategory: 'personal', updatedAt: '2026-10-18T08:00:00Z' },
        { address: 'spam2@example.com', name: null, messageCount: 1, latestReceivedAt: '2026-10-18T08:00:00Z', isPriority: false, isBlocked: true, showInMainList: false, detectedCategory: 'personal', updatedAt: '2026-10-18T08:00:00Z' },
      ],
    })
    const blockedItems = [
      email('b1', { from: { name: 'Spam 1', address: 'spam1@example.com' }, isBlocked: true }),
      email('b2', { from: { name: 'Spam 1', address: 'spam1@example.com' }, isBlocked: true }),
      email('b3', { from: { name: 'Spam 2', address: 'spam2@example.com' }, isBlocked: true }),
    ]
    client.listEmails.mockImplementation(async (q) => page(q.blocked === 'only' ? blockedItems : []))
    const user = userEvent.setup()
    render(<>{withTitleBar(<Workbench client={client} />)}<Toaster /></>)

    // Open "Mais" then "Bloqueados" in sidebar.
    await user.click(await screen.findByRole('button', { name: 'Mais' }))
    await user.click(await screen.findByRole('button', { name: /Bloqueados/ }))
    await screen.findByText('Mensagem b1')

    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    expect(toolbar().queryByRole('button', { name: 'Arquivar' })).not.toBeInTheDocument()
    expect(toolbar().queryByRole('button', { name: 'Adiar' })).not.toBeInTheDocument()
    for (const row of rows()) await user.click(row)
    await user.click(toolbar().getByRole('button', { name: 'Desbloquear remetentes' }))

    await waitFor(() => expect(client.setSenderRule).toHaveBeenCalledTimes(2))
    expect(client.setSenderRule).toHaveBeenCalledWith('spam1@example.com', false, false)
    expect(client.setSenderRule).toHaveBeenCalledWith('spam2@example.com', false, false)
    expect(await screen.findByText('2 remetentes desbloqueados')).toBeInTheDocument()
  })

  it('offers one-click removal from the active tag in a Tag view', async () => {
    const client = testClient([account])
    client.listFolders.mockResolvedValue([inbox, trash])
    client.listSyncStates.mockResolvedValue([])
    client.listMailTags.mockResolvedValue([
      { id: 'tag-1', name: 'Pendente', color: '#2563eb', sortOrder: 0, totalCount: 2, unreadCount: 0, createdAt: '2026-10-18T08:00:00Z', updatedAt: '2026-10-18T08:00:00Z' },
    ])
    const tagged = [
      email('t1', { tagIds: ['tag-1'] }),
      email('t2', { tagIds: ['tag-1'] }),
    ]
    client.listEmails.mockImplementation(async (q) => page(q.tagId === 'tag-1' ? tagged : []))
    const user = userEvent.setup()
    render(<>{withTitleBar(<Workbench client={client} />)}<Toaster /></>)

    await user.click(await screen.findByRole('button', { name: /Pendente/ }))
    await screen.findByText('Mensagem t1')
    await user.click(screen.getByRole('button', { name: 'Selecionar' }))
    for (const row of rows()) await user.click(row)
    await user.click(toolbar().getByRole('button', { name: 'Remover de “Pendente”' }))

    await waitFor(() => expect(client.setEmailTags).toHaveBeenCalledWith({
      emailIds: ['t1', 't2'],
      addTagIds: [],
      removeTagIds: ['tag-1'],
    }, true))
  })
})
