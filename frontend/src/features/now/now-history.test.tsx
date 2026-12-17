import { act, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AiState, AssistantEvent, AssistantEventKind, ConversationDetail, ConversationSummary, ConversationsChanged, EmailPage, MailOverview, RunSnapshot, StartRun } from '@/generated/accounts'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AssistantChatProvider } from '@/features/ai/assistant-chat-provider'
import { NowPage, type NowPageProps } from './now-page'

const account = exampleAccount({ displayName: 'Trabalho', senderName: 'Rafael Lima' })
const empty: MailOverview = { newMail: { total: 0, accounts: [], latest: [], senders: [] }, starredUnread: 0, unreadSenders: [], verificationCodes: [], codeCandidates: [], recentAttachments: [], generatedAt: new Date().toISOString() }
const noMail: EmailPage = { items: [], nextCursor: null, coverage: { headersComplete: true, bodiesComplete: true, indexedBodies: 0, syncedAfter: null, syncedBefore: null, windowCapped: false, historyReachedEnd: false } }
const CONNECTION = { id: 'c1', providerId: 'openai', name: 'OpenAI', protocol: 'openaiCompatible' as const, baseUrl: 'https://api.openai.com/v1', useProxy: false, hasKey: true }
const ready: AiState = {
  connections: [CONNECTION], defaultModel: { connectionId: 'c1', modelId: 'big', name: 'Big', contextLength: null, outputLength: null },
  translationModel: null, route: { kind: 'direct' }, proxyPasswordSet: false,
}

const snapshot = (over: Partial<RunSnapshot> = {}): RunSnapshot => ({
  runId: 'chat1', kind: 'chat', state: 'running', text: '', tools: [], reasoning: [], toolsAvailable: true, error: null, finishedReason: null, completedAt: null, seq: 1, conversationId: 'conv-live', pending: null, ...over,
})
const event = (seq: number, kind: AssistantEventKind, runId = 'chat1'): AssistantEvent => ({ runId, seq, kind })
const done = (from: number) => [event(from, { type: 'finished', reason: 'stop' }), event(from + 1, { type: 'state', state: 'completed' })]

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString()
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
const item = (id: string, title: string, updatedAt: string): ConversationSummary => ({ id, title, updatedAt, messageCount: 1 })

const PAST: ConversationDetail = {
  id: 'conv-old', title: 'Arquivar e-mails promocionais', createdAt: daysAgo(3), updatedAt: daysAgo(3),
  turns: [
    { role: 'user', text: 'Arquive os e-mails promocionais', at: daysAgo(3) },
    {
      role: 'assistant', text: 'Ok. Arquivei tudo.', state: 'completed', finishedReason: 'stop', error: null, at: daysAgo(3),
      tools: [
        { callId: 'a', name: 'mail_search', status: 'done', summary: { type: 'found', count: 3 }, textOffset: 0 },
        { callId: 'b', name: 'mail_archive', status: 'done', summary: { type: 'changed', count: 2, emailIds: [], undo: null }, textOffset: 4 },
      ],
      reasoning: [],
      confirmations: [{ callId: 'b', tool: 'mail_archive', action: 'organize', outcome: 'approved', textOffset: 4 }],
    },
    { role: 'user', text: 'Envie mais um', at: daysAgo(3) },
    { role: 'assistant', text: '', state: 'failed', finishedReason: null, error: 'aiUnavailable', tools: [], reasoning: [], confirmations: [], at: daysAgo(3) },
  ],
}

type Setup = { items?: ConversationSummary[]; pages?: Array<{ items: ConversationSummary[]; nextCursor: string | null }>; saveHistory?: boolean }

/** The Now page with a conversation already on screen, over a client that serves saved conversations. */
async function setup({ items = [], pages, saveHistory = true }: Setup = {}) {
  const client = testClient([account])
  client.getMailOverview.mockResolvedValue(empty)
  client.listEmails.mockResolvedValue(noMail)
  client.aiState.mockResolvedValue(ready)
  if (!saveHistory) {
    const read = client.getSettings.getMockImplementation()!
    client.getSettings.mockImplementation(async () => {
      const current = await read()
      return { ...current, settings: { ...current.settings, assistant: { ...current.settings.assistant, saveHistory: false } } }
    })
  }
  const listeners = new Set<(event: AssistantEvent) => void>()
  client.onAssistantEvent.mockImplementation((listener) => { listeners.add(listener); return () => { listeners.delete(listener) } })
  const changes = new Set<(changed: ConversationsChanged) => void>()
  client.onAssistantConversationsChanged.mockImplementation((listener) => { changes.add(listener); return () => { changes.delete(listener) } })
  const queue = pages ? [...pages] : [{ items, nextCursor: null }]
  client.assistantListConversations.mockImplementation(async (page) => {
    if (pages) return page?.cursor ? pages[1] : pages[0]
    return queue[0]
  })
  client.assistantGetConversation.mockImplementation(async (id) => id === PAST.id ? PAST : { ...PAST, id, title: id, turns: PAST.turns.slice(0, 2) })
  client.assistantStart.mockImplementation(async ({ kind }: StartRun) => {
    if (kind.type === 'nowSummary') return snapshot({ runId: 'sum', kind: 'nowSummary', state: 'completed' })
    return snapshot({ conversationId: kind.type === 'chat' ? kind.conversationId ?? 'conv-live' : null })
  })
  const props: NowPageProps = {
    client, accounts: [account], folders: [], syncStates: {}, draftCount: 0, outbox: [],
    verification: { status: () => undefined, busy: () => false, copied: () => false, copy: vi.fn(), requestVisible: () => undefined },
    onSelectMailbox: vi.fn(), onOpenUnread: vi.fn(), onOpenAccount: vi.fn(), onOpenContact: vi.fn(), onOpenEmail: vi.fn(), onOpenDraft: vi.fn(),
  }
  render(<TooltipProvider><AssistantChatProvider client={client}><NowPage {...props} /></AssistantChatProvider></TooltipProvider>)
  const emit = (...events: AssistantEvent[]) => act(() => { for (const next of events) for (const listener of [...listeners]) listener(next) })
  const changed = (value: ConversationsChanged) => act(() => { for (const listener of [...changes]) listener(value) })
  await userEvent.type(await screen.findByRole('textbox', { name: 'Pergunte sobre seus e-mails' }), 'Olá{Enter}')
  await emit(event(2, { type: 'text', delta: 'Olá.' }), ...done(3))
  await screen.findByText('Olá.')
  return { client, emit, changed, queue }
}

const openPanel = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Histórico' }))
  return screen.findByRole('dialog', { name: 'Histórico' })
}

afterEach(() => { vi.restoreAllMocks() })

describe('history button and panel', () => {
  it('sits in the conversation header after "Nova conversa", and opens a panel grouped by day with the current one marked', async () => {
    await setup({ items: [item('conv-live', 'Olá', hoursAgo(0.01)), item('conv-y', 'Assunto de ontem', daysAgo(1)), item('conv-old', 'Há muito tempo', daysAgo(5))] })
    const header = screen.getByRole('button', { name: 'Nova conversa' }).parentElement!
    expect([...header.querySelectorAll('button')].map((button) => button.getAttribute('aria-label') ?? button.textContent)).toEqual(['Voltar', 'Nova conversa', 'Histórico'])
    const panel = await openPanel()
    await within(panel).findByText('Há muito tempo')
    expect(within(panel).getAllByRole('heading').map((heading) => heading.textContent)).toEqual(['Hoje', 'Ontem', 'Anteriores'])
    const current = within(panel).getByRole('button', { name: /Olá/ })
    expect(current).toHaveAttribute('aria-current', 'true')
    expect(within(panel).getByRole('button', { name: /Assunto de ontem/ })).not.toHaveAttribute('aria-current')
    expect(panel).toHaveTextContent('Agora mesmo')
    expect(panel).not.toHaveTextContent('As conversas não são salvas')
  })

  it('opens a past conversation with its tools and answered confirmation in place, no undo, and continues it', async () => {
    const { client } = await setup({ items: [item('conv-old', 'Arquivar e-mails promocionais', daysAgo(3))] })
    const panel = await openPanel()
    await userEvent.click(await within(panel).findByRole('button', { name: /Arquivar e-mails promocionais/ }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Histórico' })).not.toBeInTheDocument())
    expect(client.assistantGetConversation).toHaveBeenCalledWith('conv-old')
    const log = await screen.findByRole('log')
    await within(log).findByText('Arquive os e-mails promocionais')
    expect(screen.queryByText('Olá.')).not.toBeInTheDocument()
    // Offset 0 puts the search first; offset 4 puts the answered confirmation after "Ok. ".
    const slot = log.querySelector('[data-slot="chat-assistant"]')!
    const parts = [...slot.children].map((child) => child.getAttribute('data-slot') ?? '').filter((name) => name !== '')
    expect(parts.slice(0, 4)).toEqual(['tool-row', 'markdown', 'confirm-card', 'markdown'])
    expect(slot).toHaveTextContent('Pesquisou 3 e-mails')
    expect(slot.querySelectorAll('[data-slot="tool-row"]')).toHaveLength(1)
    expect(slot.querySelector('[data-slot="confirm-card"]')).toHaveTextContent('Aprovado · concluído')
    expect(within(log).queryByRole('button', { name: /^(?:Desfazer|Revogar)$/ })).not.toBeInTheDocument()
    // A failed reply read back shows its reason but no retry: its words are already in the conversation.
    expect(log).toHaveTextContent('Envie mais um')
    expect(within(log).queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument()
    // The next message continues that conversation.
    await userEvent.type(screen.getByRole('textbox', { name: 'Pergunte sobre seus e-mails' }), 'Continue{Enter}')
    await waitFor(() => expect(client.assistantStart).toHaveBeenLastCalledWith({ kind: { type: 'chat', conversationId: 'conv-old', message: 'Continue' } }))
    expect(within(screen.getByRole('log')).getByText('Arquive os e-mails promocionais')).toBeInTheDocument()
  })

  it('puts tools where their offsets say, between the pieces of text', async () => {
    const { client } = await setup({ items: [item('conv-old', 'Arquivar e-mails promocionais', daysAgo(3))] })
    client.assistantGetConversation.mockResolvedValue({
      ...PAST,
      turns: [
        { role: 'user', text: 'Pesquise', at: daysAgo(1) },
        { role: 'assistant', text: 'Vou ver. Resultado a seguir.', state: 'completed', finishedReason: 'stop', error: null, at: daysAgo(1), confirmations: [], reasoning: [], tools: [{ callId: 'a', name: 'mail_search', status: 'done', summary: { type: 'found', count: 7 }, textOffset: 8 }] },
      ],
    })
    const panel = await openPanel()
    await userEvent.click(await within(panel).findByRole('button', { name: /Arquivar e-mails promocionais/ }))
    const slot = (await screen.findByText('Pesquise')) && document.querySelector('[data-slot="chat-assistant"]')!
    await waitFor(() => expect(slot).toHaveTextContent('Resultado a seguir'))
    const kids = [...slot.children].map((child) => child.textContent ?? '')
    const at = (text: string) => kids.findIndex((value) => value.includes(text))
    expect(at('Vou ver')).toBeLessThan(at('Pesquisou 7 e-mails'))
    expect(at('Pesquisou 7 e-mails')).toBeLessThan(at('Resultado a seguir'))
  })

  it('stops a running reply when another conversation is opened', async () => {
    const { client, emit } = await setup({ items: [item('conv-old', 'Arquivar e-mails promocionais', daysAgo(3))] })
    client.assistantStart.mockResolvedValueOnce(snapshot({ runId: 'chat2', conversationId: 'conv-live' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Pergunte sobre seus e-mails' }), 'Mais uma vez{Enter}')
    await emit(event(2, { type: 'text', delta: 'Escrito pela metade' }, 'chat2'))
    const panel = await openPanel()
    await userEvent.click(await within(panel).findByRole('button', { name: /Arquivar e-mails promocionais/ }))
    await waitFor(() => expect(client.assistantCancel).toHaveBeenCalledWith('chat2'))
    await screen.findByText('Arquive os e-mails promocionais')
    expect(screen.queryByText('Escrito pela metade')).not.toBeInTheDocument()
  })

  it('deletes with a small question in the row, not a dialog', async () => {
    const { client } = await setup({ items: [item('conv-a', 'Primeira conversa', hoursAgo(1)), item('conv-b', 'Segunda conversa', hoursAgo(2))] })
    const panel = await openPanel()
    await within(panel).findByText('Segunda conversa')
    await userEvent.click(within(panel).getAllByRole('button', { name: 'Excluir conversa' })[1])
    expect(within(panel).getByText('Excluir?')).toBeInTheDocument()
    expect(client.assistantDeleteConversation).not.toHaveBeenCalled()
    await userEvent.click(within(panel).getByRole('button', { name: 'Cancelar' }))
    expect(within(panel).getByText('Segunda conversa')).toBeInTheDocument()
    await userEvent.click(within(panel).getAllByRole('button', { name: 'Excluir conversa' })[1])
    await userEvent.click(within(panel).getByRole('button', { name: /^(?:Excluir|Confirmar|Limpar)$/ }))
    await waitFor(() => expect(client.assistantDeleteConversation).toHaveBeenCalledWith('conv-b'))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('goes to an empty conversation when the one on screen is deleted', async () => {
    const { client } = await setup({ items: [item('conv-live', 'Olá', hoursAgo(0.01))] })
    const panel = await openPanel()
    await within(panel).findByText('Olá')
    await userEvent.click(within(panel).getByRole('button', { name: 'Excluir conversa' }))
    await userEvent.click(within(panel).getByRole('button', { name: /^(?:Excluir|Confirmar|Limpar)$/ }))
    await waitFor(() => expect(client.assistantDeleteConversation).toHaveBeenCalledWith('conv-live'))
    // Back on the overview: the conversation header is gone; the overview has its own history button.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Voltar' })).not.toBeInTheDocument())
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
  })

  it('clears everything after an inline question', async () => {
    const { client } = await setup({ items: [item('conv-a', 'Primeira conversa', hoursAgo(1))] })
    const panel = await openPanel()
    await within(panel).findByText('Primeira conversa')
    await userEvent.click(within(panel).getByRole('button', { name: 'Limpar tudo' }))
    expect(within(panel).getByText(/^(?:Limpar todas as conversas\?|Limpar todos os chats\?)$/)).toBeInTheDocument()
    expect(client.assistantClearConversations).not.toHaveBeenCalled()
    await userEvent.click(within(panel).getByRole('button', { name: /^(?:Excluir|Confirmar|Limpar)$/ }))
    await waitFor(() => expect(client.assistantClearConversations).toHaveBeenCalledTimes(1))
  })

  it('loads more when the core has more, and refreshes when it says the list changed', async () => {
    const { client, changed } = await setup({
      pages: [{ items: [item('c1', 'Primeira página', hoursAgo(1))], nextCursor: 'next' }, { items: [item('c2', 'Segunda página', hoursAgo(2))], nextCursor: null }],
    })
    const panel = await openPanel()
    await within(panel).findByText('Primeira página')
    expect(client.assistantListConversations).toHaveBeenCalledWith({ limit: 30, cursor: null })
    await userEvent.click(within(panel).getByRole('button', { name: 'Carregar mais' }))
    await within(panel).findByText('Segunda página')
    expect(client.assistantListConversations).toHaveBeenLastCalledWith({ limit: 30, cursor: 'next' })
    expect(within(panel).queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument()
    const before = client.assistantListConversations.mock.calls.length
    await changed({ conversationId: 'c3', change: 'saved' })
    await waitFor(() => expect(client.assistantListConversations.mock.calls.length).toBeGreaterThan(before))
  })

  it('says so when there is nothing yet', async () => {
    await setup({ items: [] })
    const panel = await openPanel()
    expect(await within(panel).findByText('Nenhuma conversa anterior ainda')).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Limpar tudo' })).not.toBeInTheDocument()
  })

  it('moves with the arrow keys, opens with Enter, asks with Delete, and Esc closes and returns to the button', async () => {
    const { client } = await setup({ items: [item('conv-a', 'Primeira conversa', hoursAgo(1)), item('conv-b', 'Segunda conversa', hoursAgo(2))] })
    const button = screen.getByRole('button', { name: 'Histórico' })
    const panel = await openPanel()
    const first = await within(panel).findByRole('button', { name: /Primeira conversa/ })
    const second = within(panel).getByRole('button', { name: /Segunda conversa/ })
    first.focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(second).toHaveFocus()
    await userEvent.keyboard('{ArrowUp}')
    expect(first).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}{Delete}')
    expect(within(panel).getByText('Excluir?')).toBeInTheDocument()
    // Esc takes back the question first.
    await userEvent.keyboard('{Escape}')
    expect(within(panel).queryByText('Excluir?')).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Histórico' })).toBeInTheDocument()
    // The row came back as a new element, with the focus on it.
    expect(within(panel).getByRole('button', { name: /Segunda conversa/ })).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(client.assistantGetConversation).toHaveBeenCalledWith('conv-b'))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Histórico' })).not.toBeInTheDocument())
    await userEvent.click(button)
    await screen.findByRole('dialog', { name: 'Histórico' })
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Histórico' })).not.toBeInTheDocument())
    expect(button).toHaveFocus()
    // The conversation is still there: Esc closed the panel, not the page's conversation.
    expect(screen.getByRole('button', { name: 'Voltar' })).toBeInTheDocument()
  })

  it('says chats are not saved when the setting is off, and the link opens Settings → AI', async () => {
    await setup({ items: [], saveHistory: false })
    const requested: unknown[] = []
    const listen = (event: Event) => requested.push((event as CustomEvent).detail)
    window.addEventListener('unificamail:open-settings', listen)
    const panel = await openPanel()
    expect(await within(panel).findByText('As conversas não são salvas')).toBeInTheDocument()
    await userEvent.click(within(panel).getByRole('button', { name: /^(?:Ativar|Ativado)$/ }))
    window.removeEventListener('unificamail:open-settings', listen)
    expect(requested).toEqual([{ section: 'ai' }])
  })
})
