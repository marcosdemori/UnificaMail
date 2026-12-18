import type { AccountConfigInput, ChatTurnTool, MailAddress } from '@/generated/accounts'
import type { CustomFolders, Seed } from '@/lib/mock-client'
import type { SeedChat } from '@/lib/mock-conversations'

/**
 * Fictitious data for screenshots (`?seed=showcase`, or `VITE_UNIFICAMAIL_SEED=showcase` in the desktop dev build).
 * People, services and organizations are invented and use reserved example domains; mailbox addresses on
 * real providers use obvious demo names so the provider icons and sign-in kinds look like the real thing.
 * The bodies are plain text so the reader needs no HTML document.
 */

const WORK = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const PERSONAL = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const STUDIO = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const OUTLOOK = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const ICLOUD = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
const YAHOO = 'ffffffff-ffff-4fff-8fff-ffffffffffff'
const SCHOOL = '16316316-3163-4163-8163-163163163163'
const CAMPUS = '0e0e0e0e-0e0e-4e0e-8e0e-0e0e0e0e0e0e'

const me = (address: string): MailAddress => ({ name: 'Alex Morgan', address })
const ME = {
  [WORK]: me('alex.morgan@example.com'),
  [PERSONAL]: me('alex.morgan.demo@gmail.com'),
  [OUTLOOK]: me('alex.morgan.demo@outlook.com'),
  [ICLOUD]: me('alex.morgan.demo@icloud.com'),
  [YAHOO]: me('alex.morgan.demo@yahoo.com'),
  [SCHOOL]: me('alex.morgan.school.demo@gmail.com'),
  [CAMPUS]: me('alex.morgan@example.org'),
  [STUDIO]: me('alex@example.net'),
} as Record<string, MailAddress>

/** A preset provider shows its logo instead of a colour, so only the generic account sets one. */
const profile = (displayName: string, color: string | null = null) => ({ displayName, color, senderName: null, useProviderIcon: true, syncWindow: null })
const keep = { kind: 'password', mode: 'shared', password: { action: 'keep' } } as const

function imap(id: string, providerId: string | null, name: string, servers: [string, string, 465 | 587], color?: string): AccountConfigInput {
  const username = ME[id].address
  return {
    ...profile(name, color),
    emailAddress: username,
    providerId,
    imap: { host: servers[0], port: 993, tls: 'implicit', username },
    smtp: { host: servers[1], port: servers[2], tls: servers[2] === 465 ? 'implicit' : 'startTls', username },
    authentication: keep,
    route: { kind: 'direct' },
  }
}

export type ShowcaseAccount =
  | { id: string; config: AccountConfigInput }
  | { id: string; oauth: { providerId: 'microsoft-personal' | 'microsoft-work'; address: string; profile: ReturnType<typeof profile> } }

/** One account per common sign-in kind: Microsoft OAuth, app passwords, Exchange EWS and plain IMAP. */
const accounts: ShowcaseAccount[] = [
  { id: WORK, oauth: { providerId: 'microsoft-work', address: ME[WORK].address, profile: profile('Work') } },
  { id: PERSONAL, config: imap(PERSONAL, 'gmail', 'Gmail', ['imap.gmail.com', 'smtp.gmail.com', 465]) },
  { id: OUTLOOK, oauth: { providerId: 'microsoft-personal', address: ME[OUTLOOK].address, profile: profile('Outlook') } },
  { id: ICLOUD, config: imap(ICLOUD, 'icloud', 'iCloud', ['imap.mail.me.com', 'smtp.mail.me.com', 587]) },
  { id: YAHOO, config: imap(YAHOO, 'yahoo', 'Yahoo', ['imap.mail.yahoo.com', 'smtp.mail.yahoo.com', 465]) },
  { id: SCHOOL, config: imap(SCHOOL, 'gmail', 'School', ['imap.gmail.com', 'smtp.gmail.com', 465]) },
  {
    id: CAMPUS,
    config: {
      ...profile('University'),
      emailAddress: ME[CAMPUS].address,
      providerId: 'exchange-self-hosted',
      backend: 'ews',
      ews: { url: 'https://mail.example.org/EWS/Exchange.asmx', username: ME[CAMPUS].address },
      authentication: keep,
      route: { kind: 'direct' },
    },
  },
  { id: STUDIO, config: imap(STUDIO, null, 'Studio', ['imap.example.net', 'smtp.example.net', 465], '#d97706') },
]

const customFolders: CustomFolders = {
  [WORK]: [
    ['projects', 'Projects', null, true],
    ['projects/atlas', 'Atlas', 'projects', true],
  ],
  [PERSONAL]: [['travel', 'Travel', null, true]],
  [SCHOOL]: [['thesis', 'Tese', null, true]],
}

const SUBJECTS = {
  roadmap: 'Quarterly roadmap: what we need from you',
  tanaka: '来週の打ち合わせについて',
  thesis: 'Comentários sobre o capítulo 3 da tese',
  badminton: 'Badminton no sábado, quadra reservada',
  itinerary: 'Your itinerary: Lisbon → Berlin, November 14',
  buildPassed: '[atlas-web] Build #482 passed',
  buildFailed: '[atlas-web] Build #479 failed',
  maintenance: 'Scheduled maintenance: Saturday 22:00–02:00',
  photos: "Photos from Grandma's birthday",
} as const

const seeds: Seed[] = [
  {
    account: WORK,
    from: { name: 'Sara Novak', address: 'sara.novak@example.com' },
    subject: 'Weekly team update — week 43',
    text: `Hi team,

Here is where we landed this week.

Highlights
  • The onboarding flow shipped to the staging environment on Tuesday.
  • Search latency work is on track; the profiling notes are in the shared doc.
  • We closed 14 of the 19 issues tagged for the October milestone.

In progress
  • Calendar invite parsing (Diego)
  • Offline draft handling (Amara)
  • Release checklist for the next beta (Tom)

Needs a decision
  1. Do we keep the compact list density as the default?
  2. Which two languages do we translate first?

Please add your thoughts to the planning doc by Friday noon. The design review is on Thursday at 14:00, so any open questions are best raised before then.

Thanks, and have a good week.

Sara`,
    hoursAgo: 0.5,
  },
  {
    account: WORK,
    from: { name: 'Build Bot', address: 'build-bot@example.com' },
    subject: SUBJECTS.buildPassed,
    text: 'Build #482 on branch main passed in 6 min 12 s.\n\n214 tests ran, 0 failed, 3 skipped.\nArtifacts are available for 14 days.',
    hoursAgo: 1.2,
    read: true,
  },
  {
    account: WORK,
    from: { name: 'Diego Ramos', address: 'diego.ramos@example.com' },
    subject: 'Design review: onboarding flow, Thursday 14:00',
    text: 'Hi Alex, I attached the latest frames for the onboarding flow. Please look at the empty states in particular. We will walk through them on Thursday.',
    hoursAgo: 2.5,
    attachments: [['onboarding-review.pdf', 'application/pdf', 2_140_000]],
  },
  {
    account: YAHOO,
    from: { name: 'Wang Lei', address: 'wang.lei@example.com' },
    subject: SUBJECTS.badminton,
    text: 'Sábado às dez da manhã, quadra 3 do ginásio, reservada por duas horas. O Zhou e o Jie também vêm, dá certinho para uma partida de duplas. Se puder, me responda para eu passar o número de pessoas à recepção. Eu levo as petecas, você só precisa da raquete.',
    hoursAgo: 1.5,
  },
  {
    account: SCHOOL,
    from: { name: 'Profa. Zhang', address: 'zhang.wen@example.org' },
    folder: 'thesis',
    subject: SUBJECTS.thesis,
    text: `Olá, Alex,

Terminei de ler o capítulo 3. A estrutura geral está clara e a parte experimental ficou bem mais sólida do que na versão anterior. Há três pontos para ajustar:

1. No experimento comparativo da seção 3.2, indique a origem dos parâmetros do método de referência;
2. Falta a unidade do eixo vertical da Figura 3-4; sugiro padronizar com a Tabela 3-1;
3. A conclusão parcial está longa; dá para reduzi-la a meia página.

A versão com comentários está em anexo. Pode me enviar a revisão até a próxima quarta-feira.

Zhang Wen`,
    hoursAgo: 3,
    starred: true,
    attachments: [['capitulo-3-comentado.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 412_000]],
  },
  {
    account: PERSONAL,
    from: { name: 'Acme Billing', address: 'billing@example.net' },
    subject: 'Your invoice INV-2026-0192 is ready',
    text: 'Your invoice for October is ready. The total of $24.00 is due on November 12. You can find the PDF attached to this message.',
    hoursAgo: 4,
    read: true,
    attachments: [['INV-2026-0192.pdf', 'application/pdf', 96_000]],
  },
  {
    account: ICLOUD,
    from: { name: 'Emma Morgan', address: 'emma.morgan@example.org' },
    subject: SUBJECTS.photos,
    text: 'Here are the photos from Sunday! Grandma loved the cake. The one of everyone on the porch is my favourite — could you print a copy for her?',
    hoursAgo: 5,
    attachments: [['porch.jpg', 'image/jpeg', 2_400_000], ['cake.jpg', 'image/jpeg', 1_900_000]],
  },
  {
    account: WORK,
    from: { name: 'Amara Okafor', address: 'amara.okafor@example.com' },
    subject: 'Invitation: Q4 planning sync',
    text: 'You are invited to the Q4 planning sync on Monday, 10:30–11:30. We will go through priorities, staffing and the release calendar. Agenda to follow.',
    hoursAgo: 6,
    starred: true,
  },
  {
    account: OUTLOOK,
    from: { name: 'Harbor Fitness', address: 'hello@example.com' },
    subject: 'Booking confirmed: Yoga Flow, Saturday 09:00',
    text: 'Your spot in Yoga Flow on Saturday at 09:00 is confirmed. Please arrive ten minutes early. You can cancel free of charge up to 12 hours before the class.',
    hoursAgo: 7,
    read: true,
  },
  {
    account: CAMPUS,
    from: { name: 'IT Service Desk', address: 'it-help@example.org' },
    subject: SUBJECTS.maintenance,
    text: 'Mail and calendar services will be unavailable on Saturday from 22:00 to 02:00 while we upgrade the servers. Messages sent to you during this time will be delivered afterwards.',
    hoursAgo: 8,
  },
  {
    account: PERSONAL,
    from: { name: 'Skyline Air', address: 'reservations@example.net' },
    folder: 'travel',
    subject: SUBJECTS.itinerary,
    text: 'Your booking is confirmed. Flight SK 218 departs Lisbon at 07:45 and arrives in Berlin at 12:05. Online check-in opens 24 hours before departure.',
    hoursAgo: 9,
    read: true,
    starred: true,
    attachments: [['itinerary.pdf', 'application/pdf', 134_000]],
  },
  {
    account: YAHOO,
    from: { name: 'Entrega Expressa', address: 'notice@example.net' },
    subject: 'Sua encomenda chegou ao ponto de retirada',
    text: 'Sua encomenda chegou ao ponto de retirada da portaria leste. Código de retirada 6-2-1035; retire em até 3 dias. Horário de funcionamento: 08:00–21:00.',
    hoursAgo: 11,
    read: true,
  },
  {
    account: WORK,
    from: { name: 'Priscilla Hart', address: 'priscilla.hart@example.com' },
    subject: SUBJECTS.roadmap,
    html: true,
    text: `Hello Alex,

Thank you for joining the planning call yesterday. Below is a short summary of what we agreed, and the three decisions we still need from your side before the roadmap is final.

What we agreed
  • The beta ships in the first week of December.
  • We keep the current pricing until the end of the year.
  • Support hours stay the same, but we add a Saturday on-call rotation.

What we need from you
  1. Confirm the list of languages for the launch.
  2. Choose which of the two onboarding flows to keep.
  3. Tell us who will own the migration guide.

If you can reply by Friday, we can still include everything in the next planning round. Please let me know if anything above looks wrong.

Best regards,
Priscilla`,
    translatedSubject: 'Roteiro trimestral: precisamos da sua confirmação',
    hoursAgo: 0.2,
  },
  {
    account: PERSONAL,
    from: { name: '田中 ゆき', address: 'tanaka.yuki@example.org' },
    subject: SUBJECTS.tanaka,
    html: true,
    text: `アレックスさん

お世話になっております。来週の打ち合わせについて、日程のご相談です。

火曜日の午後三時、または水曜日の午前十時はいかがでしょうか。場所は駅前のカフェを予定しています。資料は前日までにメールでお送りしますので、事前にご確認いただけると助かります。

ご都合が悪い場合は、遠慮なくお知らせください。別の日程をすぐに調整します。

どうぞよろしくお願いいたします。

田中`,
    translatedSubject: 'Regarding next week\'s meeting',
    hoursAgo: 0.8,
  },
  {
    account: STUDIO,
    from: { name: 'Lena Fischer', address: 'lena.fischer@example.net' },
    subject: 'Ihre Bestellung wurde versendet',
    html: true,
    text: `Hallo Alex,

wir freuen uns, Ihnen mitzuteilen, dass Ihre Bestellung heute versendet wurde. Die Lieferung ist für Donnerstag geplant und wird von einem unserer Partner zugestellt.

Die Sendungsverfolgung finden Sie in Ihrem Kundenkonto. Wenn Sie nicht zu Hause sind, wird das Paket bei Ihrem Nachbarn abgegeben oder in einer Filiale hinterlegt.

Vielen Dank für Ihr Vertrauen und einen schönen Tag noch.

Lena Fischer`,
    translatedSubject: 'Your order has been shipped',
    hoursAgo: 3.2,
  },
  {
    account: WORK,
    from: { name: 'Chen Siyuan', address: 'chen.siyuan@example.com' },
    subject: 'Aviso de remarcação da reunião de revisão da próxima semana',
    text: 'Olá a todos, a reunião de revisão marcada para terça-feira foi remarcada para quarta-feira às 15:00, no mesmo local. Leiam os materiais de revisão com antecedência e, se tiverem dúvidas, respondam a este e-mail.',
    hoursAgo: 14,
  },
  {
    account: CAMPUS,
    from: { name: 'Prof. Helen Brooks', address: 'helen.brooks@example.org' },
    subject: 'Seminar slides for Thursday',
    text: 'Dear all, the slides for Thursday are attached. Please read sections 2 and 3 before we meet; we will spend most of the hour on the open questions at the end.',
    hoursAgo: 16,
    read: true,
    starred: true,
    attachments: [['seminar-week-9.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 3_600_000]],
  },
  {
    account: STUDIO,
    from: { name: 'The Weekly Byte', address: 'newsletter@example.net' },
    subject: 'The Weekly Byte #128: Local-first software, one year on',
    text: 'This week: what changed for local-first apps over the past year, a short guide to sync conflicts, and five tools worth a look.',
    hoursAgo: 20,
    read: true,
    unsubscribe: {
      webUrl: 'https://example.net/newsletter/unsubscribe?list=weekly-byte',
      mailtoUrl: 'mailto:unsubscribe@example.net?subject=unsubscribe',
    },
  },
  {
    account: PERSONAL,
    from: { name: 'Yuki Tanaka', address: 'yuki.tanaka@example.org' },
    subject: 'Weekend hike?',
    text: 'The forecast looks good for Saturday. I was thinking of the ridge trail, about four hours round trip. Want to join? We could meet at 08:30.',
    hoursAgo: 26,
  },
  {
    account: WORK,
    from: { name: 'Hassan Ali', address: 'hassan.ali@example.com' },
    folder: 'projects/atlas',
    subject: 'Re: Contract renewal — a few edits',
    text: 'Thanks for the draft. I marked three small edits in the attached copy, mostly around the notice period. Happy to talk it through tomorrow.',
    hoursAgo: 30,
    read: true,
    attachments: [['renewal-edits.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 58_000]],
  },
  {
    account: OUTLOOK,
    from: { name: 'Marco Bianchi', address: 'marco.bianchi@example.net' },
    subject: 'Long time no see — coffee next week?',
    text: "I'm in town from Tuesday to Friday for a conference. Any chance you're free for a coffee one of those mornings? It's been far too long.",
    hoursAgo: 33,
  },
  {
    account: STUDIO,
    from: { name: 'Priya Nair', address: 'priya.nair@example.net' },
    subject: 'Logo exploration, round 2',
    text: 'Here are the second round of marks. Version C is my favourite: it holds up at small sizes. Let me know which direction to refine.',
    hoursAgo: 38,
    attachments: [['logo-round-2.png', 'image/png', 820_000]],
  },
  {
    account: SCHOOL,
    from: { name: 'Energia da Cidade', address: 'bill@example.net' },
    subject: 'Sua fatura de energia de outubro',
    text: 'Prezado cliente: seu consumo de energia em outubro foi de 186 kWh, com valor a pagar de R$ 98,40 e vencimento em 20 de novembro. A nota fiscal eletrônica segue em anexo.',
    hoursAgo: 40,
    read: true,
    attachments: [['nota-fiscal-202610.pdf', 'application/pdf', 72_000]],
  },
  {
    account: PERSONAL,
    from: { name: 'Li Mei', address: 'li.mei@example.org' },
    subject: 'Local do jantar de fim de semana',
    text: 'O jantar de sábado à noite será no restaurante novo do centro histórico; nos vemos às seis e meia. Lembre-se de reservar com antecedência: já perguntei e eles seguram a mesa até as sete.',
    hoursAgo: 45,
    read: true,
  },
  {
    account: ICLOUD,
    from: { name: 'Cloud Storage', address: 'billing@example.net' },
    subject: 'Your storage plan renews on December 2',
    text: 'Your 200 GB plan renews on December 2 for $2.99. No action is needed. You can change or cancel your plan in your account settings.',
    hoursAgo: 50,
    read: true,
  },
  {
    account: WORK,
    from: { name: 'Build Bot', address: 'build-bot@example.com' },
    subject: SUBJECTS.buildFailed,
    text: 'Build #479 on branch feature/search failed after 4 min 40 s.\n\n2 tests failed: search_index_rebuild, search_cursor_paging.',
    hoursAgo: 52,
    read: true,
  },
  {
    account: STUDIO,
    from: { name: 'Acme Billing', address: 'billing@example.net' },
    subject: 'Payment received — thank you',
    text: 'We received your payment of 120.00 for the Studio plan. A receipt is available in your account.',
    hoursAgo: 60,
    read: true,
  },
  {
    account: PERSONAL,
    from: { name: 'City Library', address: 'library@example.org' },
    subject: 'Reminder: 2 items due Friday',
    text: 'Two items on your card are due this Friday. You can renew them online unless another reader has placed a hold.',
    hoursAgo: 72,
    read: true,
  },
  {
    account: WORK,
    from: { name: 'Tom Becker', address: 'tom.becker@example.com' },
    subject: "Notes from Tuesday's retro",
    text: 'Short summary of the retro: keep the weekly demo, shorten stand-ups to ten minutes, and write down release decisions in one place.',
    hoursAgo: 80,
    read: true,
    starred: true,
  },
  {
    account: STUDIO,
    from: { name: 'Elena Rossi', address: 'elena.rossi@example.net' },
    subject: 'Photos from the offsite',
    text: 'The photos from last week are in the shared album. I picked the best twenty; the rest are in the archive folder.',
    hoursAgo: 90,
    read: true,
  },
  {
    account: PERSONAL,
    from: { name: 'Example Accounts', address: 'login@example.org' },
    subject: 'Your UnificaMail verification code',
    text: 'Hello Alex,\n\nYour verification code is: 001234\n\nUse this code to sign in. This is a synthetic preview message.',
    verificationCode: '001234',
    hoursAgo: 0.03,
  },
]

/** The AI draft the first saved chat points to. */
const REPLY_DRAFT = {
  account: YAHOO,
  source: SUBJECTS.badminton,
  to: { name: 'Wang Lei', address: 'wang.lei@example.com' },
  subject: `Re: ${SUBJECTS.badminton}`,
  text: 'Combinado, sábado às dez na quadra 3, eu levo a raquete. Se precisar que eu leve uma extra, é só me avisar antes.',
}

type ChatRefs = {
  /** Id of the showcase email with this subject. */
  email: (subject: string) => string | null
  /** The AI draft in `REPLY_DRAFT`, made on first use. */
  draft: () => { id: string; subject: string } | null
}

/** Saved chats for the assistant history: they lean on the emails above so the cards open real messages. */
function chats(ptBr: boolean, refs: ChatRefs): SeedChat[] {
  const card = (label: string, subject: string) => {
    const id = refs.email(subject)
    return id ? `[${label}](unificamail://email/${id})` : label
  }
  const ids = (...subjects: string[]) => subjects.map(refs.email).filter((id): id is string => id !== null)
  const tool = (callId: string, name: string, summary: ChatTurnTool['summary'], textOffset = 0): ChatTurnTool =>
    ({ callId, name, status: 'done', summary, textOffset })
  const draft = refs.draft()

  const triageAsk = ptBr ? 'Quais e-mails de todas as minhas contas precisam de resposta hoje?' : 'Which emails across my accounts need a reply today?'
  const triageReply = ptBr
    ? `Olhei os e-mails não lidos de hoje nas 8 contas. Quatro mensagens aguardam você:

1. **Decisões do roteiro** (Work · Microsoft 365) — Priscilla precisa de três respostas até sexta-feira: idiomas do lançamento, qual fluxo de integração manter e quem será responsável pelo guia de migração.
   ${card('Quarterly roadmap: what we need from you', SUBJECTS.roadmap)}
2. **Comentários sobre a tese** (School) — a Profa. Zhang pediu três ajustes no capítulo 3, com prazo até a próxima quarta-feira.
   ${card('Comentários sobre o capítulo 3 da tese', SUBJECTS.thesis)}
3. **Horário da reunião da próxima semana** (Gmail) — Tanaka sugere terça-feira às 15:00 ou quarta-feira às 10:00. A mensagem está em japonês.
   ${card('来週の打ち合わせについて', SUBJECTS.tanaka)}
4. **Badminton no sábado** (Yahoo) — Wang Lei está esperando você confirmar o número de pessoas.
   ${card('Badminton no sábado, quadra reservada', SUBJECTS.badminton)}

Além disso, a conta University terá manutenção do servidor no sábado, das 22:00 às 02:00. Não precisa responder, mas nenhum e-mail novo chegará nesse período.`
    : `I looked at today's unread mail in all 8 accounts. Four messages are waiting on you:

1. **Roadmap decisions** (Work · Microsoft 365) — Priscilla needs three answers by Friday: launch languages, which onboarding flow to keep, and who owns the migration guide.
   ${card('Quarterly roadmap: what we need from you', SUBJECTS.roadmap)}
2. **Thesis feedback** (School) — three changes to chapter 3, due next Wednesday.
   ${card('Comentários sobre o capítulo 3 da tese', SUBJECTS.thesis)}
3. **Meeting time next week** (Gmail) — Tanaka suggests Tuesday 15:00 or Wednesday 10:00. The message is in Japanese.
   ${card('来週の打ち合わせについて', SUBJECTS.tanaka)}
4. **Saturday badminton** (Yahoo) — Wang Lei is waiting to confirm numbers.
   ${card('Badminton no sábado, quadra reservada', SUBJECTS.badminton)}

Also: the University account has server maintenance on Saturday from 22:00 to 02:00. No reply needed, but no new mail will arrive during that window.`
  const draftAsk = ptBr ? 'Responda primeiro ao Wang Lei: sábado dá certo, eu levo a raquete.' : "Reply to Wang Lei first: Saturday works, I'll bring my racket."
  const draftReply = ptBr
    ? 'Aqui está o rascunho, da sua conta Yahoo. Abra para editar ou enviar:'
    : "Here's the draft, from your Yahoo account. Open it to edit or send:"

  const archiveAsk = ptBr ? 'Arquive as notificações de build que já li' : 'Archive the build notifications I have already read'
  const archiveReply = ptBr
    ? 'Encontrei 2 notificações de build já lidas, ambas na conta Work, e as arquivei. Se precisar, elas estão em Arquivados.'
    : 'Found 2 read build notifications, both in the Work account, and archived them. They are in Archive if you need them.'

  const tripAsk = ptBr ? 'A que horas sai meu voo para Berlim?' : 'When does my flight to Berlin leave?'
  const tripReply = ptBr
    ? `Em 14 de novembro, voo SK 218. Ele sai de Lisboa às **07:45** e chega a Berlim às 12:05. O check-in on-line abre 24 horas antes da partida.

${card('Your itinerary: Lisbon → Berlin, November 14', SUBJECTS.itinerary)}`
    : `November 14, flight SK 218. It leaves Lisbon at **07:45** and lands in Berlin at 12:05. Online check-in opens 24 hours before departure.

${card('Your itinerary: Lisbon → Berlin, November 14', SUBJECTS.itinerary)}`

  const photoAsk = ptBr ? 'Quem mandou as fotos do aniversário da vovó?' : "Who sent the photos from Grandma's birthday?"
  const photoReply = ptBr
    ? `A Emma enviou para o seu endereço do iCloud, com duas fotos anexadas. Ela gostaria que você imprimisse a foto de todos na varanda para a vovó.

${card("Photos from Grandma's birthday", SUBJECTS.photos)}`
    : `Emma sent them to your iCloud address, with two photos attached. She'd like you to print the one of everyone on the porch for Grandma.

${card("Photos from Grandma's birthday", SUBJECTS.photos)}`

  return [
    {
      minutesAgo: 18,
      turns: [
        {
          user: triageAsk,
          text: triageReply,
          tools: [tool('call-1', 'mail_search', { type: 'found', count: 11 }), tool('call-2', 'mail_read', { type: 'read', emailIds: ids(SUBJECTS.roadmap, SUBJECTS.thesis, SUBJECTS.tanaka, SUBJECTS.badminton) })],
          reasoning: [
            {
              text: ptBr
                ? 'O usuário quer os e-mails de hoje que precisam de resposta, em todas as contas. Primeiro buscar os não lidos de hoje e depois ler cada um para ver se aguarda resposta.'
                : 'The user wants today\'s mail that needs a reply, across every account. Search today\'s unread first, then read each one to see whether it is waiting on an answer.',
              durationMs: 3800, textOffset: 0, toolsBefore: 0,
            },
            {
              text: ptBr
                ? 'Quatro dos onze esperam resposta claramente. O roteiro tem prazo na sexta-feira, então vem primeiro; o aviso de manutenção não precisa de resposta, mas vale mencionar.'
                : 'Four of the eleven clearly expect an answer. The roadmap has a Friday deadline, so it goes first; the maintenance notice needs no reply but is worth a mention.',
              durationMs: 1600, textOffset: 0, toolsBefore: 2,
            },
          ],
        },
        {
          user: draftAsk,
          text: draftReply,
          tools: draft ? [tool('call-3', 'draft_reply', { type: 'draft', draftId: draft.id, subject: draft.subject }, draftReply.length)] : [],
        },
      ],
    },
    {
      minutesAgo: 60 * 3,
      turns: [{
        user: archiveAsk,
        text: archiveReply,
        tools: [
          tool('call-1', 'mail_search', { type: 'found', count: 2 }),
          tool('call-2', 'mail_archive', { type: 'changed', count: 2, emailIds: ids(SUBJECTS.buildPassed, SUBJECTS.buildFailed), undo: null }),
        ],
        confirmations: [{ callId: 'call-2', tool: 'mail_archive', action: 'organize', outcome: 'approved', textOffset: 0 }],
      }],
    },
    {
      minutesAgo: 60 * 22,
      turns: [{ user: tripAsk, text: tripReply, tools: [tool('call-1', 'mail_search', { type: 'found', count: 1 })] }],
    },
    {
      minutesAgo: 60 * 46,
      turns: [{ user: photoAsk, text: photoReply, tools: [tool('call-1', 'mail_search', { type: 'found', count: 1 })] }],
    },
  ]
}

export const SHOWCASE_DATASET = {
  accounts,
  seeds,
  customFolders,
  me: ME,
  replyDraft: REPLY_DRAFT,
  chats,
}
