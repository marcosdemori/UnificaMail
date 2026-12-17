import { afterEach, describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { act, render, screen, waitFor, within } from '@/test/render'
import { TooltipProvider } from '@/components/ui/tooltip'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import type { Draft, EmailDetail, EmailSummary, ToolActivity } from '@/generated/accounts'
import { UnificaMailClientError } from '@/lib/unificamail-client'
import { i18n } from '@/i18n'
import { ChatEnvContext, type ChatEnv } from './chat-env'
import { ChatMessages } from './chat-messages'
import type { ChatMessage, ChatTurn } from './chat-model'
import type { RunTool } from './use-assistant-run'
import { toolLabel, UNDO_WINDOW_MS } from './tool-labels'
import { ToolRow } from './tool-parts'

const account = exampleAccount({ displayName: 'Trabalho' })
const summary = (id: string, over: Partial<EmailSummary> = {}): EmailSummary => ({
  senderGroup: null, id, accountId: account.id, folderId: 'inbox', subject: `E-mail ${id}`, from: { name: 'Jordan', address: 'wang@example.com' }, preview: '',
  receivedAt: '2026-11-16T08:00:00Z', isRead: false, isStarred: false, hasAttachment: false, bodyState: 'ready', previewState: 'ready', offlineState: 'offlineReady', pendingChanges: false, matchSnippet: null,
  to: { addresses: [], total: 0 }, localOnly: false, archived: false, ...over,
})
const detail = (id: string): EmailDetail => ({ summary: summary(id), to: [], cc: [], replyTo: [], body: null, receivedAs: null, bodyFailure: null, attachments: [] })

const tool = (over: Partial<ToolActivity> & { settledAt?: number | null; at?: number }): RunTool => ({
  callId: 'k1', name: 'mail_archive', status: 'done', summary: { type: 'done' }, at: 0, settledAt: Date.now(), ...over,
})

function setup(env: Partial<ChatEnv> = {}) {
  const client = testClient([account])
  const handlers = { onOpenEmail: vi.fn(), onOpenDraft: vi.fn(), respond: vi.fn(), retry: vi.fn(), focusInput: vi.fn(), markUndone: vi.fn(), regenerate: vi.fn(), continueReply: vi.fn(), onEdit: vi.fn() }
  const value: ChatEnv = { client, accounts: [], folders: [], onOpenFolder: vi.fn(), undone: new Set(), ...handlers, ...env }
  const view = (children: React.ReactNode) => <TooltipProvider><ChatEnvContext value={value}>{children}</ChatEnvContext></TooltipProvider>
  return { client, ...handlers, view }
}

afterEach(() => { vi.useRealTimers() })

describe('ToolRow', () => {
  it.each([
    ['mail_conversation', 'Analisando a conversa…', 'Encontrou 3 e-mails na conversa'],
    ['mail_contacts', 'Procurando contatos…', 'Encontrou 3 contatos'],
  ])('describes %s with its found count', (name, running, done) => {
    const { view } = setup()
    const { rerender } = render(view(<ToolRow tool={tool({ name, status: 'running', summary: { type: 'pending' } })} />))
    expect(screen.getByText(running)).toBeInTheDocument()
    rerender(view(<ToolRow tool={tool({ name, summary: { type: 'found', count: 3 } })} />))
    expect(screen.getByText(done)).toBeInTheDocument()
    expect(screen.queryByText('Concluiu uma etapa')).not.toBeInTheDocument()
  })

  it.each([
    ['mail_conversation', 'Found 1 email in the conversation', 'Found 2 emails in the conversation'],
    ['mail_contacts', 'Found 1 contact', 'Found 2 contacts'],
  ])('uses English singular and plural counts for %s', async (name, singular, plural) => {
    await i18n.changeLanguage('en')
    try {
      expect(toolLabel(tool({ name, summary: { type: 'found', count: 1 } }))).toBe(singular)
      expect(toolLabel(tool({ name, summary: { type: 'found', count: 2 } }))).toBe(plural)
    } finally {
      await i18n.changeLanguage('pt-BR')
    }
  })

  it('says what it is doing, then what it did, without raw tool names', () => {
    const { view } = setup()
    const { rerender } = render(view(<ToolRow tool={tool({ name: 'mail_search', status: 'running', summary: { type: 'pending' } })} />))
    expect(screen.getByText('Pesquisando e-mails…')).toBeInTheDocument()
    rerender(view(<ToolRow tool={tool({ name: 'mail_search', summary: { type: 'found', count: 12 } })} />))
    expect(screen.getByText('Pesquisou 12 e-mails')).toBeInTheDocument()
    expect(screen.queryByText(/mail_search/)).not.toBeInTheDocument()
    rerender(view(<ToolRow tool={tool({ name: 'mystery_tool', summary: { type: 'done' } })} />))
    expect(screen.getByText('Concluiu uma etapa')).toBeInTheDocument()
    rerender(view(<ToolRow tool={tool({ name: 'mail_search', status: 'failed', summary: { type: 'error', code: 'x' } })} />))
    expect(screen.getByText('Esta etapa não funcionou')).toBeInTheDocument()
  })

  it('expands a read step to the emails it touched and opens one', async () => {
    const { client, view, onOpenEmail } = setup()
    client.getEmail.mockImplementation(async (id) => detail(id))
    render(view(<ToolRow tool={tool({ name: 'mail_read', summary: { type: 'read', emailIds: ['m1'] } })} />))
    expect(screen.getByText('Leu 1 e-mail')).toBeInTheDocument()
    expect(client.getEmail).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar detalhes' }))
    const chip = await screen.findByRole('button', { name: /Jordan · E-mail m1/ })
    await userEvent.click(chip)
    expect(onOpenEmail).toHaveBeenCalledWith({ id: 'm1', accountId: account.id })
  })

  it('undoes an archive with the token from the step, once', async () => {
    const { client, view, markUndone } = setup()
    render(view(<ToolRow tool={tool({ summary: { type: 'changed', count: 3, emailIds: [], undo: { type: 'archive', token: 'tok-1' } } })} />))
    expect(screen.getByText('Arquivou 3 e-mails')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^(?:Desfazer|Revogar)$/ }))
    expect(client.undoArchive).toHaveBeenCalledWith('tok-1')
    await waitFor(() => expect(markUndone).toHaveBeenCalledWith('k1'))
  })

  it('writes flags back to their old values, grouped', async () => {
    const { client, view } = setup()
    render(view(<ToolRow tool={tool({
      name: 'mail_flags',
      summary: {
        type: 'changed', count: 3, emailIds: [],
        undo: { type: 'flags', restore: [
          { emailId: 'a', isRead: false, isStarred: null }, { emailId: 'b', isRead: false, isStarred: true }, { emailId: 'c', isRead: true, isStarred: null },
        ] },
      },
    })} />))
    await userEvent.click(screen.getByRole('button', { name: /^(?:Desfazer|Revogar)$/ }))
    await waitFor(() => expect(client.setFlags).toHaveBeenCalledTimes(3))
    expect(client.setFlags).toHaveBeenCalledWith(['a', 'b'], 'read', false)
    expect(client.setFlags).toHaveBeenCalledWith(['c'], 'read', true)
    expect(client.setFlags).toHaveBeenCalledWith(['b'], 'starred', true)
  })

  it('shows "Desfeito" after the undo, and drops the button when the host no longer has it', async () => {
    const { client, view } = setup({ undone: new Set(['k1']) })
    const { rerender } = render(view(<ToolRow tool={tool({ summary: { type: 'changed', count: 1, emailIds: [], undo: { type: 'archive', token: 't' } } })} />))
    expect(screen.getByText(/^(?:Desfeito|Cancelada)$/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^(?:Desfazer|Revogar)$/ })).not.toBeInTheDocument()
    const fresh = setup()
    fresh.client.undoArchive.mockRejectedValue(new UnificaMailClientError({ code: 'notFound', message: '', field: null }))
    rerender(fresh.view(<ToolRow tool={tool({ callId: 'k2', summary: { type: 'changed', count: 1, emailIds: [], undo: { type: 'archive', token: 't' } } })} />))
    await userEvent.click(screen.getByRole('button', { name: /^(?:Desfazer|Revogar)$/ }))
    await waitFor(() => expect(screen.queryByRole('button', { name: /^(?:Desfazer|Revogar)$/ })).not.toBeInTheDocument())
    expect(client.undoArchive).not.toHaveBeenCalled()
  })

  it('takes the undo button away after a minute', () => {
    vi.useFakeTimers()
    const { view } = setup()
    render(view(<ToolRow tool={tool({ settledAt: Date.now(), summary: { type: 'changed', count: 1, emailIds: [], undo: { type: 'archive', token: 't' } } })} />))
    expect(screen.getByRole('button', { name: /^(?:Desfazer|Revogar)$/ })).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(UNDO_WINDOW_MS + 10) })
    expect(screen.queryByRole('button', { name: /^(?:Desfazer|Revogar)$/ })).not.toBeInTheDocument()
  })

  it('shows a written draft as a card that opens it', async () => {
    const { client, view, onOpenDraft } = setup()
    client.getDraft.mockResolvedValue({ to: [{ name: 'Gustavo Mendes', address: 'zhao@example.com' }] } as Draft)
    render(view(<ToolRow tool={tool({ name: 'draft_create', summary: { type: 'draft', draftId: 'd1', subject: 'Ata da reunião' } })} />))
    expect(screen.getByText('Ata da reunião')).toBeInTheDocument()
    expect(await screen.findByText('Gustavo Mendes')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Abrir rascunho' }))
    expect(onOpenDraft).toHaveBeenCalledWith('d1')
  })
})

const turn = (over: Partial<ChatTurn>): ChatTurn => ({
  state: 'completed', text: '', tools: [], confirms: [], answers: {}, pendingId: null, error: null, finishedReason: 'stop', finishedAt: new Date(), ...over,
})
const reply = (over: Partial<ChatTurn>): ChatMessage => ({ id: 'r', role: 'assistant', turn: turn(over) })

describe('ChatMessages', () => {
  it('renders markdown as elements, shows HTML as text, and opens links outside the app', async () => {
    const { client, view } = setup()
    render(view(<ChatMessages messages={[
      { id: 'u', role: 'user', text: 'Olá' },
      reply({ text: 'Veja **o essencial**:\n\n- Primeiro item\n- Segundo item\n\n<img src=x onerror=alert(1)> [documento](https://example.com/a) [ruim](javascript:alert(1))' }),
    ]} />))
    expect(screen.getByRole('log')).toBeInTheDocument()
    expect(screen.getByText('o essencial').tagName).toBe('STRONG')
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(document.querySelector('img')).toBeNull()
    expect(screen.getByText(/<img src=x onerror=alert\(1\)>/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'ruim' })).not.toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'documento' })
    expect(link).toHaveAttribute('title', 'https://example.com/a')
    await userEvent.click(link)
    expect(client.openExternalLink).toHaveBeenCalledWith('https://example.com/a')
  })

  it('says "Interrompido" for a stopped reply and offers "Tentar novamente" only on the last failed one', async () => {
    const { view, retry } = setup()
    const { rerender } = render(view(<ChatMessages messages={[reply({ state: 'canceled', text: 'Escrito pela metade' })]} />))
    expect(screen.getByText('Interrompido')).toBeInTheDocument()
    rerender(view(<ChatMessages messages={[reply({ state: 'failed', error: 'aiNetwork', finishedReason: null })]} />))
    expect(screen.getByText('Não foi possível alcançar o provedor')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(retry).toHaveBeenCalledTimes(1)
  })

  it('shows the thinking line before anything arrives', () => {
    const { view } = setup()
    render(view(<ChatMessages messages={[reply({ state: 'starting', finishedReason: null, finishedAt: null })]} />))
    expect(screen.getByText('Pensando…')).toBeInTheDocument()
  })

  it('answers a confirmation through the host and folds the card', async () => {
    const { view, respond } = setup()
    const request = { action: 'send' as const, tool: 'outbox_send', details: { type: 'outbox' as const, retry: false, senderAddress: 'me@example.com', subject: 'Relatório semanal', recipients: ['a@example.com'], recipientCount: 1 } }
    const waiting = reply({ state: 'awaitingConfirmation', confirms: [{ requestId: 'q', callId: 'k', request, at: 0 }], pendingId: 'q', finishedReason: null })
    const { rerender } = render(view(<ChatMessages messages={[waiting]} />))
    expect(screen.getByRole('group', { name: 'Cancelar o envio?' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar envio' }))
    expect(respond).toHaveBeenCalledWith(true)
    rerender(view(<ChatMessages messages={[reply({ confirms: [{ requestId: 'q', callId: 'k', request, at: 0 }], answers: { q: true } })]} />))
    expect(screen.getByText('Aprovado · envio cancelado')).toBeInTheDocument()
  })
})

describe('message actions', () => {
  const at = new Date(2026, 10, 26, 9, 5).getTime()
  const actions = (row: HTMLElement) => within(within(row).getByRole('group', { name: 'Ações da mensagem' }))

  it('copies a message and shows when it was said', async () => {
    const user = userEvent.setup()
    const { view } = setup()
    render(view(<ChatMessages messages={[{ id: 'u', role: 'user', text: 'O que está pendente esta semana?', at }, reply({ text: 'Duas coisas.' })]} />))
    const question = actions(screen.getByText('O que está pendente esta semana?').parentElement!)
    expect(question.getByText('09:05')).toHaveAttribute('dateTime', new Date(at).toISOString())
    await user.click(question.getByRole('button', { name: 'Copiar' }))
    expect(await navigator.clipboard.readText()).toBe('O que está pendente esta semana?')
    await user.click(actions(screen.getByText('Duas coisas.').closest('.group') as HTMLElement).getByRole('button', { name: 'Copiar' }))
    expect(await navigator.clipboard.readText()).toBe('Duas coisas.')
  })

  it('rewords a message of yours in place, and only where nothing after it changed mail', async () => {
    const user = userEvent.setup()
    const { view, onEdit } = setup()
    const archived = reply({ text: 'Arquivada', tools: [tool({ summary: { type: 'changed', count: 1, emailIds: ['e'], undo: null } as never })] })
    render(view(<ChatMessages messages={[
      { id: 'u0', role: 'user', text: 'Arquive os e-mails antigos', at }, { ...archived, id: 'r0' },
      { id: 'u1', role: 'user', text: 'Resuma isso', at }, reply({ text: 'Certo' }),
    ]} />))
    // Before the archive: no edit, since what it did would stay done.
    expect(actions(screen.getByText('Arquive os e-mails antigos').parentElement!).queryByRole('button', { name: 'Editar' })).toBeNull()
    await user.click(actions(screen.getByText('Resuma isso').parentElement!).getByRole('button', { name: 'Editar' }))
    const field = screen.getByRole('textbox', { name: 'Editar mensagem' })
    expect(field).toHaveValue('Resuma isso')
    expect(screen.getByRole('button', { name: /^(?:Enviar|Envio)$/ })).toBeDisabled()
    await user.type(field, '; seja mais breve{Enter}')
    expect(onEdit).toHaveBeenCalledWith('u1', 'Resuma isso; seja mais breve')
    expect(screen.queryByRole('textbox', { name: 'Editar mensagem' })).not.toBeInTheDocument()
    await user.click(actions(screen.getByText('Resuma isso').parentElement!).getByRole('button', { name: 'Editar' }))
    await user.keyboard('{Escape}')
    expect(screen.getByText('Resuma isso')).toBeInTheDocument()
    expect(onEdit).toHaveBeenCalledTimes(1)
  })

  it('regenerates only the last reply, and never one that changed mail', async () => {
    const { view, regenerate } = setup()
    const { rerender } = render(view(<ChatMessages messages={[
      { ...reply({ text: 'Primeira vez' }), id: 'r0' }, { id: 'u', role: 'user', text: 'Diga mais' }, reply({ text: 'Segunda vez' }),
    ]} />))
    expect(screen.getAllByRole('button', { name: /^(?:Gerar novamente|Pedir outra versão)$/ })).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: /^(?:Gerar novamente|Pedir outra versão)$/ }))
    expect(regenerate).toHaveBeenCalledTimes(1)
    rerender(view(<ChatMessages messages={[reply({ text: 'Arquivada', tools: [tool({ summary: { type: 'changed', count: 2 } as never })] })]} />))
    expect(screen.queryByRole('button', { name: /^(?:Gerar novamente|Pedir outra versão)$/ })).not.toBeInTheDocument()
  })

  it('goes on with a reply that stopped short, and offers nothing while one is written', async () => {
    const { view, continueReply } = setup()
    const { rerender } = render(view(<ChatMessages messages={[reply({ text: 'Resposta completa' })]} />))
    expect(screen.queryByRole('button', { name: 'Continuar escrevendo' })).not.toBeInTheDocument()
    rerender(view(<ChatMessages messages={[reply({ state: 'canceled', text: 'Escrito pela metade' })]} />))
    await userEvent.click(screen.getByRole('button', { name: 'Continuar escrevendo' }))
    expect(continueReply).toHaveBeenCalledTimes(1)
    rerender(view(<ChatMessages messages={[reply({ state: 'running', text: 'Escrevendo', finishedReason: null, finishedAt: null })]} />))
    expect(screen.queryByRole('group', { name: 'Ações da mensagem' })).not.toBeInTheDocument()
  })
})
