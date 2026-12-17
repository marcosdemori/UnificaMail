import { describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { render, screen, waitFor } from '@/test/render'
import { TooltipProvider } from '@/components/ui/tooltip'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import type { EmailDetail, EmailSummary, Folder } from '@/generated/accounts'
import { ChatEnvContext, type ChatEnv } from './chat-env'
import { Markdown } from './markdown-view'

const account = exampleAccount({ displayName: 'Trabalho' })
const MAIL = '3f2b8c1e-5d4a-4c7b-9e10-aa11bb22cc33'
const FOLDER = '9a8b7c6d-1111-4222-8333-444455556666'

const summary = (over: Partial<EmailSummary> = {}): EmailSummary => ({
  senderGroup: null, id: MAIL, accountId: account.id, folderId: FOLDER, subject: 'Fatura do 3º trimestre', from: { name: 'Jordan', address: 'wang@example.com' }, preview: '',
  receivedAt: new Date(Date.now() - 3 * 3600_000).toISOString(), isRead: false, isStarred: false, hasAttachment: false, bodyState: 'ready', previewState: 'ready', offlineState: 'offlineReady',
  pendingChanges: false, matchSnippet: null, to: { addresses: [], total: 0 }, localOnly: false, archived: false, ...over,
})
const detail = (over: Partial<EmailSummary> = {}): EmailDetail => ({ summary: summary(over), to: [], cc: [], replyTo: [], body: null, receivedAs: null, bodyFailure: null, attachments: [] })
const folder = (over: Partial<Folder> = {}): Folder => ({
  id: FOLDER, accountId: account.id, parentId: null, name: 'INBOX', role: 'inbox', selectable: true, countsKnown: true, unreadCount: 4, totalCount: 10, archivedCount: 0, origin: 'remote', archivedUnreadCount: 0, ...over,
})

function setup(text: string, { email = detail(), folders = [folder()] }: { email?: EmailDetail | Error; folders?: Folder[] } = {}) {
  const client = testClient([account])
  client.getEmail.mockImplementation(async () => { if (email instanceof Error) throw email; return email })
  const env: ChatEnv = {
    client, accounts: [account], folders, onOpenEmail: vi.fn(), onOpenDraft: vi.fn(), onOpenFolder: vi.fn(), respond: vi.fn(), retry: vi.fn(), focusInput: vi.fn(),
    undone: new Set(), markUndone: vi.fn(), regenerate: vi.fn(), continueReply: vi.fn(), onEdit: vi.fn(),
  }
  render(<TooltipProvider><ChatEnvContext value={env}><Markdown text={text} onOpenLink={vi.fn()} /></ChatEnvContext></TooltipProvider>)
  return { client, env }
}

describe('mail and folder references in a reply', () => {
  it('draws a mail card from local data, not from the model\'s label, and opens the mail', async () => {
    const { env } = setup(`[um outro e-mail](unificamail://email/${MAIL})`)
    const card = await screen.findByRole('button', { name: 'Abrir e-mail: Fatura do 3º trimestre' })
    expect(card).toHaveTextContent('Jordan')
    expect(card).toHaveTextContent('Fatura do 3º trimestre')
    expect(card).toHaveTextContent('há 3 horas')
    expect(card.querySelector('[data-slot="unread-dot"]')).toBeInTheDocument()
    expect(screen.queryByText('um outro e-mail')).not.toBeInTheDocument()
    await userEvent.click(card)
    expect(env.onOpenEmail).toHaveBeenCalledWith({ id: MAIL, accountId: account.id })
  })

  it('shows no unread dot for a mail that was read', async () => {
    setup(`[x](unificamail://email/${MAIL})`, { email: detail({ isRead: true }) })
    const card = await screen.findByRole('button', { name: 'Abrir e-mail: Fatura do 3º trimestre' })
    expect(card.querySelector('[data-slot="unread-dot"]')).not.toBeInTheDocument()
  })

  it('draws a chip inside a sentence', async () => {
    const { env } = setup(`Veja primeiro [este e-mail](unificamail://email/${MAIL}).`)
    const chip = await screen.findByRole('button', { name: 'Abrir e-mail: Fatura do 3º trimestre' })
    expect(chip.closest('p')).toHaveTextContent(/Veja primeiro.*Fatura do 3º trimestre\./)
    expect(chip).not.toHaveTextContent('Jordan')
    await userEvent.click(chip)
    expect(env.onOpenEmail).toHaveBeenCalledTimes(1)
  })

  it('falls back to the label as plain text when the mail cannot be found', async () => {
    const { client } = setup(`Veja primeiro [e-mail antigo](unificamail://email/${MAIL}).\n\n[outro e-mail](unificamail://email/${MAIL})`, { email: new Error('not found') })
    await waitFor(() => expect(client.getEmail).toHaveBeenCalled())
    expect(await screen.findByText('Veja primeiro e-mail antigo.')).toBeInTheDocument()
    expect(await screen.findByText('outro e-mail')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('draws a folder card with the sidebar\'s name, the account and the unread count, and opens the folder', async () => {
    const { env } = setup(`[qualquer nome](unificamail://folder/${FOLDER})`)
    const card = await screen.findByRole('button', { name: 'Abrir pasta: Caixa de entrada' })
    expect(card).toHaveTextContent('Caixa de entrada')
    expect(card).toHaveTextContent('Trabalho')
    expect(card).toHaveTextContent('4')
    await userEvent.click(card)
    expect(env.onOpenFolder).toHaveBeenCalledWith(folder())
  })

  it('omits unread counts on trash, drafts, sent and junk folder cards while showing archive and custom folder counts', async () => {
    const roles = [
      folder({ id: '11111111-1111-4111-8111-111111111111', name: 'Trash', role: 'trash', unreadCount: 9 }),
      folder({ id: '22222222-2222-4222-8222-222222222222', name: 'Rascunhos', role: 'drafts', unreadCount: 5 }),
      folder({ id: '33333333-3333-4333-8333-333333333333', name: 'Sent', role: 'sent', unreadCount: 4 }),
      folder({ id: '44444444-4444-4444-8444-444444444444', name: 'Junk', role: 'junk', unreadCount: 7 }),
      folder({ id: '55555555-5555-4555-8555-555555555555', name: 'Arquivados', role: 'archive', unreadCount: 3 }),
      folder({ id: '66666666-6666-4666-8666-666666666666', name: 'Projetos', role: 'other', unreadCount: 6 }),
      folder({ id: '77777777-7777-4777-8777-777777777777', name: 'Aguardando sincronização', role: 'other', unreadCount: 8, countsKnown: false }),
    ]
    const markdown = roles.map((item) => `[x](unificamail://folder/${item.id})`).join('\n\n')
    setup(markdown, { folders: roles })

    for (const [label, unwanted] of [['Lixeira', '9'], ['Rascunhos', '5'], ['Enviados', '4'], ['Spam', '7'], ['Aguardando sincronização', '8']] as const) {
      const card = await screen.findByRole('button', { name: `Abrir pasta: ${label}` })
      expect(card).not.toHaveTextContent(unwanted)
      expect(card).not.toHaveTextContent('—')
    }
    expect(await screen.findByRole('button', { name: 'Abrir pasta: Arquivados' })).toHaveTextContent('3')
    expect(await screen.findByRole('button', { name: 'Abrir pasta: Projetos' })).toHaveTextContent('6')
  })

  it('draws a folder chip inside a sentence', async () => {
    setup(`Vá para [lá](unificamail://folder/${FOLDER}).`)
    const chip = await screen.findByRole('button', { name: 'Abrir pasta: Caixa de entrada' })
    expect(chip.closest('p')).toHaveTextContent('Vá para Caixa de entrada.')
  })

  it('keeps an unknown folder as plain text', () => {
    setup(`[inexistente](unificamail://folder/${FOLDER})`, { folders: [] })
    expect(screen.getByText('inexistente')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('keeps an unselectable folder as plain text', () => {
    setup(`[contêiner](unificamail://folder/${FOLDER})`, { folders: [folder({ selectable: false })] })
    expect(screen.getByText('contêiner')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('does not look up an id that is not well formed', () => {
    const { client } = setup('[quebrado](unificamail://email/a/b) e [outro](unificamail://email/../x)')
    expect(client.getEmail).not.toHaveBeenCalled()
    expect(screen.getByText('quebrado e outro')).toBeInTheDocument()
  })
})
