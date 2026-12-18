import { describe, expect, it } from 'vitest'
import { changeDraft, changeDraftServer, draftServer, draftToConnection, draftToRoute, initialDraft } from './account-draft'
import { exampleAccount } from './test-fixtures'
import { GMAIL_PROVIDER, ICLOUD_PROVIDER, YAHOO_PROVIDER, YANDEX_PROVIDER, type MailProvider } from './providers'
import { UnificaMailClientError } from '@/lib/unificamail-client'

/** Synthetic presets that exercise the generic per-domain and pinned-endpoint mechanisms. */
const preset = (domain: string) => ({
  imap: { host: `imap.${domain}`, port: 993, tls: 'implicit' as const },
  smtp: { host: `smtp.${domain}`, port: 465, tls: 'implicit' as const },
})
const REGIONAL_PROVIDER: MailProvider = {
  ...YAHOO_PROVIDER,
  id: 'regional-test',
  preset: {
    domains: ['one.example', 'two.example'], ...preset('one.example'),
    serversByDomain: { 'one.example': preset('one.example'), 'two.example': preset('two.example') },
  },
}
const FIXED_A_PROVIDER: MailProvider = { ...YAHOO_PROVIDER, id: 'fixed-a-test', preset: { domains: 'organization', fixedEndpoint: true, ...preset('fixed-a.example') } }
const FIXED_B_PROVIDER: MailProvider = { ...YAHOO_PROVIDER, id: 'fixed-b-test', preset: { domains: 'organization', fixedEndpoint: true, ...preset('fixed-b.example') } }

describe('login username defaults', () => {
  it.each([
    ['', '', 'me@example.com', 'me@example.com'],
    [' \t ', '  ', 'me@example.com', 'me@example.com'],
    ['\uFEFF', '\u0085', 'me@example.com', 'me@example.com'],
    [' \t\u0085\uFEFF\u3000', '\uFEFF\u0085 ', 'me@example.com', 'me@example.com'],
    [' ReceiveUser ', '', 'ReceiveUser', 'me@example.com'],
    ['', ' SendUser ', 'me@example.com', 'SendUser'],
    [' ReceiveUser ', ' SendUser ', 'ReceiveUser', 'SendUser'],
    ['\uFEFFReceiveUser\uFEFF', '\u0085SendUser\u0085', 'ReceiveUser', 'SendUser'],
    [' \u0085\uFEFFReceiveUser\uFEFF\u0085 ', '\uFEFF\u0085 SendUser \u0085\uFEFF', 'ReceiveUser', 'SendUser'],
  ])('resolves IMAP %j and SMTP %j independently', (imapUsername, smtpUsername, expectedImap, expectedSmtp) => {
    const draft = initialDraft(null)
    draft.emailAddress = ' me@example.com '
    draft.imap = { ...draft.imap, host: 'imap.example.com', username: imapUsername }
    draft.smtp = { ...draft.smtp, host: 'smtp.example.com', username: smtpUsername }
    draft.sharedPassword.value = 'synthetic-secret'
    const connection = draftToConnection(draft, null)
    expect(connection).toMatchObject({ emailAddress: 'me@example.com', imap: { username: expectedImap }, smtp: { username: expectedSmtp } })
    expect(draft.imap.username).toBe(imapUsername)
    expect(draft.smtp.username).toBe(smtpUsername)
  })

  it('preserves saved usernames when the email changes and resolves only a cleared field', () => {
    const account = exampleAccount()
    const draft = initialDraft(account)
    draft.emailAddress = 'changed@example.com'
    expect(draftToConnection(draft, account)).toMatchObject({ imap: { username: account.imap.username }, smtp: { username: account.smtp.username } })
    draft.imap.username = ''
    expect(draftToConnection(draft, account)).toMatchObject({ imap: { username: 'changed@example.com' }, smtp: { username: account.smtp.username } })
  })

  it('retains keep actions when a cleared username resolves to the saved identity', () => {
    const account = exampleAccount()
    account.imap.username = account.emailAddress
    account.smtp.username = account.emailAddress
    const draft = initialDraft(account)
    draft.imap.username = ''
    draft.smtp.username = ''
    expect(draftToConnection(draft, account)).toMatchObject({
      imap: { username: account.emailAddress }, smtp: { username: account.emailAddress },
      authentication: { kind: 'password', mode: 'shared', password: { action: 'keep' } },
    })
  })
})

describe('new provider address and server boundaries', () => {
  const credential = '  synthetic-secret  '
  function presetDraft(provider: MailProvider, emailAddress: string) {
    const draft = initialDraft(null, provider)
    return { ...draft, emailAddress, sharedPassword: { replace: true, value: credential } }
  }

  it.each([
    { provider: YAHOO_PROVIDER, address: 'Mailbox@YAHOO.COM', imap: 'imap.mail.yahoo.com', smtp: 'smtp.mail.yahoo.com' },
    { provider: YAHOO_PROVIDER, address: 'user@YMAIL.COM', imap: 'imap.mail.yahoo.com', smtp: 'smtp.mail.yahoo.com' },
    { provider: YAHOO_PROVIDER, address: 'user@rocketmail.com', imap: 'imap.mail.yahoo.com', smtp: 'smtp.mail.yahoo.com' },
    { provider: YAHOO_PROVIDER, address: 'user@myyahoo.com', imap: 'imap.mail.yahoo.com', smtp: 'smtp.mail.yahoo.com' },
    { provider: YAHOO_PROVIDER, address: 'user@yahoo.co.uk', imap: 'imap.mail.yahoo.com', smtp: 'smtp.mail.yahoo.com' },
    { provider: YAHOO_PROVIDER, address: 'user@yahoo.com.tw', imap: 'imap.mail.yahoo.com', smtp: 'smtp.mail.yahoo.com' },
    { provider: YAHOO_PROVIDER, address: 'user@yahoo.fr', imap: 'imap.mail.yahoo.com', smtp: 'smtp.mail.yahoo.com' },
    { provider: YANDEX_PROVIDER, address: 'Mailbox@YANDEX.COM', imap: 'imap.yandex.com', smtp: 'smtp.yandex.com' },
    { provider: YANDEX_PROVIDER, address: 'user@yandex.ru', imap: 'imap.yandex.com', smtp: 'smtp.yandex.com' },
    { provider: YANDEX_PROVIDER, address: 'user@ya.ru', imap: 'imap.yandex.com', smtp: 'smtp.yandex.com' },
    { provider: YANDEX_PROVIDER, address: 'Team.Member+Ops@Mail.Example.COM', imap: 'imap.yandex.com', smtp: 'smtp.yandex.com' },
  ])('resolves $address for $provider.id without rewriting the login or credential', ({ provider, address, imap, smtp }) => {
    const draft = presetDraft(provider, ` ${address} `)
    expect(draftToConnection(draft, null, provider)).toMatchObject({
      emailAddress: address, providerId: provider.id,
      imap: { host: imap, port: 993, tls: 'implicit', username: address },
      smtp: { host: smtp, port: 465, tls: 'implicit', username: address },
      authentication: { kind: 'password', mode: 'shared', password: { action: 'replace', value: credential } },
    })
  })

  it.each(['yahoo.co.jp', 'yahoo.jp', 'ymail.ne.jp'])('explicitly rejects Yahoo! JAPAN domain %s with dedicated guidance', (domain) => {
    expect(() => draftToConnection(presetDraft(YAHOO_PROVIDER, `me@${domain}`), null, YAHOO_PROVIDER)).toThrow(
      expect.objectContaining({
        failure: expect.objectContaining({
          code: 'validation',
          field: 'emailAddress',
          message: expect.stringContaining('Yahoo! JAPAN'),
        }),
      }),
    )
  })

  it.each(['sub.yahoo.com', 'yahoo.evil.com', 'yahoo.com.example.com', 'yahoo.com.jp', 'evil-yahoo.com', 'yahoo.com.', 'att.net', 'example.com'])('rejects the out-of-scope Yahoo domain %s', (domain) => {
    expect(() => draftToConnection(presetDraft(YAHOO_PROVIDER, `me@${domain}`), null, YAHOO_PROVIDER)).toThrow(
      expect.objectContaining({ failure: expect.objectContaining({ code: 'validation', field: 'emailAddress' }) }),
    )
  })

  it('allows overriding regional hosts on Yandex Mail', () => {
    let draft = presetDraft(YANDEX_PROVIDER, 'member@yandex.com')
    draft = changeDraftServer(draft, 'imap', 'host', 'imap.ya.ru')
    draft = changeDraftServer(draft, 'smtp', 'host', 'smtp.ya.ru')
    expect(draftToConnection(draft, null, YANDEX_PROVIDER)).toMatchObject({
      providerId: 'yandex',
      imap: { host: 'imap.ya.ru', port: 993, tls: 'implicit', username: 'member@yandex.com' },
      smtp: { host: 'smtp.ya.ru', port: 465, tls: 'implicit', username: 'member@yandex.com' },
    })
  })

  describe.each([YANDEX_PROVIDER, FIXED_A_PROVIDER])('$id organization addresses', (provider) => {
    it.each(['me@-company.com', 'me@company-.com', 'me@company..com', 'me@company.com/path', 'me@company.com:443', 'me@example.test@company.com', 'me\u0085@company.com', `me@${'a'.repeat(64)}.com`])('rejects a malformed address: %s', (address) => {
      expect(() => draftToConnection(presetDraft(provider, address), null, provider)).toThrow(
        expect.objectContaining({ failure: expect.objectContaining({ code: 'validation', field: 'emailAddress' }) }),
      )
    })

    it.each(['Mailbox+deliveries@team.company.example', 'membro+grupo@team.company.example', 'Mailbox@team.company.example.'])('preserves the login %s and leaves mailbox eligibility to the provider', (address) => {
      expect(draftToConnection(presetDraft(provider, address), null, provider)).toMatchObject({
        emailAddress: address, imap: { username: address }, smtp: { username: address },
      })
    })
  })

  it('keeps explicit per-domain edits per field even when an override equals the primary default', () => {
    let draft = presetDraft(REGIONAL_PROVIDER, 'me@two.example')
    draft = changeDraftServer(draft, 'imap', 'host', 'imap.one.example')
    draft = changeDraftServer(draft, 'smtp', 'port', '587')
    draft = changeDraftServer(draft, 'smtp', 'tls', 'startTls')
    draft = changeDraftServer(draft, 'smtp', 'username', 'SendUser')
    for (const [address, smtpHost] of [['me@ONE.EXAMPLE', 'smtp.one.example'], ['me@TWO.EXAMPLE', 'smtp.two.example']]) {
      draft = changeDraft(draft, 'emailAddress', address)
      expect(draftServer(draft, 'smtp', REGIONAL_PROVIDER)).toMatchObject({ host: smtpHost, port: '587', tls: 'startTls' })
      expect(draftToConnection(draft, null, REGIONAL_PROVIDER)).toMatchObject({
        imap: { host: 'imap.one.example', port: 993, tls: 'implicit', username: address },
        smtp: { host: smtpHost, port: 587, tls: 'startTls', username: 'SendUser' },
      })
    }
  })

  it.each([
    { provider: FIXED_A_PROVIDER, domain: 'fixed-a.example', other: 'fixed-b.example' },
    { provider: FIXED_B_PROVIDER, domain: 'fixed-b.example', other: 'fixed-a.example' },
  ])('pins new $provider.id accounts even when the draft contains the other region’s servers', ({ provider, domain, other }) => {
    const draft = presetDraft(provider, 'me@team.example.com')
    draft.imap = { ...draft.imap, host: `imap.${other}`, port: '143', tls: 'startTls' }
    draft.smtp = { ...draft.smtp, host: `smtp.${other}`, port: '587', tls: 'startTls' }
    const routed = { ...draft, routeKind: 'custom' as const, proxyHost: 'proxy.example.com', proxyPort: '8118' }
    expect(draftToConnection(routed, null, provider)).toMatchObject({
      providerId: provider.id, imap: { host: `imap.${domain}`, port: 993, tls: 'implicit' },
      smtp: { host: `smtp.${domain}`, port: 465, tls: 'implicit' },
      route: { kind: 'custom', host: 'proxy.example.com', port: 8118 },
    })
    expect(draftToConnection(routed, null)).toMatchObject({
      providerId: null, imap: { host: `imap.${other}`, port: 143, tls: 'startTls' }, smtp: { host: `smtp.${other}`, port: 587, tls: 'startTls' },
    })
  })

  it.each([
    { provider: REGIONAL_PROVIDER, savedDomain: 'example.com' },
    { provider: FIXED_A_PROVIDER, savedDomain: 'fixed-b.example' },
    { provider: FIXED_B_PROVIDER, savedDomain: 'fixed-a.example' },
  ])('preserves saved $provider.id endpoints at $savedDomain and credentials when editing the address', ({ provider, savedDomain }) => {
    const account = exampleAccount({
      providerId: provider.id, emailAddress: 'member@team.example.com',
      imap: { host: `imap.${savedDomain}`, port: 1993, tls: 'implicit', username: 'saved-in' },
      smtp: { host: `smtp.${savedDomain}`, port: 587, tls: 'startTls', username: 'saved-out' },
    })
    const draft = changeDraft(initialDraft(account, provider), 'emailAddress', 'edited@elsewhere.example')
    expect(draftToConnection(draft, account, provider)).toMatchObject({
      providerId: provider.id, emailAddress: 'edited@elsewhere.example', imap: account.imap, smtp: account.smtp,
      authentication: { kind: 'password', mode: 'shared', password: { action: 'keep' } },
    })
  })
})

describe('iCloud provider domain and credential boundaries', () => {
  it.each(['sub.icloud.com', 'icloud.com.evil', 'evilicloud.com', 'sub.me.com', 'me.com.evil', 'sub.mac.com', 'mac.com.evil', 'example.com'])('rejects %s before submitting a credential', (domain) => {
    const draft = initialDraft(null, ICLOUD_PROVIDER)
    draft.emailAddress = `synthetic@${domain}`
    draft.sharedPassword.value = 'abcd-efgh-ijkl-mnop'
    expect(() => draftToConnection(draft, null, ICLOUD_PROVIDER)).toThrow(UnificaMailClientError)
  })

  it('keeps independently entered IMAP and SMTP identities and an unchanged shared app password', () => {
    const draft = initialDraft(null, ICLOUD_PROVIDER)
    draft.emailAddress = 'Synthetic@ME.COM'
    draft.imap.username = ' Synthetic '
    draft.smtp.username = ' synthetic@icloud.com '
    draft.sharedPassword.value = ' abcd-efgh-ijkl-mnop '
    expect(draftToConnection(draft, null, ICLOUD_PROVIDER)).toMatchObject({
      providerId: 'icloud', emailAddress: 'Synthetic@ME.COM',
      imap: { username: 'Synthetic' }, smtp: { username: 'synthetic@icloud.com' },
      authentication: { kind: 'password', mode: 'shared', password: { action: 'replace', value: ' abcd-efgh-ijkl-mnop ' } },
    })
  })
})

describe('Gmail provider domain and credential boundaries', () => {
  it.each(['me@-company.com', 'me@company-.com', 'me@company..com', 'me@company.com/path', 'me@company.com:443', 'me@example.test@company.com', 'me\u0085@company.com', `me@${'a'.repeat(64)}.com`])('rejects malformed address %s before submitting a credential', (address) => {
    const draft = initialDraft(null, GMAIL_PROVIDER)
    draft.emailAddress = address
    draft.sharedPassword.value = 'abcdefghijklmnop'
    try {
      draftToConnection(draft, null, GMAIL_PROVIDER)
      expect.fail('Malformed Gmail address was accepted')
    } catch (cause) {
      expect(cause).toBeInstanceOf(UnificaMailClientError)
      expect((cause as UnificaMailClientError).failure).toMatchObject({ code: 'validation', field: 'emailAddress' })
    }
  })

  it.each(['Synthetic@GMAIL.com', 'synthetic@googlemail.com', 'Team.Member+Ops@workspace.example'])('fills full-address logins for %s and keeps the app password as entered', (emailAddress) => {
    const draft = initialDraft(null, GMAIL_PROVIDER)
    draft.emailAddress = emailAddress
    draft.sharedPassword.value = 'abcd efgh ijkl mnop'
    expect(draftToConnection(draft, null, GMAIL_PROVIDER)).toMatchObject({
      providerId: 'gmail', emailAddress,
      imap: { host: 'imap.gmail.com', port: 993, tls: 'implicit', username: emailAddress },
      smtp: { host: 'smtp.gmail.com', port: 465, tls: 'implicit', username: emailAddress },
      authentication: { kind: 'password', mode: 'shared', password: { action: 'replace', value: 'abcd efgh ijkl mnop' } },
    })
  })

  it('preserves explicit SMTP port and STARTTLS overrides for a new Gmail Workspace account', () => {
    let draft = initialDraft(null, GMAIL_PROVIDER)
    draft.emailAddress = 'member@workspace.example'
    draft.sharedPassword.value = 'abcdefghijklmnop'
    draft = changeDraftServer(draft, 'smtp', 'port', '587')
    draft = changeDraftServer(draft, 'smtp', 'tls', 'startTls')
    expect(draftServer(draft, 'smtp', GMAIL_PROVIDER)).toMatchObject({ host: 'smtp.gmail.com', port: '587', tls: 'startTls' })
    expect(draftToConnection(draft, null, GMAIL_PROVIDER)).toMatchObject({
      providerId: 'gmail', emailAddress: 'member@workspace.example',
      imap: { host: 'imap.gmail.com', port: 993, tls: 'implicit', username: 'member@workspace.example' },
      smtp: { host: 'smtp.gmail.com', port: 587, tls: 'startTls', username: 'member@workspace.example' },
    })
  })
})

describe('network route input boundary', () => {
  it.each(['socks5', 'httpConnect'] as const)('keeps %s route and proxy DNS explicit while replacing a proxy password', (proxyKind) => {
    const account = exampleAccount()
    const draft = initialDraft(account)
    Object.assign(draft, { routeKind: 'custom', proxyKind, proxyHost: 'proxy.example.com', proxyPort: '8080', proxyAuth: true, proxyUsername: 'proxy-user', proxyPassword: { replace: true, value: 'synthetic-proxy-secret' } })
    expect(draftToConnection(draft, account).route).toEqual({ kind: 'custom', proxyKind, host: 'proxy.example.com', port: 8080, dns: 'proxy', imageProxyDns: false, confirmImageProxyDns: false, authentication: { username: 'proxy-user', password: { action: 'replace', value: 'synthetic-proxy-secret' } } })
  })

  it('refuses userinfo in a proxy endpoint before sending anything to the host', () => {
    const account = exampleAccount()
    const draft = initialDraft(account)
    Object.assign(draft, { routeKind: 'custom', proxyHost: 'user:secret@proxy.example.com' })
    expect(() => draftToConnection(draft, account)).toThrow('Digite um nome de host ou endereço IP sem esquema, caminho, nome de usuário ou senha.')
  })

  it('hydrates configured proxy authentication as keep without a password value', () => {
    const account = exampleAccount({ route: { kind: 'custom', proxyKind: 'httpConnect', host: 'proxy.example.com', port: 8080, dns: 'proxy', imageProxyDns: false, authentication: { username: 'user', passwordConfigured: true, trust: 'trusted' } } })
    const draft = initialDraft(account)
    expect(draft.proxyPassword).toEqual({ replace: false, value: '' })
    expect(draftToConnection(draft, account).route).toMatchObject({ authentication: { username: 'user', password: { action: 'keep' } } })
    draft.routeKind = 'inherit'
    expect(draftToConnection(draft, account).route).toEqual({ kind: 'inherit' })
  })

  it('preserves stored consent but requires a new selection after a proxy identity change', () => {
    const account = exampleAccount({ route: { kind: 'custom', proxyKind: 'socks5', host: 'proxy.example.com', port: 1080, dns: 'proxy', imageProxyDns: true, authentication: null } })
    const saved = initialDraft(account)
    expect(draftToConnection(saved, account).route).toMatchObject({ imageProxyDns: true, confirmImageProxyDns: false })
    let changed = changeDraft(saved, 'proxyHost', 'other.example.com')
    expect(draftToConnection(changed, account).route).toMatchObject({ imageProxyDns: false, confirmImageProxyDns: false })
    changed = changeDraft(changed, 'imageProxyDns', true)
    expect(draftToConnection(changed, account).route).toMatchObject({ imageProxyDns: true, confirmImageProxyDns: true })
    changed = changeDraft(changed, 'proxyPort', '1081')
    expect(draftToConnection(changed, account).route).toMatchObject({ imageProxyDns: false, confirmImageProxyDns: false })
  })
})

describe('sign-in route', () => {
  it('defaults a new account to the application route and needs no address, servers or passwords', () => {
    const draft = initialDraft(null)
    expect(draftToRoute(draft)).toEqual({ kind: 'inherit' })
    expect(draftToRoute({ ...draft, routeKind: 'direct' })).toEqual({ kind: 'direct' })
  })

  it('carries a custom proxy, with its login, into sign-in', () => {
    const draft = { ...initialDraft(null), routeKind: 'custom' as const, proxyKind: 'httpConnect' as const, proxyHost: ' proxy.example.com ', proxyPort: '8080' }
    expect(draftToRoute({ ...draft, proxyHost: 'proxy.example.com' })).toMatchObject({ kind: 'custom', proxyKind: 'httpConnect', host: 'proxy.example.com', port: 8080, dns: 'proxy', authentication: null })
    const withLogin = draftToRoute({ ...draft, proxyHost: 'proxy.example.com', proxyAuth: true, proxyUsername: ' lin ', proxyPassword: { replace: true, value: 'synthetic' } })
    expect(withLogin).toMatchObject({ authentication: { username: 'lin', password: { action: 'replace', value: 'synthetic' } } })
  })

  it('rejects a broken proxy instead of quietly signing in directly', () => {
    const draft = { ...initialDraft(null), routeKind: 'custom' as const, proxyHost: 'proxy.example.com', proxyPort: '8080' }
    for (const broken of [{ proxyHost: '' }, { proxyHost: 'http://proxy.example.com' }, { proxyPort: '0' }, { proxyPort: 'abc' }, { proxyAuth: true, proxyUsername: '' }, { proxyAuth: true, proxyUsername: 'lin', proxyPassword: { replace: true, value: '' } }]) {
      expect(() => draftToRoute({ ...draft, ...broken })).toThrow(UnificaMailClientError)
    }
  })
})
