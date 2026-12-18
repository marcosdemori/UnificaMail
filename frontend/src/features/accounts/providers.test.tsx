import { act, render, screen } from '@/test/render'
import { i18n } from '@/i18n'
import { describe, expect, it } from 'vitest'
import { ProviderBadge, ProviderIcon } from './provider-badge'
import { GMAIL_OAUTH_PROVIDER, filterProviders, GENERIC_PROVIDER, GMAIL_PROVIDER, ICLOUD_PROVIDER, MICROSOFT_PERSONAL_PROVIDER, MICROSOFT_WORK_PROVIDER, POP3_PROVIDER, PROVIDERS, providerOf, YAHOO_PROVIDER, YANDEX_PROVIDER } from './providers'

describe('mail providers', () => {
  it('puts Gmail first, iCloud third and manual setup last in the default provider list', () => {
    expect(PROVIDERS[0]).toBe(GMAIL_OAUTH_PROVIDER)
    expect(PROVIDERS[1]).toBe(GMAIL_PROVIDER)
    expect(PROVIDERS[2]).toBe(ICLOUD_PROVIDER)
    expect(PROVIDERS.at(-1)).toBe(GENERIC_PROVIDER)
  })

  it('lists each new provider once ahead of the manual paths without moving existing presets', () => {
    expect(PROVIDERS.map((provider) => provider.id)).toEqual([
      'gmail-oauth', 'gmail', 'icloud', 'microsoft-personal', 'microsoft-work', 'yahoo', 'yandex', 'exchange-self-hosted', 'pop3', null,
    ])
  })

  it.each(['qq', 'netease163', 'netease126', 'neteaseYeah', '139', 'sina', 'feishu', 'lark', 'aliyun', 'aliyun-qiye'])('labels the removed provider id %s with the generic fallback', (id) => {
    expect(PROVIDERS.map((provider) => provider.id)).not.toContain(id)
    expect(providerOf(id)).toMatchObject({ id, name: id })
    expect(providerOf(id).preset).toBeUndefined()
  })

  it('offers POP3 as its own receive-first entry next to the manual paths', () => {
    expect(POP3_PROVIDER.connectionKind).toBe('pop3')
    expect(POP3_PROVIDER.preset).toBeUndefined()
    expect(POP3_PROVIDER.signIn).toBeUndefined()
    // Receive-only is the default; SMTP is an explicit choice inside its form.
    expect(providerOf('pop3')).toBe(POP3_PROVIDER)
    expect(filterProviders(PROVIDERS, 'POP3')).toEqual([POP3_PROVIDER])
  })

  it.each([
    ['yahoo.com', YAHOO_PROVIDER], ['ymail.com', YAHOO_PROVIDER], ['rocketmail', YAHOO_PROVIDER], ['Yahoo Mail', YAHOO_PROVIDER],
    ['yandex.com', YANDEX_PROVIDER], ['yandex.ru', YANDEX_PROVIDER], ['ya.ru', YANDEX_PROVIDER], ['Yandex 360', YANDEX_PROVIDER],
  ])('finds the preset for %s and resolves its persistent ID', (query, provider) => {
    expect(filterProviders(PROVIDERS, query)).toEqual([provider])
    expect(providerOf(provider.id)).toBe(provider)
  })

  it.each([YAHOO_PROVIDER, YANDEX_PROVIDER])('renders a provider name and decorative icon for $id', (provider) => {
    const { container } = render(<><ProviderIcon provider={provider} /><ProviderBadge providerId={provider.id} /></>)
    expect(screen.getByText(provider.name)).toBeInTheDocument()
    // This assertion also works after a bundled mark replaces the generic icon.
    expect(container.querySelectorAll('svg[aria-hidden], img[aria-hidden]')).toHaveLength(2)
  })

  it.each([
    [YAHOO_PROVIDER, /\/yahoo-mail\.png$/],
    [YANDEX_PROVIDER, /\/yandex-mail\.png$/],
  ] as const)('uses the local $0.id mark without cropping in the picker and badge', (provider, filename) => {
    const { container } = render(<><ProviderIcon provider={provider} /><ProviderBadge providerId={provider.id} /></>)
    const images = container.querySelectorAll('img')
    expect(images).toHaveLength(2)
    for (const image of images) {
      expect(image).toHaveAttribute('src', expect.stringMatching(filename))
      expect(image.getAttribute('src')).not.toMatch(/^https?:/)
      expect(image).toHaveClass('object-contain')
    }
  })

  it('searches the localized descriptions in both languages', async () => {
    const previous = i18n.language
    try {
      await act(async () => { await i18n.changeLanguage('en') })
      expect(YAHOO_PROVIDER.name).toBe('Yahoo Mail')
      expect(YANDEX_PROVIDER.name).toBe('Yandex Mail')
      await act(async () => { await i18n.changeLanguage('pt-BR') })
      expect(YAHOO_PROVIDER.name).toBe('Yahoo Mail')
      expect(YANDEX_PROVIDER.name).toBe('Yandex Mail')
    } finally {
      await act(async () => { await i18n.changeLanguage(previous) })
    }
  })

  it.each([MICROSOFT_PERSONAL_PROVIDER, MICROSOFT_WORK_PROVIDER])('shows the bundled official logo, unaltered, for $id', (provider) => {
    const { container } = render(<><ProviderIcon provider={provider} /><ProviderBadge providerId={provider.id} /></>)
    const images = container.querySelectorAll('img')
    expect(images).toHaveLength(2)
    for (const image of images) {
      expect(image).toHaveAttribute('src', provider.logo)
      expect(image).toHaveClass('object-contain')
      expect(image.getAttribute('src')).not.toMatch(/^https?:/)
    }
    expect(MICROSOFT_PERSONAL_PROVIDER.logo).not.toBe(MICROSOFT_WORK_PROVIDER.logo)
  })

  it('lists the two Microsoft entries right after Gmail and iCloud with their official logos', () => {
    expect(PROVIDERS.slice(3, 5)).toEqual([MICROSOFT_PERSONAL_PROVIDER, MICROSOFT_WORK_PROVIDER])
    expect([MICROSOFT_PERSONAL_PROVIDER.id, MICROSOFT_WORK_PROVIDER.id]).toEqual(['microsoft-personal', 'microsoft-work'])
    for (const provider of [MICROSOFT_PERSONAL_PROVIDER, MICROSOFT_WORK_PROVIDER]) {
      expect(provider.logo).toBeTruthy()
      expect(provider.preset).toBeUndefined()
      expect(provider.setup).toBeUndefined()
      expect(provider.signIn?.help).toContain('IMAP')
    }
  })

  it.each([
    ['outlook', MICROSOFT_PERSONAL_PROVIDER], ['Hotmail', MICROSOFT_PERSONAL_PROVIDER], ['live', MICROSOFT_PERSONAL_PROVIDER], ['msn', MICROSOFT_PERSONAL_PROVIDER],
    ['exchange', MICROSOFT_WORK_PROVIDER], ['office 365', MICROSOFT_WORK_PROVIDER], ['e-mail corporativo', MICROSOFT_WORK_PROVIDER],
  ])('finds the Microsoft entry for %s', (query, provider) => {
    expect(filterProviders(PROVIDERS, query)).toContain(provider)
  })

  it('finds both Microsoft entries by the company name', () => {
    expect(filterProviders(PROVIDERS, 'Microsoft')).toEqual([MICROSOFT_PERSONAL_PROVIDER, MICROSOFT_WORK_PROVIDER])
  })

  it('labels a manually configured account as IMAP/SMTP', () => {
    expect(providerOf(null)).toBe(GENERIC_PROVIDER)
    render(<ProviderBadge providerId={null} />)
    expect(screen.getByText('IMAP/SMTP')).toBeInTheDocument()
  })

  it('still labels a provider this build does not know', () => {
    expect(providerOf('future-mail')).toMatchObject({ id: 'future-mail', name: 'future-mail' })
  })

  it('rounds the Yandex launcher icon while keeping Yahoo transparent rounded corners untouched', () => {
    const { container } = render(<><ProviderIcon provider={YANDEX_PROVIDER} /><ProviderBadge providerId="yandex" /><ProviderIcon provider={YAHOO_PROVIDER} /><ProviderBadge providerId="yahoo" /></>)
    const [yandexIcon, yandexBadge, yahooIcon, yahooBadge] = [...container.querySelectorAll('img')]
    expect(yandexIcon).toHaveClass('rounded-[22.5%]')
    expect(yandexBadge).toHaveClass('rounded-[22.5%]')
    expect(yahooIcon).not.toHaveClass('rounded-[22.5%]')
    expect(yahooBadge).not.toHaveClass('rounded-[22.5%]')
  })

  it.each(['iCloud', 'ICLOUD.COM', 'ME.COM', 'MAC.COM', 'Apple', 'iCloud Mail'])('finds the iCloud entry for %s', (query) => {
    expect(filterProviders(PROVIDERS, query)).toEqual([ICLOUD_PROVIDER])
    expect(providerOf('icloud')).toBe(ICLOUD_PROVIDER)
  })

  it('uses the iCloud TLS endpoints and a bundled official Mail mark', () => {
    expect(ICLOUD_PROVIDER.preset).toEqual({
      domains: ['icloud.com', 'me.com', 'mac.com'],
      imap: { host: 'imap.mail.me.com', port: 993, tls: 'implicit' },
      smtp: { host: 'smtp.mail.me.com', port: 587, tls: 'startTls' },
    })
    const { container } = render(<><ProviderIcon provider={ICLOUD_PROVIDER} /><ProviderBadge providerId="icloud" /></>)
    const images = container.querySelectorAll('img')
    expect(images).toHaveLength(2)
    for (const image of images) {
      expect(image).toHaveAttribute('src', ICLOUD_PROVIDER.logo)
      expect(image).toHaveClass('object-contain')
      expect(image.getAttribute('src')).not.toMatch(/^https?:/)
    }
    expect(container.querySelector('svg')).toBeNull()
    expect(screen.getByText('iCloud Mail')).toBeInTheDocument()
  })

  it.each(['Gmail', 'GMAIL.COM', 'googlemail.com', 'Google', 'Google Workspace', 'Workspace', 'Google Mail'])('finds the Gmail entry for %s', (query) => {
    expect(filterProviders(PROVIDERS, query)).toEqual(expect.arrayContaining([GMAIL_PROVIDER]))
    expect(filterProviders(PROVIDERS, query).every((provider) => provider === GMAIL_PROVIDER || provider === GMAIL_OAUTH_PROVIDER)).toBe(true)
    expect(providerOf('gmail')).toBe(GMAIL_PROVIDER)
  })

  it('uses the Gmail TLS endpoints, app-password copy and a bundled official mark', () => {
    expect(GMAIL_PROVIDER.preset).toEqual({
      domains: 'organization',
      imap: { host: 'imap.gmail.com', port: 993, tls: 'implicit' },
      smtp: { host: 'smtp.gmail.com', port: 465, tls: 'implicit' },
    })
    expect(GMAIL_PROVIDER.preset?.fixedEndpoint).toBeUndefined()
    expect(GMAIL_PROVIDER.setup?.credentialKind).toBe('appPassword')
    const { container } = render(<><ProviderIcon provider={GMAIL_PROVIDER} /><ProviderBadge providerId="gmail" /></>)
    const images = container.querySelectorAll('img')
    expect(images).toHaveLength(2)
    for (const image of images) {
      expect(image).toHaveAttribute('src', GMAIL_PROVIDER.logo)
      expect(image).toHaveClass('object-contain')
      expect(image.getAttribute('src')).not.toMatch(/^https?:/)
    }
    expect(screen.getByText('Gmail')).toBeInTheDocument()
  })

  it('uses a bundled logo when the provider supplies one', () => {
    const { container } = render(<ProviderIcon provider={{ ...GENERIC_PROVIDER, logo: '/bundled-provider.svg' }} />)
    expect(container.querySelector('img')).toHaveAttribute('src', '/bundled-provider.svg')
    expect(container.querySelector('img')).toHaveAttribute('alt', '')
    expect(container.querySelector('svg')).not.toBeInTheDocument()
  })
})
