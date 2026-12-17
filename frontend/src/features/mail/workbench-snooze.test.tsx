import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Toaster } from '@/components/ui/toast'
import { createMockClient } from '@/lib/mock-client'
import { withTitleBar } from '@/test/title-bar'
import type { EmailDetail, EmailPage, EmailSummary, Folder } from '@/generated/accounts'
import { exampleAccount, exampleFolderSyncState, exampleSyncState, testClient } from '@/features/accounts/test-fixtures'
import { Workbench } from './workbench'

function renderWorkbench(client = createMockClient()) {
  return {
    client,
    ...render(
      <TooltipProvider>
        {withTitleBar(<Workbench client={client} />)}
        <Toaster />
      </TooltipProvider>,
    ),
  }
}

const mailRows = () => within(screen.getByRole('list', { name: 'Lista de mensagens' })).getAllByRole('listitem')

describe('Workbench snooze workflow', () => {
  it('shows Snoozed dynamically in the sidebar after snoozing, supports unsnooze, and hides again when empty', async () => {
    const user = userEvent.setup()
    renderWorkbench()

    // Switch from Now to Inbox so inbox messages are listed.
    const inboxNav = await screen.findByRole('button', { name: /Caixa de entrada/ })
    await user.click(inboxNav)
    await screen.findByRole('list', { name: 'Lista de mensagens' })

    // Initially no snoozed emails -> "Adiados" is hidden in the sidebar.
    expect(screen.queryByRole('button', { name: /Adiados/ })).not.toBeInTheDocument()

    // Open the first message and click the toolbar Snooze button.
    await user.click(mailRows()[0])
    const readerToolbar = await screen.findByRole('toolbar', { name: 'Ações da mensagem' })
    const snoozeButton = within(readerToolbar).getByRole('button', { name: 'Adiar' })
    await user.click(snoozeButton)

    // Pick "Amanhã de manhã" preset -> immediately snoozes and shows undo toast.
    const tomorrow = await screen.findByRole('button', { name: /Amanhã de manhã/ })
    await user.click(tomorrow)

    expect(await screen.findByText(/Adiada até /)).toBeInTheDocument()

    // "Adiados" appears dynamically in the sidebar with count 1.
    const snoozedNav = await screen.findByRole('button', { name: /Adiados/ })
    await user.click(snoozedNav)

    // Open the snoozed message and click "Cancelar adiamento" in the snoozed banner.
    await waitFor(() => expect(mailRows().length).toBe(1))
    await user.click(mailRows()[0])

    const unsnoozeButtons = await screen.findAllByRole('button', { name: 'Cancelar adiamento' })
    await user.click(unsnoozeButtons[0])

    // Once empty, "Adiados" auto-hides from the sidebar and permanently falls back to Inbox.
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Adiados/ })).not.toBeInTheDocument()
    })

    // Snoozing another inbox message now must keep the user in Inbox (not teleport back to Snoozed).
    await waitFor(() => expect(mailRows().length).toBeGreaterThan(1))
    await user.click(mailRows()[0])
    const readerToolbar2 = await screen.findByRole('toolbar', { name: 'Ações da mensagem' })
    await user.click(within(readerToolbar2).getByRole('button', { name: 'Adiar' }))
    await user.click(await screen.findByRole('button', { name: /Amanhã de manhã/ }))

    // Sidebar shows "Adiados" again, while the active list stays in Inbox (>1 rows, not 1 snoozed row).
    expect(await screen.findByRole('button', { name: /Adiados/ })).toBeInTheDocument()
    expect(mailRows().length).toBeGreaterThan(1)
  })

  it('acknowledges an awakened snooze reminder badge when the message is opened', async () => {
    const account = exampleAccount({ displayName: 'Trabalho' })
    const inbox: Folder = {
      id: 'inbox', accountId: account.id, parentId: null, name: 'INBOX', role: 'inbox',
      selectable: true, countsKnown: true, unreadCount: 1, totalCount: 1, archivedCount: 0,
      origin: 'remote', archivedUnreadCount: 0, snoozedCount: 0, snoozedUnreadCount: 0,
    }
    const summary: EmailSummary = {
      id: 'msg-awake', accountId: account.id, folderId: inbox.id, subject: 'Teste de lembrete vencido',
      from: { name: 'Alice', address: 'alice@example.com' }, preview: 'Confira',
      receivedAt: '2026-10-18T08:00:00.000Z', isRead: false, isStarred: false,
      hasAttachment: false, bodyState: 'ready', previewState: 'ready', offlineState: 'offlineReady',
      pendingChanges: false, matchSnippet: null, to: { addresses: [], total: 0 },
      localOnly: false, archived: false, senderGroup: null,
      snoozeAwakenedAt: '2026-10-20T09:00:00.000Z', snoozePending: true,
    }
    const page: EmailPage = {
      items: [summary],
      nextCursor: null,
      coverage: {
        headersComplete: true, bodiesComplete: false, indexedBodies: 0,
        syncedAfter: null, syncedBefore: null, windowCapped: false, historyReachedEnd: false,
      },
    }
    const detail: EmailDetail = {
      summary, to: [], cc: [], replyTo: [], body: null, receivedAs: null, bodyFailure: null, attachments: [],
    }
    const client = testClient([account])
    client.listFolders.mockResolvedValue([inbox])
    client.listSyncStates.mockResolvedValue([exampleSyncState({ folders: [exampleFolderSyncState(inbox.id)] })])
    client.listEmails.mockResolvedValue(page)
    client.getEmail.mockResolvedValue(detail)

    const user = userEvent.setup()
    renderWorkbench(client)
    await screen.findByRole('list', { name: 'Lista de mensagens' })

    // Badge is shown before opening.
    expect(screen.getByText('Adiada')).toBeInTheDocument()

    // Opening the message triggers acknowledgeSnooze.
    await user.click(mailRows()[0])
    await waitFor(() => {
      expect(client.acknowledgeSnooze).toHaveBeenCalledWith(['msg-awake'])
    })
  })
})
