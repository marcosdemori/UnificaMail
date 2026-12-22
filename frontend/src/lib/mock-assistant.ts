import type {
  AiConsent,
  AssistantEvent,
  AssistantEventKind,
  CachedEmailSummary,
  Draft,
  OutboxItem,
  RunSnapshot,
  StartRun,
} from '@/generated/accounts'
import { UnificaMailClientError } from '@/lib/unificamail-client'

/** The consent the browser preview records; the real one names the connection the user agreed to. */
export const MOCK_CONSENT: AiConsent = { connectionId: '00000000-0000-4000-8000-0000000000a1', baseUrl: 'https://api.mock.example/v1' }

export type MockAssistantDeps = {
  /** Delay between streamed events. */
  stepMs: number
  locale: () => string
  overview: () => { unread: number; starred: number }
  firstUnread: () => { id: string } | null
  /** A folder the reply can point to (its id as the folder tree has it); without it the reply has no folder card. */
  firstFolder?: () => { id: string } | null
  /** Archives the emails and returns the undo token the host would hand to the UI. */
  archive: (emailIds: string[]) => Promise<string | null>
  /** A draft addressed to someone new, as the assistant would have written it. */
  draftToSend: () => Promise<{ draft: Draft; accountName: string; accountAddress: string }>
  send: (draft: Draft) => Promise<OutboxItem>
  /** The connection the assistant would use now, as the core's `assistant_binding`; `null` without a model. */
  binding?: () => AiConsent | null
  /** An email's subject and sender name, for its preview summary; `null` when there is no such email. */
  email?: (id: string) => { subject: string; sender: string } | null
  /** The saved style and language the summary panel last used. */
  summaryDefaults?: () => Pick<CachedEmailSummary, 'style'> & { language: string }
}

type Run = { snap: RunSnapshot; waiting: ((approved: boolean) => void) | null }

const over = (state: RunSnapshot['state']) => state === 'completed' || state === 'failed' || state === 'canceled' || state === 'awaitingConsent'
const failure = (code: 'notFound' | 'conflict' | 'validation', field: string | null = null) =>
  new UnificaMailClientError({ code, message: '', field })

/**
 * A small stand-in for the core's assistant, for designing the UI in a browser. It follows the same
 * rules as the real one: events in `seq` order, a consent before anything runs, one pending confirmation
 * per run that only that request id can answer, once. The "model" is a few canned replies.
 */
export function createMockAssistant(deps: MockAssistantDeps) {
  const runs = new Map<string, Run>()
  const listeners = new Set<(event: AssistantEvent) => void>()
  let consent: AiConsent | null = null
  /** Summaries kept per email, newest last, like the core's local cache. */
  const summaries = new Map<string, CachedEmailSummary[]>()
  const ptBr = () => deps.locale() === 'pt-BR'
  const sleep = () => new Promise<void>((resolve) => setTimeout(resolve, deps.stepMs))

  function emit(run: Run, kind: AssistantEventKind): boolean {
    const snap = run.snap
    if (over(snap.state)) return false
    snap.seq += 1
    switch (kind.type) {
      case 'state':
        snap.state = kind.state
        if (over(kind.state)) {
          snap.completedAt = new Date().toISOString()
          for (const thought of snap.reasoning) thought.durationMs ??= Math.max(0, Date.now() - Date.parse(thought.startedAt))
        }
        if (kind.state !== 'awaitingConfirmation') snap.pending = null
        break
      case 'text': snap.text += kind.delta; break
      case 'reasoning': {
        const open = snap.reasoning[kind.segment]
        if (open) open.text += kind.delta
        else snap.reasoning.push({ text: kind.delta, startedAt: new Date().toISOString(), durationMs: null, textOffset: snap.text.length, toolsBefore: snap.tools.length })
        break
      }
      case 'reasoningEnd': {
        const open = snap.reasoning[kind.segment]
        if (open) open.durationMs = kind.durationMs
        break
      }
      case 'tool': {
        const activity = { callId: kind.callId, name: kind.name, status: kind.status, summary: kind.summary }
        const index = snap.tools.findIndex((tool) => tool.callId === kind.callId)
        if (index >= 0) snap.tools[index] = activity
        else snap.tools.push(activity)
        break
      }
      case 'confirm': snap.pending = { requestId: kind.requestId, callId: kind.callId, request: kind.request }; break
      case 'finished': snap.finishedReason = kind.reason; break
      case 'failed': snap.error = kind.code; break
    }
    const event: AssistantEvent = { runId: snap.runId, seq: snap.seq, kind }
    for (const listener of listeners) listener(structuredClone(event))
    return true
  }

  const finish = (run: Run) => {
    if (emit(run, { type: 'finished', reason: 'stop' })) emit(run, { type: 'state', state: 'completed' })
  }
  const alive = (run: Run) => !over(run.snap.state)

  async function say(run: Run, text: string) {
    const letters = Array.from(text)
    for (let at = 0; at < letters.length && alive(run); at += 6) {
      await sleep()
      emit(run, { type: 'text', delta: letters.slice(at, at + 6).join('') })
    }
  }

  /** A stretch of thinking before the next words or step: streamed a few words at a time, then closed. */
  async function think(run: Run, text: string) {
    const segment = run.snap.reasoning.length
    const started = Date.now()
    const words = text.split(/(?<=[\s,.])/)
    emit(run, { type: 'reasoning', segment, delta: '' })
    for (let at = 0; at < words.length && alive(run); at += 2) {
      await sleep()
      emit(run, { type: 'reasoning', segment, delta: words.slice(at, at + 2).join('') })
    }
    // Long enough to read "Thought for N seconds" in the preview.
    await sleep()
    emit(run, { type: 'reasoningEnd', segment, durationMs: Date.now() - started })
  }

  async function ask(run: Run, callId: string, request: Extract<AssistantEventKind, { type: 'confirm' }>['request']) {
    const answer = new Promise<boolean>((resolve) => { run.waiting = resolve })
    emit(run, { type: 'state', state: 'awaitingConfirmation' })
    emit(run, { type: 'confirm', requestId: crypto.randomUUID(), callId, request })
    return answer
  }

  async function nowSummary(run: Run) {
    const { unread, starred } = deps.overview()
    await say(run, ptBr()
      ? `Você tem ${unread} e-mails não lidos, ${starred} deles com estrela.`
      : `You have ${unread} unread emails, ${starred} of them starred.`)
    finish(run)
  }

  async function nowBriefing(run: Run) {
    const { unread, starred } = deps.overview()
    await say(run, ptBr()
      ? `- Você tem ${unread} mensagens não lidas na caixa de entrada, ${starred} com estrela, aguardando.\n- As mensagens pessoais recentes e os próximos compromissos estão destacados abaixo.`
      : `- You have ${unread} unread messages (${starred} starred) waiting in your inbox.\n- Recent personal messages and upcoming items are highlighted below.`)
    finish(run)
  }

  function summaryText(style: CachedEmailSummary['style'], subject: string, sender: string): string {
    if (ptBr()) {
      if (style === 'points') return `- ${sender} escreveu sobre “${subject}”.\n- Trata do planejamento desta semana e de alguns detalhes a confirmar.\n- Links e dados de contato estão incluídos.\n\n**O que fazer**: responder confirmando até sexta-feira.`
      if (style === 'detailed') return `${sender} escreveu sobre “${subject}”: o planejamento desta semana, alguns detalhes que precisam de confirmação e links com dados de contato. A pessoa pede que você confirme até sexta-feira e responda com qualquer dúvida.`
      return `${sender} explica o planejamento desta semana em “${subject}” e pede que você confirme até sexta-feira.`
    }
    if (style === 'points') return `- ${sender} wrote about "${subject}".\n- It covers this week's plan and a few details to confirm.\n- Links and contact details are included.\n\n**To do**: reply to confirm by Friday.`
    if (style === 'detailed') return `${sender} wrote about "${subject}": the plan for this week, a few details that need confirming, and links with contact details. They ask you to confirm by Friday and to reply with any questions.`
    return `${sender} explains this week's plan for "${subject}" and asks you to confirm by Friday.`
  }

  async function emailSummary(run: Run, emailId: string, style: CachedEmailSummary['style'], language: string) {
    const email = deps.email?.(emailId)
    const text = summaryText(style, email?.subject ?? '', email?.sender ?? '')
    await say(run, text)
    if (!alive(run)) return
    const kept = (summaries.get(emailId) ?? []).filter((item) => item.style !== style || item.language !== language)
    summaries.set(emailId, [...kept, { style, language, text, createdAt: new Date().toISOString() }])
    finish(run)
  }

  function composeText(task: Extract<StartRun['kind'], { type: 'composeAssist' }>['task']): string {
    const z = ptBr()
    if (task.type === 'proofread') return task.text.replace(/teh/g, 'the')
    if (task.type === 'draft') {
      return z
        ? `Olá,\n\nObrigado pelo seu e-mail. Sobre o planejamento que você mencionou: ${task.instruction}. Se algo precisar mudar, é só me avisar.\n\nAbraço`
        : `Hi,\n\nThanks for your email. About the plan you mentioned: ${task.instruction}. Let me know if anything needs to change.\n\nBest`
    }
    const text = task.text.trim()
    switch (task.style.type) {
      case 'formal': return z ? `Prezado(a), ${text.replace(/^(olá|oi)[,!]?\s*/i, '')}\n\nAtenciosamente` : `Dear colleague, ${text}\n\nKind regards`
      case 'friendly': return z ? `Oi! ${text}` : `Hey! ${text}`
      case 'concise': return text.split(/(?<=[.!?])/)[0] ?? text
      case 'expand': return z ? `${text}\n\nSó para dar contexto: assim todos têm tempo para se preparar, e podemos ajustar se houver conflito.` : `${text}\n\nTo add some context: this leaves everyone time to prepare, and we can adjust if it clashes.`
      case 'translate': return `[${task.style.code}] ${text}`
      case 'custom': return z ? `(Reescrito: ${task.style.instruction}) ${text}` : `(Rewritten: ${task.style.instruction}) ${text}`
      default: return z ? `${text.replace(/\.$/, '')}, e aguardo seu retorno.` : `${text.replace(/\.$/, '')}, and I look forward to hearing from you.`
    }
  }

  /** A reply that uses most of the Markdown the chat can show, to preview it while it streams. */
  function markdownShowcase(): string {
    const email = deps.firstUnread()?.id
    const card = email ? `[${ptBr() ? 'Lembrete de fatura' : 'Billing reminder'}](unificamail://email/${email})\n\n` : ''
    return ptBr()
      ? `## Esta semana\n\nOrdenado por urgência; ~~a reunião de segunda-feira~~ foi cancelada:\n\n1. **Pagar a fatura**\n\n   Vence na sexta-feira, valores abaixo.\n2. Responder ao e-mail do projeto\n   - confirmar as datas\n   - anexar \`roadmap.pdf\`\n\n| Item | Vencimento | Valor |\n|:--|:-:|--:|\n| Fatura | Sex | R$ 1.280,00 |\n| Renovação | Seg | R$ 96,00 |\n\n- [x] Ler o relatório semanal\n- [ ] Responder ao Wang\n\n> O texto original citado fica aqui.\n\n### Exemplo de regra de filtro\n\n\`\`\`sieve\nif header :contains "subject" "fatura" {\n  fileinto "Bills";\n}\n\`\`\`\n\n---\n\n${card}Veja os detalhes em https://example.com/help.`
      : `## This week\n\nSorted by urgency; ~~Monday's meeting~~ was canceled:\n\n1. **Pay the bill**\n\n   Due Friday, amounts below.\n2. Reply to the project email\n   - confirm the dates\n   - attach \`roadmap.pdf\`\n\n| Item | Due | Amount |\n|:--|:-:|--:|\n| Bill | Fri | $1,280.00 |\n| Renewal | Mon | $96.00 |\n\n- [x] Read the weekly report\n- [ ] Reply to Wang\n\n> The quoted original goes here.\n\n### A filter rule\n\n\`\`\`sieve\nif header :contains "subject" "bill" {\n  fileinto "Bills";\n}\n\`\`\`\n\n---\n\n${card}See https://example.com/help for details.`
  }

  async function chat(run: Run, message: string) {
    if (/markdown|formata|tabela/i.test(message)) {
      await say(run, markdownShowcase())
    } else if (/arquiv|archive/i.test(message)) {
      const target = deps.firstUnread()
      await think(run, ptBr() ? 'O usuário quer arquivar e-mails. Primeiro, achar o primeiro não lido.' : 'The user wants mail archived. Find the first unread one.')
      await say(run, ptBr() ? 'Certo, arquivando.' : 'Sure, archiving.')
      if (!target) { await say(run, ptBr() ? 'Não há e-mails para arquivar.' : 'There is nothing to archive.'); return finish(run) }
      emit(run, { type: 'tool', callId: 'call-1', name: 'mail_archive', status: 'running', summary: { type: 'pending' } })
      await sleep()
      const token = await deps.archive([target.id])
      emit(run, {
        type: 'tool', callId: 'call-1', name: 'mail_archive', status: 'done',
        summary: { type: 'changed', count: 1, emailIds: [target.id], undo: token ? { type: 'archive', token } : null },
      })
      await say(run, ptBr() ? '1 e-mail arquivado.' : 'Archived 1 email.')
    } else if (/envi|send/i.test(message)) {
      const { draft, accountName, accountAddress } = await deps.draftToSend()
      await say(run, ptBr() ? 'O rascunho está pronto, enviando agora.' : 'The draft is ready, sending it now.')
      emit(run, { type: 'tool', callId: 'call-1', name: 'outbox_send', status: 'running', summary: { type: 'pending' } })
      const approved = await ask(run, 'call-1', {
        action: 'send',
        tool: 'outbox_send',
        details: {
          type: 'send', accountName, accountAddress, to: draft.to, cc: draft.cc, bcc: draft.bcc, subject: draft.subject,
          bodyPreview: draft.bodyText.slice(0, 300), attachments: [], warnings: ['newRecipient', 'notInConversation'],
        },
      })
      if (!alive(run)) return
      if (approved) {
        const item = await deps.send(draft)
        emit(run, { type: 'tool', callId: 'call-1', name: 'outbox_send', status: 'done', summary: { type: 'outbox', outboxId: item.id } })
        await say(run, ptBr() ? 'Está na fila de envio.' : 'It is in the send queue.')
      } else {
        emit(run, { type: 'tool', callId: 'call-1', name: 'outbox_send', status: 'denied', summary: { type: 'denied' } })
        await say(run, ptBr() ? 'Certo, não enviei.' : 'Okay, I did not send it.')
      }
    } else if (/rascunho|draft/i.test(message) && !/envi|send/i.test(message)) {
      const { draft } = await deps.draftToSend()
      emit(run, { type: 'tool', callId: 'call-1', name: 'draft_create', status: 'running', summary: { type: 'pending' } })
      await sleep()
      emit(run, { type: 'tool', callId: 'call-1', name: 'draft_create', status: 'done', summary: { type: 'draft', draftId: draft.id, subject: draft.subject } })
      await say(run, ptBr() ? 'O rascunho está na pasta Rascunhos. Abra, edite se quiser e depois envie.' : 'The draft is in your drafts. Open it, edit if you like, then send.')
    } else {
      // Thinks, searches and reads, thinks again, then a reply with a list and a link.
      const target = deps.firstUnread()
      const { unread } = deps.overview()
      await think(run, ptBr()
        ? 'O usuário quer saber o que precisa de atenção. Primeiro buscar os e-mails não lidos, depois ler o mais urgente e procurar um prazo.\n\nQuando os resultados chegarem, ordenar por urgência.'
        : 'The user wants to know what needs attention. Search unread mail first, then read the most urgent one and look for a deadline.\n\nOnce the results are in, sort them by urgency.')
      emit(run, { type: 'tool', callId: 'call-1', name: 'mail_search', status: 'running', summary: { type: 'pending' } })
      await sleep()
      emit(run, { type: 'tool', callId: 'call-1', name: 'mail_search', status: 'done', summary: { type: 'found', count: Math.max(unread, 3) } })
      if (target) {
        emit(run, { type: 'tool', callId: 'call-2', name: 'mail_read', status: 'running', summary: { type: 'pending' } })
        await sleep()
        emit(run, { type: 'tool', callId: 'call-2', name: 'mail_read', status: 'done', summary: { type: 'read', emailIds: [target.id] } })
      }
      await think(run, ptBr() ? 'O lembrete de fatura vence esta semana, então vem primeiro; o resto pode esperar.' : 'The billing reminder is due this week, so it goes first; the rest can wait.')
      const email = target?.id
      const folder = deps.firstFolder?.()?.id
      // Links to local mail and folders: a card on a line of its own, a chip inside a sentence.
      const emailCard = email ? `[${ptBr() ? 'Lembrete de fatura' : 'Billing reminder'}](unificamail://email/${email})\n\n` : ''
      const emailChip = email ? (ptBr() ? `O mais urgente é [este e-mail](unificamail://email/${email}).\n\n` : `The urgent one is [this email](unificamail://email/${email}).\n\n`) : ''
      const folderCard = folder ? `[${ptBr() ? 'Caixa de entrada' : 'Inbox'}](unificamail://folder/${folder})\n\n` : ''
      await say(run, ptBr()
        ? `Você tem ${unread} e-mails não lidos. Comece por estes:\n\n- **Lembrete de fatura**: vence esta semana\n- Um e-mail de *projeto* que precisa de resposta\n- Algumas notificações que você pode arquivar\n\n${emailCard}${emailChip}${folderCard}Veja a [página de ajuda](https://example.com/help) para saber mais, ou diga “arquivar”, “rascunho” ou “enviar” para experimentar.`
        : `You have ${unread} unread emails. Start with these:\n\n- **Billing reminder**: due this week\n- A *project* email that needs a reply\n- A few notifications you can archive\n\n${emailCard}${emailChip}${folderCard}See the [help page](https://example.com/help) for more, or say "archive", "draft" or "send" to try them.`)
    }
    finish(run)
  }

  function create(kind: RunSnapshot['kind'], state: RunSnapshot['state'], conversationId: string | null): Run {
    const run: Run = {
      waiting: null,
      snap: { runId: crypto.randomUUID(), kind, state: 'running', text: '', tools: [], reasoning: [], toolsAvailable: kind === 'chat', error: null, finishedReason: null, completedAt: null, seq: 0, conversationId, pending: null },
    }
    runs.set(run.snap.runId, run)
    emit(run, { type: 'state', state })
    return run
  }

  const existing = (runId: string) => {
    const run = runs.get(runId)
    if (!run) throw failure('notFound')
    return run
  }

  return {
    consent: () => consent,
    onEvent(listener: (event: AssistantEvent) => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    async start(request: StartRun): Promise<RunSnapshot> {
      const { kind } = request
      if (kind.type === 'chat' && (!kind.message.trim() || kind.message.length > 20_000)) throw failure('validation', 'message')
      if (kind.type === 'emailSummary' && (!kind.emailId || !deps.email?.(kind.emailId))) throw failure(kind.emailId ? 'notFound' : 'validation', kind.emailId ? null : 'emailId')
      const tag = kind.type
      const conversationId = kind.type === 'chat' ? kind.conversationId ?? crypto.randomUUID() : null
      // Like the core: the consent must name the connection in use now; switching connections asks again.
      const binding = deps.binding?.() ?? MOCK_CONSENT
      if (!consent || consent.connectionId !== binding.connectionId || consent.baseUrl !== binding.baseUrl) return structuredClone(create(tag, 'awaitingConsent', conversationId).snap)
      if (kind.type === 'composeAssist') {
        const run = create(tag, 'running', null)
        void say(run, composeText(kind.task)).then(() => finish(run)).catch(() => { emit(run, { type: 'failed', code: 'internal' }); emit(run, { type: 'state', state: 'failed' }) })
        return structuredClone(run.snap)
      }
      if (kind.type === 'emailSummary') {
        const defaults = deps.summaryDefaults?.() ?? { style: 'brief' as const, language: ptBr() ? 'pt' : 'en' }
        const style = kind.style ?? defaults.style
        const language = kind.language ? (kind.language.mode === 'fixed' ? kind.language.code : kind.language.mode === 'original' ? 'original' : ptBr() ? 'pt' : 'en') : defaults.language
        const cached = kind.fresh ? undefined : summaries.get(kind.emailId)?.find((item) => item.style === style && item.language === language)
        if (cached) {
          const run = create(tag, 'running', null)
          run.snap = { ...run.snap, state: 'completed', text: cached.text, finishedReason: 'stop', completedAt: cached.createdAt, toolsAvailable: false }
          return structuredClone(run.snap)
        }
        const run = create(tag, 'running', null)
        void emailSummary(run, kind.emailId, style, language).catch(() => { emit(run, { type: 'failed', code: 'internal' }); emit(run, { type: 'state', state: 'failed' }) })
        return structuredClone(run.snap)
      }
      const run = create(tag, 'running', conversationId)
      const body = kind.type === 'chat'
        ? chat(run, kind.message.trim())
        : kind.type === 'nowBriefing'
          ? nowBriefing(run)
          : nowSummary(run)
      void body.catch(() => { emit(run, { type: 'failed', code: 'internal' }); emit(run, { type: 'state', state: 'failed' }) })
      return structuredClone(run.snap)
    },
    async cancel(runId: string) {
      const run = existing(runId)
      if (emit(run, { type: 'state', state: 'canceled' })) run.waiting?.(false)
      run.waiting = null
    },
    async snapshot(runId: string) { return structuredClone(existing(runId).snap) },
    async respond(runId: string, requestId: string, approved: boolean) {
      const run = existing(runId)
      if (!run.waiting || run.snap.state !== 'awaitingConfirmation' || run.snap.pending?.requestId !== requestId) throw failure('conflict')
      const answer = run.waiting
      run.waiting = null
      emit(run, { type: 'state', state: 'running' })
      answer(approved)
    },
    async emailSummary(emailId: string): Promise<CachedEmailSummary | null> {
      if (!deps.email?.(emailId)) throw failure('notFound')
      const kept = summaries.get(emailId)
      return kept?.length ? structuredClone(kept[kept.length - 1]) : null
    },
    async clearEmailSummaries(): Promise<number> {
      const count = [...summaries.values()].reduce((sum, items) => sum + items.length, 0)
      summaries.clear()
      return count
    },
    async grantConsent() { consent = deps.binding?.() ?? MOCK_CONSENT; return structuredClone(consent) },
    async revokeConsent() {
      consent = null
      for (const run of runs.values()) {
        if (emit(run, { type: 'state', state: 'canceled' })) run.waiting?.(false)
      }
    },
  }
}
