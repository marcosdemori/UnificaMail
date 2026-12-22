import { act, render, screen, waitFor } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { EmailDetail, Folder } from '@/generated/accounts'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import { EmailView } from './email-view'
import { DEFAULT_MAIL_SETTINGS } from './mail-defaults'
import { i18n } from '@/i18n'

function setup() {
  render(
    <TooltipProvider>
      <EmailView
        client={testClient()} email={null} loading error={null} downloading={false}
        onDownload={vi.fn()} onFlag={vi.fn()} onClose={vi.fn()} onRespond={vi.fn()}
      />
    </TooltipProvider>,
  )
}

async function focus(name: string) {
  const target = screen.getByRole('button', { name })
  // Keyboard focus is how a disabled button's tooltip is reached (its wrapper takes the tab stop).
  for (let i = 0; i < 40; i++) {
    await userEvent.tab()
    if (document.activeElement === target || document.activeElement?.contains(target)) return
  }
  throw new Error(`could not focus ${name}`)
}

describe('reader toolbar tooltips', () => {
  it('updates actions that were previously module-level labels when the language changes', async () => {
    setup()
    await act(async () => { await i18n.changeLanguage('en') })
    expect(screen.getByRole('toolbar', { name: 'Message actions' })).toBeInTheDocument()
    for (const name of ['Archive', 'Reply', 'Reply all', 'Forward', 'Mark as unread', 'Add star', 'Close message']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    }
    expect(screen.queryByRole('button', { name: 'Responder' })).not.toBeInTheDocument()
  })

  it('uses tooltips, not native titles, and names every icon button', () => {
    setup()
    const bar = screen.getByRole('toolbar', { name: 'Ações da mensagem' })
    expect(bar.querySelectorAll('[title]')).toHaveLength(0)
    for (const name of ['Arquivar', 'Responder', 'Responder a todos', 'Encaminhar', 'Marcar como não lida', 'Adicionar estrela', 'Fechar mensagem']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    }
  })

  it('shows the Esc shortcut on the close button', async () => {
    setup()
    await focus('Fechar mensagem')
    expect(await screen.findByText('Fechar mensagem (Esc)')).toBeInTheDocument()
  })
})

describe('body failure guidance', () => {
  it.each([
    ['providerPolicy', 'yahoo', /bloqueou este download/],
    ['providerPolicy', 'yandex', /bloqueou este download/],
    ['providerPolicy', null, /bloqueou este download/],
    ['authentication', 'yahoo', /Não foi possível entrar na sua caixa de correio/],
  ] as const)('explains %s for %s and retries only when the reader asks', async (bodyFailure, providerId, expectedHint) => {
    const account = exampleAccount({ providerId })
    const email: EmailDetail = {
      summary: {
        senderGroup: null,
        id: 'policy-mail', accountId: account.id, folderId: 'inbox', subject: 'Policy failure',
        from: { name: null, address: 'synthetic@example.com' }, receivedAt: '2026-10-28T00:00:00Z',
        isRead: false, isStarred: false, pendingChanges: false, matchSnippet: null, to: { addresses: [], total: 0 }, localOnly: false, archived: false, hasAttachment: false, bodyState: 'failed', previewState: 'failed', offlineState: 'headersOnly', preview: '',
      },
      to: [], cc: [], replyTo: [], attachments: [], receivedAs: null, body: null, bodyFailure,
    }
    const onDownload = vi.fn()
    const client = testClient([account])
    render(<TooltipProvider><EmailView client={client} email={email} providerId={providerId} loading={false} error={null} downloading={false}
      onDownload={onDownload} onFlag={vi.fn()} onClose={vi.fn()} onRespond={vi.fn()} /></TooltipProvider>)
    expect(screen.getByRole('alert')).toHaveTextContent(expectedHint)
    if (bodyFailure === 'providerPolicy') expect(screen.queryByText(/Não foi possível entrar na sua caixa de correio/)).not.toBeInTheDocument()
    expect(onDownload).not.toHaveBeenCalled()
    if (bodyFailure === 'providerPolicy' && providerId) {
      await userEvent.click(screen.getByRole('button', { name: 'Ver ajuda oficial' }))
      expect(client.openProviderHelp).toHaveBeenCalledWith(providerId)
    } else {
      expect(screen.queryByRole('button', { name: 'Ver ajuda oficial' })).not.toBeInTheDocument()
      expect(client.openProviderHelp).not.toHaveBeenCalled()
    }
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(onDownload).toHaveBeenCalledOnce()
  })

  it('hides retry for permanent corrupt / bodyUnavailable messages', () => {
    const account = exampleAccount()
    const email: EmailDetail = {
      summary: {
        senderGroup: null,
        id: 'corrupt-mail', accountId: account.id, folderId: 'inbox', subject: 'Corrupt local copy',
        from: { name: null, address: 'synthetic@example.com' }, receivedAt: '2026-10-28T00:00:00Z',
        isRead: true, isStarred: false, pendingChanges: false, matchSnippet: null, to: { addresses: [], total: 0 }, localOnly: false, archived: false, hasAttachment: false, bodyState: 'failed', previewState: 'failed', offlineState: 'bodyUnavailable', preview: '',
      },
      to: [], cc: [], replyTo: [], attachments: [], receivedAs: null, body: null, bodyFailure: 'corrupt',
    }
    render(<TooltipProvider><EmailView client={testClient([account])} email={email} providerId={null} loading={false} error={null} downloading={false}
      onDownload={vi.fn()} onFlag={vi.fn()} onClose={vi.fn()} onRespond={vi.fn()} /></TooltipProvider>)
    expect(screen.getByRole('alert')).toHaveTextContent(/ausente ou corrompido/)
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument()
  })
})

describe('local-only sent copy', () => {
  function localEmail(localOnly: boolean): EmailDetail {
    return {
      summary: {
        senderGroup: null,
        id: localOnly ? 'local-sent:1' : 'sent-1', accountId: 'a', folderId: 'sent', subject: 'Sent copy',
        from: { name: null, address: 'me@example.com' }, receivedAt: '2026-10-28T00:00:00Z',
        isRead: true, isStarred: false, pendingChanges: false, matchSnippet: null, to: { addresses: [{ name: null, address: 'you@example.com' }], total: 1 }, localOnly, archived: false,
        hasAttachment: false, bodyState: 'ready', previewState: 'ready', offlineState: 'offlineReady', preview: '',
      },
      to: [{ name: null, address: 'you@example.com' }], cc: [], replyTo: [], attachments: [], body: { kind: 'text', text: 'hi' } as never, receivedAs: null, bodyFailure: null,
    }
  }
  function mount(email: EmailDetail, extra: { onRemoveLocal?: (e: EmailDetail['summary']) => void, onRespond?: () => void } = {}) {
    render(<TooltipProvider><EmailView client={testClient([exampleAccount()])} email={email} providerId={null} loading={false} error={null} downloading={false}
      onDownload={vi.fn()} onFlag={vi.fn()} onClose={vi.fn()} onRespond={extra.onRespond ?? vi.fn()} onRemoveLocal={extra.onRemoveLocal} /></TooltipProvider>)
  }

  it('hides read and star actions, shows the marker, keeps reply actions', () => {
    mount(localEmail(true), { onRemoveLocal: vi.fn() })
    expect(screen.queryByRole('button', { name: /Marcar como (lida|não lida)/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Com estrela/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Excluir' })).not.toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Apenas neste dispositivo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Responder' })).toBeInTheDocument()
  })

  it('keeps flag actions and no marker for a server message', () => {
    mount(localEmail(false), { onRemoveLocal: vi.fn() })
    expect(screen.getByRole('button', { name: /Marcar como não lida/ })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Apenas neste dispositivo' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remover deste dispositivo' })).not.toBeInTheDocument()
  })

  it('removes only after the confirm dialog is accepted', async () => {
    const onRemoveLocal = vi.fn()
    mount(localEmail(true), { onRemoveLocal })
    await userEvent.click(screen.getByRole('button', { name: 'Remover deste dispositivo' }))
    expect(await screen.findByText(/Não afeta o servidor e não pode ser desfeito/)).toBeInTheDocument()
    expect(onRemoveLocal).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onRemoveLocal).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Remover deste dispositivo' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Remover' }))
    expect(onRemoveLocal).toHaveBeenCalledWith(expect.objectContaining({ id: 'local-sent:1' }))
  })
})

describe('bottom quick reply bar', () => {
  function detail(): EmailDetail {
    return {
      summary: {
        senderGroup: null,
        id: 'quick-mail', accountId: 'a', folderId: 'inbox', subject: 'Quick reply',
        from: { name: null, address: 'lin@example.com' }, receivedAt: '2026-10-28T00:00:00Z',
        isRead: true, isStarred: false, pendingChanges: false, matchSnippet: null,
        to: { addresses: [{ name: null, address: 'you@example.com' }], total: 2 }, localOnly: false, archived: false,
        hasAttachment: false, bodyState: 'ready', previewState: 'ready', offlineState: 'offlineReady', preview: '',
      },
      to: [{ name: null, address: 'you@example.com' }, { name: null, address: 'boss@example.com' }], cc: [], replyTo: [], attachments: [],
      body: { kind: 'text', text: 'hi' } as never, receivedAs: null, bodyFailure: null,
    }
  }

  it('shows by default and disappears once the setting is turned off', async () => {
    const client = testClient([exampleAccount()])
    const view = () => (
      <TooltipProvider>
        <EmailView client={client} email={detail()} providerId={null} loading={false} error={null} downloading={false}
          onDownload={vi.fn()} onFlag={vi.fn()} onClose={vi.fn()} onRespond={vi.fn()} />
      </TooltipProvider>
    )

    const first = render(view())
    await waitFor(() => expect(client.getSettings).toHaveBeenCalled())
    expect(await screen.findByRole('button', { name: 'Responder a esta mensagem' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Responder a todos nesta mensagem' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Encaminhar esta mensagem' })).toBeInTheDocument()
    first.unmount()

    await client.updateSettings({ mail: { ...DEFAULT_MAIL_SETTINGS, quickReplyBar: false } })
    render(view())
    await waitFor(() => expect(client.getSettings).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('button', { name: 'Responder a esta mensagem' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Responder a todos nesta mensagem' })).not.toBeInTheDocument()
  })
})

describe('local archive button', () => {
  function detail(archived: boolean, folderId = 'inbox'): EmailDetail {
    return {
      summary: {
        senderGroup: null,
        id: 'mail-1', accountId: 'a', folderId, subject: 'Hi',
        from: { name: null, address: 'lin@example.com' }, receivedAt: '2026-10-28T00:00:00Z',
        isRead: true, isStarred: false, pendingChanges: false, matchSnippet: null, to: { addresses: [], total: 0 }, localOnly: false, archived,
        hasAttachment: false, bodyState: 'ready', previewState: 'ready', offlineState: 'offlineReady', preview: '',
      },
      to: [], cc: [], replyTo: [], attachments: [], body: { kind: 'text', text: 'hi' } as never, receivedAs: null, bodyFailure: null,
    }
  }
  function mount(email: EmailDetail, onArchive?: () => void) {
    render(<TooltipProvider><EmailView client={testClient([exampleAccount()])} email={email} providerId={null} loading={false} error={null} downloading={false}
      onDownload={vi.fn()} onFlag={vi.fn()} onClose={vi.fn()} onRespond={vi.fn()} onArchive={onArchive} /></TooltipProvider>)
  }

  it('archives an inbox message', async () => {
    const onArchive = vi.fn()
    mount(detail(false), onArchive)
    await userEvent.click(screen.getByRole('button', { name: /^Arquivar$/ }))
    expect(onArchive).toHaveBeenCalledWith(expect.objectContaining({ id: 'mail-1' }), true)
  })

  it('moves an archived message back to the inbox', async () => {
    const onArchive = vi.fn()
    mount(detail(true), onArchive)
    expect(screen.queryByRole('button', { name: /^Arquivar$/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^Mover de volta para a Caixa de entrada$/ }))
    expect(onArchive).toHaveBeenCalledWith(expect.objectContaining({ id: 'mail-1' }), false)
  })

  it('is disabled with an explanation outside the inbox', async () => {
    mount(detail(false, 'trash'))
    expect(screen.getByRole('button', { name: /^Arquivar$/ })).toBeDisabled()
    await focus('Arquivar')
    expect(await screen.findByText('Apenas mensagens da Caixa de entrada podem ser arquivadas')).toBeInTheDocument()
  })
})

describe('Edit as New entry points', () => {
  const folder = (id: string, role: Folder['role']): Folder => ({
    id, accountId: 'a', parentId: null, name: id, role, selectable: true, countsKnown: true,
    unreadCount: 0, totalCount: 0, archivedCount: 0, origin: 'remote', archivedUnreadCount: 0,
  })
  const folders = [folder('inbox', 'inbox'), folder('sent', 'sent')]
  function email(folderId: string, from = 'other@example.com', localOnly = false): EmailDetail {
    return {
      summary: {
        senderGroup: null,
        id: localOnly ? 'local-sent:1' : 'mail-1', accountId: 'a', folderId, subject: 'Weekly report',
        from: { name: null, address: from }, receivedAt: '2026-10-28T00:00:00Z',
        isRead: true, isStarred: false, pendingChanges: false, matchSnippet: null,
        to: { addresses: [{ name: null, address: 'you@example.com' }], total: 1 }, localOnly, archived: false,
        hasAttachment: false, bodyState: 'ready', previewState: 'ready', offlineState: 'offlineReady', preview: '',
      },
      to: [{ name: null, address: 'you@example.com' }], cc: [], replyTo: [], attachments: [],
      body: { kind: 'text', text: 'hi' } as never, receivedAs: null, bodyFailure: null,
    }
  }
  function mount(detail: EmailDetail, options: { onRespond?: (kind: string, intent?: unknown) => void; isOwnSender?: (email: EmailDetail['summary']) => boolean } = {}) {
    render(<TooltipProvider><EmailView client={testClient([exampleAccount()])} email={detail} folders={folders} isOwnSender={options.isOwnSender} providerId={null} loading={false} error={null} downloading={false}
      onDownload={vi.fn()} onFlag={vi.fn()} onClose={vi.fn()} onRespond={options.onRespond ?? vi.fn()} /></TooltipProvider>)
  }

  it('offers Edit as New in the card bar and toolbar for sent-folder mail', async () => {
    const onRespond = vi.fn()
    mount(email('sent'), { onRespond })
    const pills = screen.getAllByRole('button', { name: 'Editar como novo' })
    expect(pills.length).toBeGreaterThanOrEqual(2)
    await userEvent.click(pills[0])
    expect(onRespond).toHaveBeenCalledWith('editAsNew', undefined)
  })

  it('keeps Edit as New out of the card bar for received mail and inside the toolbar more menu', async () => {
    const onRespond = vi.fn()
    mount(email('inbox'), { onRespond })
    expect(screen.queryByRole('button', { name: 'Editar como novo' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Mais ações' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Editar como novo' }))
    expect(onRespond).toHaveBeenCalledWith('editAsNew', undefined)
  })

  it('treats mail from one of the account own addresses as sent-like', () => {
    mount(email('inbox', 'me@example.com'), { isOwnSender: () => true })
    expect(screen.getAllByRole('button', { name: 'Editar como novo' }).length).toBeGreaterThanOrEqual(2)
  })
})
