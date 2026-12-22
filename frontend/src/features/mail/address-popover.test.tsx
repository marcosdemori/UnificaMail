import { act, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Toaster } from '@/components/ui/toast'
import { TooltipProvider } from '@/components/ui/tooltip'
import {
  exampleAccount,
  exampleFolderSyncState,
  exampleSyncState,
  testClient,
} from '@/features/accounts/test-fixtures'
import { DEFAULT_NOTIFICATIONS } from '@/features/notifications/defaults'
import { DEFAULT_ASSISTANT } from '@/features/settings/settings-queries'
import type {
  AiState,
  ConversationPage,
  Draft,
  EmailDetail,
  EmailPage,
  EmailSummary,
  Folder,
  MailAddress,
} from '@/generated/accounts'
import { i18n } from '@/i18n'
import { withTitleBar } from '@/test/title-bar'
import { EmailView } from './email-view'
import { distinctReplyTo } from './format'
import { Workbench } from './workbench'

const account = exampleAccount({ emailAddress: 'work@example.com' })
const inbox: Folder = {
  id: 'inbox',
  accountId: account.id,
  parentId: null,
  name: 'INBOX',
  role: 'inbox',
  selectable: true,
  countsKnown: true,
  unreadCount: 1,
  totalCount: 1,
  archivedCount: 0,
  origin: 'remote',
  archivedUnreadCount: 0,
}

const ALICE: MailAddress = { name: 'Alice', address: 'alice@example.com' }
const BOB: MailAddress = { name: 'Bob', address: 'bob@example.com' }
const CAROL: MailAddress = { name: 'Carol', address: 'carol@example.com' }
const REPLY: MailAddress = { name: 'Reply Desk', address: 'reply@example.com' }

const CONNECTION = {
  id: 'c1',
  providerId: 'openai',
  name: 'OpenAI',
  protocol: 'openaiCompatible' as const,
  baseUrl: 'https://api.openai.com/v1',
  useProxy: false,
  hasKey: true,
}

const readyAi: AiState = {
  connections: [CONNECTION],
  defaultModel: { connectionId: 'c1', modelId: 'gpt-4o-mini', name: 'GPT-4o mini', contextLength: null, outputLength: null },
  translationModel: null,
  route: { kind: 'direct' },
  proxyPasswordSet: false,
}

function makeSummary(overrides: Partial<EmailSummary> = {}): EmailSummary {
  return {
    senderGroup: null,
    id: 'm1',
    accountId: account.id,
    folderId: inbox.id,
    subject: 'Sincronização do andamento do projeto',
    from: ALICE,
    preview: 'Prévia do corpo',
    receivedAt: '2026-10-18T10:00:00.000Z',
    isRead: true,
    isStarred: false,
    hasAttachment: false,
    bodyState: 'ready',
    previewState: 'ready',
    offlineState: 'offlineReady',
    pendingChanges: false,
    matchSnippet: null,
    to: { addresses: [BOB], total: 1 },
    localOnly: false,
    archived: false,
    ...overrides,
  }
}

function makeDetail(
  summary: EmailSummary = makeSummary(),
  overrides: Partial<EmailDetail> = {},
): EmailDetail {
  return {
    summary,
    to: [BOB],
    cc: [CAROL],
    replyTo: [REPLY],
    attachments: [],
    receivedAs: null,
    bodyFailure: null,
    body: { text: `Corpo ${summary.id}`, hasHtml: false, truncated: false, remoteImagesBlocked: 0 },
    ...overrides,
  }
}

function makeDraft(overrides: Partial<Draft> = {}): Draft {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    accountId: account.id,
    senderAddress: null,
    kind: 'new',
    origin: 'user',
    sourceEmailId: null,
    to: [],
    cc: [],
    bcc: [],
    subject: '',
    bodyHtml: '',
    bodyText: '',
    inReplyTo: null,
    references: null,
    templateId: null,
    untouchedFingerprint: null,
    createdAt: '2026-10-23T00:00:00Z',
    updatedAt: '2026-10-23T00:00:00Z',
    revision: 1,
    attachments: [],
    ...overrides,
  }
}

function page(items: EmailSummary[]): EmailPage {
  return {
    items,
    nextCursor: null,
    coverage: {
      headersComplete: true,
      bodiesComplete: false,
      indexedBodies: 0,
      syncedAfter: '2026-09-18',
      syncedBefore: null,
      windowCapped: false,
      historyReachedEnd: false,
    },
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('distinctReplyTo', () => {
  it('hides empty or redundant reply-to addresses and keeps distinct ones', () => {
    expect(distinctReplyTo(ALICE, [])).toEqual([])
    expect(distinctReplyTo(ALICE, [{ name: null, address: '  ' }])).toEqual([])
    expect(distinctReplyTo(ALICE, [{ name: 'Alice', address: 'ALICE@Example.com' }])).toEqual([])
    expect(distinctReplyTo(ALICE, [REPLY])).toEqual([REPLY])
  })
})

describe('reader address chips and popovers', () => {
  it('renders clickable From/To/Cc/distinct Reply-To in EmailView, hides redundant Reply-To, and copies address', async () => {
    const client = testClient([account])
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    const writeText = vi.fn().mockResolvedValue(undefined)
    const user = userEvent.setup()
    const clipboard: Clipboard | undefined = navigator.clipboard
    if (clipboard) {
      vi.spyOn(clipboard, 'writeText').mockImplementation(writeText)
    } else {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    }

    try {
      const { rerender } = render(
        <TooltipProvider>
          <EmailView
            client={client}
            email={makeDetail()}
            accounts={[account]}
            folders={[inbox]}
            loading={false}
            error={null}
            downloading={false}
            onDownload={vi.fn()}
            onFlag={vi.fn()}
            onClose={vi.fn()}
            onRespond={vi.fn()}
          />
          <Toaster />
        </TooltipProvider>,
      )

      // Compact single-line header surfaces distinct Reply-To even before expanding details.
      expect(screen.getByText('Responder para:')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Reply Desk <reply@example.com>' })).toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: 'Mostrar detalhes dos destinatários' }))

      const fromButtons = screen.getAllByRole('button', { name: 'Alice <alice@example.com>' })
      expect(fromButtons).toHaveLength(1)
      const fullFromTrigger = fromButtons[0]
      expect(within(fullFromTrigger).getByText('Alice')).toHaveClass('font-bold')
      expect(within(fullFromTrigger).getByText('alice@example.com')).toHaveClass('text-blue-600')
      expect(fullFromTrigger).not.toHaveTextContent('<alice@example.com>')

      const toTrigger = screen.getByRole('button', { name: 'Bob <bob@example.com>' })
      expect(toTrigger).toHaveClass('text-blue-600')
      expect(within(toTrigger).getByText('Bob')).toHaveClass('font-semibold')
      expect(within(toTrigger).getByText('<bob@example.com>')).toBeInTheDocument()

      expect(screen.getByText('Para')).toBeInTheDocument()
      expect(screen.getByText('Cc')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Carol <carol@example.com>' })).toBeInTheDocument()
      expect(screen.getByText('Local')).toBeInTheDocument()
      expect(screen.getByText(/Caixa de entrada/)).toBeInTheDocument()

      await user.click(fromButtons[0])
      const card = await screen.findByRole('dialog', { name: 'Cartão de contato de alice@example.com' })
      expect(within(card).getByText('Alice')).toHaveClass('select-text')
      expect(within(card).getByText('alice@example.com')).toHaveClass('select-text')
      expect(within(card).queryByRole('switch', { name: 'Resumir automaticamente' })).not.toBeInTheDocument()
      await user.click(within(card).getByRole('button', { name: 'Copiar endereço de e-mail' }))
      await waitFor(() => expect(writeText).toHaveBeenCalledWith('alice@example.com'))
      expect(await screen.findByText('Endereço de e-mail copiado')).toBeInTheDocument()

      rerender(
        <TooltipProvider>
          <EmailView
            client={client}
            email={makeDetail(makeSummary(), { replyTo: [{ name: 'Alice', address: 'ALICE@example.com' }] })}
            accounts={[account]}
            folders={[inbox]}
            loading={false}
            error={null}
            downloading={false}
            onDownload={vi.fn()}
            onFlag={vi.fn()}
            onClose={vi.fn()}
            onRespond={vi.fn()}
          />
          <Toaster />
        </TooltipProvider>,
      )
      expect(screen.queryByText('Responder para:')).not.toBeInTheDocument()
    } finally {
      if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard)
      else Reflect.deleteProperty(navigator, 'clipboard')
    }
  })

  it('keeps sender inline without duplicating the address when the display name is absent or equals the address', () => {
    const client = testClient([account])
    const renderView = (from: MailAddress) => (
      <TooltipProvider>
        <EmailView
          client={client}
          email={makeDetail(makeSummary({ from }))}
          accounts={[account]}
          folders={[inbox]}
          loading={false}
          error={null}
          downloading={false}
          onDownload={vi.fn()}
          onFlag={vi.fn()}
          onClose={vi.fn()}
          onRespond={vi.fn()}
        />
      </TooltipProvider>
    )
    const { rerender } = render(renderView(ALICE))
    const namedButton = screen.getByRole('button', { name: 'Alice <alice@example.com>' })
    expect(Array.from(namedButton.children).map((child) => child.textContent)).toEqual([
      'Alice',
      'alice@example.com',
    ])

    const addressOnly: MailAddress = { name: null, address: 'plain@example.com' }
    rerender(renderView(addressOnly))
    const addressOnlyButton = screen.getByRole('button', { name: addressOnly.address })
    expect(Array.from(addressOnlyButton.children).map((child) => child.textContent)).toEqual([
      addressOnly.address,
    ])

    rerender(renderView({ name: 'PLAIN@example.com', address: addressOnly.address }))
    const duplicateNameButton = screen.getByRole('button', { name: addressOnly.address })
    expect(Array.from(duplicateNameButton.children).map((child) => child.textContent)).toEqual([
      addressOnly.address,
    ])
  })

  it('shows a compact second-row recipient summary with up to five names and accurate remaining counts in pt-BR and en', async () => {
    const client = testClient([account])
    const renderView = (detail: EmailDetail) => (
      <TooltipProvider>
        <EmailView
          client={client}
          email={detail}
          accounts={[account]}
          folders={[inbox]}
          loading={false}
          error={null}
          downloading={false}
          onDownload={vi.fn()}
          onFlag={vi.fn()}
          onClose={vi.fn()}
          onRespond={vi.fn()}
        />
      </TooltipProvider>
    )
    const user = userEvent.setup()
    const { rerender } = render(renderView(makeDetail(makeSummary(), {
      to: [BOB, CAROL, ALICE],
      cc: [REPLY],
      replyTo: [],
    })))

    expect(screen.getByText('Para:')).toBeInTheDocument()
    expect(screen.getByText('Bob, Carol, Alice, Reply Desk')).toBeInTheDocument()

    const many = Array.from({ length: 6 }, (_, index) => ({
      name: `Person ${index + 1}`,
      address: `p${index + 1}@example.com`,
    }))
    rerender(renderView(makeDetail(makeSummary(), { to: many, cc: [], replyTo: [] })))
    expect(screen.getByText('Person 1, Person 2, Person 3, Person 4, Person 5 +1')).toBeInTheDocument()

    try {
      await act(async () => { await i18n.changeLanguage('en') })
      expect(screen.getByText('To:')).toBeInTheDocument()
      expect(screen.getByText('Person 1, Person 2, Person 3, Person 4, Person 5 +1 more')).toBeInTheDocument()
    } finally {
      await act(async () => { await i18n.changeLanguage('pt-BR') })
    }

    await user.click(screen.getByRole('button', { name: 'Mostrar detalhes dos destinatários' }))
    const toggle = screen.getByRole('button', { name: 'Ocultar detalhes dos destinatários' })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const details = screen.getByText('Local').closest('dl')!
    expect(within(details).queryByText(/\+1/)).not.toBeInTheDocument()
    expect(within(details).getByRole('button', { name: 'Person 6 <p6@example.com>' })).toBeInTheDocument()
    expect(within(details).getByText('Para')).toBeInTheDocument()
    expect(within(details).getByText('Local')).toBeInTheDocument()
  })

  it('activates inactive ConversationView card on compact sender click and exposes expanded From/To/Cc/Reply-To chips', async () => {
    const client = testClient([account])
    const m1 = makeSummary({ id: 'm1', receivedAt: '2026-10-18T08:00:00.000Z' })
    const m2 = makeSummary({
      id: 'm2',
      receivedAt: '2026-10-18T09:00:00.000Z',
      from: { name: 'Frank', address: 'frank@example.com' },
    })
    const conversation: ConversationPage = { messages: [m1, m2], possiblyIncomplete: false }
    const details: Record<string, EmailDetail> = {
      m1: makeDetail(m1),
      m2: makeDetail(m2, { to: [ALICE], cc: [], replyTo: [] }),
    }
    client.listFolders.mockResolvedValue([inbox])
    client.listSyncStates.mockResolvedValue([exampleSyncState({ folders: [exampleFolderSyncState('inbox')] })])
    client.listEmails.mockResolvedValue(page([m2]))
    client.getEmail.mockImplementation(async (id) => details[id] ?? details.m2)
    client.getConversation.mockResolvedValue(conversation)

    const user = userEvent.setup()
    render(<>{withTitleBar(<Workbench client={client} />)}<Toaster /></>)

    const list = await screen.findByRole('list', { name: 'Lista de mensagens' })
    await user.click(within(list).getAllByRole('listitem')[0])
    expect(await screen.findByText('Corpo m1')).toBeInTheDocument()
    expect(await screen.findByText('Corpo m2')).toBeInTheDocument()
    expect(screen.getByText('Corpo m2').closest('article')).toHaveAttribute('data-active', 'true')

    // Clicking the compact sender chip on an inactive card activates that card and opens the popover.
    await user.click(screen.getByRole('button', { name: 'Alice <alice@example.com>' }))
    expect(await screen.findByRole('dialog', { name: 'Cartão de contato de alice@example.com' })).toBeInTheDocument()
    expect(screen.getByText('Corpo m1').closest('article')).toHaveAttribute('data-active', 'true')

    // Expand m1's recipient summary to reveal clickable To/Cc/Reply-To chips, and verify clicking inside details does not collapse the card.
    await user.keyboard('{Escape}')
    const m1Card = screen.getByText('Corpo m1').closest('article')!
    await user.click(within(m1Card).getByRole('button', { name: 'Mostrar detalhes dos destinatários' }))
    expect(within(m1Card).getByRole('button', { name: 'Bob <bob@example.com>' })).toBeInTheDocument()
    expect(within(m1Card).getByRole('button', { name: 'Carol <carol@example.com>' })).toBeInTheDocument()
    expect(within(m1Card).getByRole('button', { name: 'Reply Desk <reply@example.com>' })).toBeInTheDocument()
    await user.click(within(m1Card).getByText('Local'))
    expect(within(m1Card).getByText('Corpo m1')).toBeInTheDocument()
    expect(within(m1Card).getByRole('button', { name: 'Ocultar detalhes dos destinatários' })).toBeInTheDocument()
  })

  it('supports compose (+Shift), view contact, search exit from contact view, group, notifications, auto-summary, and Escape in Workbench', async () => {
    const client = testClient([account])
    const summary = makeSummary()
    const emailDetail = makeDetail(summary)
    client.listFolders.mockResolvedValue([inbox])
    client.listSyncStates.mockResolvedValue([exampleSyncState({ folders: [exampleFolderSyncState('inbox')] })])
    client.listEmails.mockResolvedValue(page([summary]))
    client.getEmail.mockResolvedValue(emailDetail)
    client.aiState.mockResolvedValue(readyAi)
    client.createDraft.mockImplementation(async (req) => makeDraft({ to: req.to ?? [] }))
    client.getDraft.mockImplementation(async () => makeDraft())

    const user = userEvent.setup()
    render(<>{withTitleBar(<Workbench client={client} />)}<Toaster /></>)

    const list = await screen.findByRole('list', { name: 'Lista de mensagens' })
    await user.click(within(list).getAllByRole('listitem')[0])
    expect(await screen.findByText('Corpo m1')).toBeInTheDocument()

    // 1. Escape closes only the open popover, keeping the opened email open.
    await user.click(screen.getByRole('button', { name: 'Alice <alice@example.com>' }))
    expect(await screen.findByRole('dialog', { name: 'Cartão de contato de alice@example.com' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Cartão de contato de alice@example.com' })).not.toBeInTheDocument())
    expect(screen.getByText('Corpo m1')).toBeInTheDocument()

    // 2. Group mail, New mail notifications, and Auto-summary switches when AI assistant is usable.
    await user.click(screen.getByRole('button', { name: 'Alice <alice@example.com>' }))
    let card = await screen.findByRole('dialog', { name: 'Cartão de contato de alice@example.com' })

    await user.click(within(card).getByRole('switch', { name: 'Agrupar e-mails' }))
    await waitFor(() => expect(client.setContactAggregation).toHaveBeenCalledWith(
      'alice@example.com',
      true,
    ))

    await user.click(within(card).getByRole('switch', { name: 'Notificações de novos e-mails' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenCalledWith({
      notifications: {
        ...DEFAULT_NOTIFICATIONS,
        mutedSenders: ['alice@example.com'],
      },
    }))

    const autoSummarySwitch = await within(card).findByRole('switch', { name: 'Resumir automaticamente' })
    await user.click(autoSummarySwitch)
    await waitFor(() => expect(client.updateSettings).toHaveBeenCalledWith({
      assistant: expect.objectContaining({
        summary: expect.objectContaining({ senders: ['alice@example.com'] }),
      }),
    }))

    await user.keyboard('{Escape}')

    // 3. View contact hides "Mostrar e-mails deste contato" for that active contact and keeps split reader open;
    // clicking Search exits Contact view rather than searching within the old contact's fromAddress.
    await user.click(screen.getByRole('button', { name: 'Mostrar detalhes dos destinatários' }))
    const bobChip = screen.getByRole('button', { name: 'Bob <bob@example.com>' })
    await user.click(bobChip)
    card = await screen.findByRole('dialog', { name: 'Cartão de contato de bob@example.com' })
    await user.click(within(card).getByRole('button', { name: 'Mostrar e-mails deste contato' }))
    await waitFor(() => expect(client.listEmails).toHaveBeenCalledWith(
      expect.objectContaining({ correspondentAddresses: ['bob@example.com'] }),
    ))
    expect(screen.getByText('Corpo m1')).toBeInTheDocument()

    await user.click(bobChip)
    card = await screen.findByRole('dialog', { name: 'Cartão de contato de bob@example.com' })
    expect(within(card).queryByRole('button', { name: 'Mostrar e-mails deste contato' })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')

    await user.click(screen.getByRole('button', { name: 'Carol <carol@example.com>' }))
    card = await screen.findByRole('dialog', { name: 'Cartão de contato de carol@example.com' })
    await user.click(within(card).getByRole('button', { name: 'Buscar e-mails com este endereço' }))
    await waitFor(() => expect(client.listEmails).toHaveBeenLastCalledWith(
      expect.objectContaining({
        text: 'carol@example.com',
        fromAddress: null,
      }),
    ))

    // 4. Compose to Bob: default openMode is 'window' -> normal click calls openComposer; Shift+click flips to inline.
    await user.click(bobChip)
    card = await screen.findByRole('dialog', { name: 'Cartão de contato de bob@example.com' })
    await user.click(within(card).getByRole('button', { name: 'Escrever e-mail' }))
    await waitFor(() => expect(client.createDraft).toHaveBeenCalledWith(expect.objectContaining({
      accountId: account.id,
      to: [{ name: 'Bob', address: 'bob@example.com' }],
    })))
    await waitFor(() => expect(client.openComposer).toHaveBeenCalledExactlyOnceWith(
      '11111111-1111-4111-8111-111111111111',
      true,
    ))

    await user.click(bobChip)
    card = await screen.findByRole('dialog', { name: 'Cartão de contato de bob@example.com' })
    await user.keyboard('{Shift>}')
    await user.click(within(card).getByRole('button', { name: 'Escrever e-mail' }))
    await user.keyboard('{/Shift}')
    await waitFor(() => expect(client.createDraft).toHaveBeenCalledTimes(2))
    expect(client.openComposer).toHaveBeenCalledTimes(1)
  })

  it('hides auto-summary for excluded accounts and disables notification toggle when muted at account or global level', async () => {
    const client = testClient([account])
    client.aiState.mockResolvedValue(readyAi)
    await client.updateSettings({
      assistant: { ...DEFAULT_ASSISTANT, enabled: true, excludedAccounts: [account.id] },
      notifications: { ...DEFAULT_NOTIFICATIONS, mutedAccounts: [account.id] },
    })
    client.updateSettings.mockClear()

    const user = userEvent.setup()
    const first = render(
      <TooltipProvider>
        <EmailView
          client={client}
          email={makeDetail()}
          loading={false}
          error={null}
          downloading={false}
          onDownload={vi.fn()}
          onFlag={vi.fn()}
          onClose={vi.fn()}
          onRespond={vi.fn()}
        />
      </TooltipProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Alice <alice@example.com>' }))
    let card = await screen.findByRole('dialog', { name: 'Cartão de contato de alice@example.com' })
    expect(within(card).queryByRole('switch', { name: 'Resumir automaticamente' })).not.toBeInTheDocument()
    expect(await within(card).findByText('Esta conta está silenciada')).toBeInTheDocument()
    const accountMutedSwitch = within(card).getByRole('switch', { name: 'Notificações de novos e-mails' })
    expect(accountMutedSwitch).toHaveAttribute('aria-disabled', 'true')
    await user.click(accountMutedSwitch)
    expect(client.updateSettings).not.toHaveBeenCalled()
    first.unmount()

    const client2 = testClient([account])
    await client2.updateSettings({
      notifications: { ...DEFAULT_NOTIFICATIONS, enabled: false },
    })
    render(
      <TooltipProvider>
        <EmailView
          client={client2}
          email={makeDetail()}
          loading={false}
          error={null}
          downloading={false}
          onDownload={vi.fn()}
          onFlag={vi.fn()}
          onClose={vi.fn()}
          onRespond={vi.fn()}
        />
      </TooltipProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Mostrar detalhes dos destinatários' }))
    await user.click(screen.getByRole('button', { name: 'Bob <bob@example.com>' }))
    card = await screen.findByRole('dialog', { name: 'Cartão de contato de bob@example.com' })
    expect(await within(card).findByText('As notificações estão desativadas')).toBeInTheDocument()
    expect(within(card).getByRole('switch', { name: 'Notificações de novos e-mails' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('supports priority switch, priorityOnly notification hint, own-address guard, and block/unblock callbacks', async () => {
    const client = testClient([account])
    await client.updateSettings({
      notifications: { ...DEFAULT_NOTIFICATIONS, priorityOnly: true },
    })
    const onSetPriority = vi.fn()
    const onBlock = vi.fn()
    const onUnblock = vi.fn()
    const user = userEvent.setup()

    const first = render(
      <TooltipProvider>
        <EmailView
          client={client}
          email={makeDetail()}
          loading={false}
          error={null}
          downloading={false}
          onDownload={vi.fn()}
          onFlag={vi.fn()}
          onClose={vi.fn()}
          onRespond={vi.fn()}
          addressActions={{
            isPriority: (addr) => addr === 'bob@example.com',
            onSetPriority,
            isBlocked: (addr) => addr === 'carol@example.com',
            onBlock,
            onUnblock,
            isOwnAddress: (addr) => addr === 'reply@example.com',
          }}
        />
      </TooltipProvider>,
    )

    // Non-priority sender gets priorityOnly hint and offers priority switch + block button.
    await user.click(screen.getByRole('button', { name: 'Alice <alice@example.com>' }))
    let card = await screen.findByRole('dialog', { name: 'Cartão de contato de alice@example.com' })
    expect(await within(card).findByText('Apenas remetentes prioritários enviam notificações')).toBeInTheDocument()
    await user.click(within(card).getByRole('switch', { name: /^(?:Remetente prioritário|Marcar como prioritário)$/ }))
    expect(onSetPriority).toHaveBeenCalledWith(ALICE, true)
    await user.click(within(card).getByRole('button', { name: 'Bloquear remetente' }))
    expect(onBlock).toHaveBeenCalledWith(ALICE)

    // Blocked sender offers Unblock and no Block button.
    await user.click(screen.getByRole('button', { name: 'Mostrar detalhes dos destinatários' }))
    await user.click(screen.getByRole('button', { name: 'Carol <carol@example.com>' }))
    card = await screen.findByRole('dialog', { name: 'Cartão de contato de carol@example.com' })
    expect(within(card).queryByRole('button', { name: 'Bloquear remetente' })).not.toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: 'Desbloquear' }))
    expect(onUnblock).toHaveBeenCalledWith(CAROL)

    // Own address never offers Block.
    await user.click(screen.getByRole('button', { name: 'Reply Desk <reply@example.com>' }))
    card = await screen.findByRole('dialog', { name: 'Cartão de contato de reply@example.com' })
    expect(within(card).queryByRole('button', { name: 'Bloquear remetente' })).not.toBeInTheDocument()
    first.unmount()
  })

  it('offers category pill dropdown and conditional show-in-main-list switch in AddressPopover', async () => {
    const client = testClient([account])
    const onSetSenderCategory = vi.fn()
    const onSetShowInMainList = vi.fn()
    const user = userEvent.setup()

    render(
      <TooltipProvider>
        <EmailView
          client={client}
          email={makeDetail()}
          loading={false}
          error={null}
          downloading={false}
          onDownload={vi.fn()}
          onFlag={vi.fn()}
          onClose={vi.fn()}
          onRespond={vi.fn()}
          addressActions={{
            isPriority: (addr) => addr === 'bob@example.com',
            getSenderCategory: (addr) => {
              if (addr === 'alice@example.com') return { effective: 'notifications', override: 'notifications', showInMainList: false }
              if (addr === 'bob@example.com') return { effective: 'newsletters', override: null, showInMainList: false }
              return { effective: 'personal', override: null, showInMainList: false }
            },
            onSetSenderCategory,
            onSetShowInMainList,
          }}
        />
      </TooltipProvider>,
    )

    // Non-personal, non-priority sender shows enabled main-list switch and category dropdown with reset.
    await user.click(screen.getByRole('button', { name: 'Alice <alice@example.com>' }))
    let card = await screen.findByRole('dialog', { name: 'Cartão de contato de alice@example.com' })
    const mainListSwitch = within(card).getByRole('switch', { name: 'Mostrar na lista principal' })
    expect(mainListSwitch).not.toBeChecked()
    expect(mainListSwitch).not.toHaveAttribute('aria-disabled', 'true')
    await user.click(mainListSwitch)
    expect(onSetShowInMainList).toHaveBeenCalledWith(ALICE, true)

    await user.click(within(card).getByRole('button', { name: 'Alterar categoria do remetente' }))
    await user.click(await screen.findByText('Redefinir para automático'))
    expect(onSetSenderCategory).toHaveBeenCalledWith(ALICE, null)

    // Priority sender in non-personal category has main-list switch checked & disabled with hint.
    await user.click(screen.getByRole('button', { name: 'Mostrar detalhes dos destinatários' }))
    await user.click(screen.getByRole('button', { name: 'Bob <bob@example.com>' }))
    card = await screen.findByRole('dialog', { name: 'Cartão de contato de bob@example.com' })
    const priorityMainList = within(card).getByRole('switch', { name: 'Mostrar na lista principal' })
    expect(priorityMainList).toBeChecked()
    expect(priorityMainList).toHaveAttribute('aria-disabled', 'true')
    expect(within(card).getByText('Remetentes prioritários sempre aparecem na lista principal')).toBeInTheDocument()

    // Personal sender hides the show-in-main-list switch.
    await user.click(screen.getByRole('button', { name: 'Carol <carol@example.com>' }))
    card = await screen.findByRole('dialog', { name: 'Cartão de contato de carol@example.com' })
    expect(within(card).queryByRole('switch', { name: 'Mostrar na lista principal' })).not.toBeInTheDocument()
  })
})
