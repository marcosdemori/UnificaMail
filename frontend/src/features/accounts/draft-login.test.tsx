import { act, fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from '@/components/ui/toast'
import { UnificaMailClientError, type UnificaMailClient } from '@/lib/unificamail-client'
import { i18n } from '@/i18n'
import { AddAccountDialog } from './add-account-dialog'
import { GENERIC_PROVIDER, YAHOO_PROVIDER, YANDEX_PROVIDER, type MailProvider } from './providers'
import { testClient } from './test-fixtures'

vi.mock('@/components/ui/toast', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn(), close: vi.fn() } }))

type Report = Awaited<ReturnType<UnificaMailClient['verifyDraftConnection']>>
const success: Report = {
  verificationId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  imap: { status: 'verified', stage: 'complete', code: null },
  smtp: { status: 'verified', stage: 'complete', code: null },
}
const succeeded = 'Login verificado. A entrega real ainda não foi testada.'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}

function setup(client = testClient()) {
  const props = { client, accounts: [], onClose: vi.fn(), onCreated: vi.fn() }
  const view = render(<AddAccountDialog {...props} open />)
  return { ...view, ...props, dialog: screen.getByRole('dialog', { name: 'Adicionar conta de e-mail' }) }
}

async function select(provider: MailProvider) {
  await userEvent.click(screen.getByRole('radio', { name: provider.name }))
  await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))
}

function credentialLabel(provider: MailProvider) {
  return provider.setup?.credentialKind === 'appPassword' ? 'Senha específica de app' : provider.setup ? 'Código de autorização' : 'Senha de entrada e saída'
}

function defaultDomain(provider: MailProvider) {
  const domains = provider.preset?.domains
  return domains && domains !== 'organization' ? domains[0] : 'example.com'
}

function fill(provider: MailProvider = GENERIC_PROVIDER, emailAddress = `Synthetic@${defaultDomain(provider)}`, credential = 'synthetic-authorization-code', manualServerDomain = 'example.com') {
  fireEvent.change(screen.getByLabelText('Endereço de e-mail'), { target: { value: emailAddress } })
  if (!provider.preset) {
    fireEvent.change(screen.getByLabelText('Host de IMAP'), { target: { value: `imap.${manualServerDomain}` } })
    fireEvent.change(screen.getByLabelText('Host de SMTP'), { target: { value: `smtp.${manualServerDomain}` } })
  }
  fireEvent.change(screen.getByLabelText(credentialLabel(provider)), { target: { value: credential } })
  return emailAddress
}

async function chooseOption(label: string, option: string) {
  await userEvent.click(screen.getByRole('combobox', { name: label }))
  await userEvent.click(await screen.findByRole('option', { name: option }))
}

describe('testing a connection before saving an account', () => {
  beforeEach(() => vi.clearAllMocks())

  it.each([
    ...[GENERIC_PROVIDER]
      .map((provider) => ({ provider, domain: defaultDomain(provider), serverDomain: defaultDomain(provider) })),
    { provider: YAHOO_PROVIDER, domain: 'YMAIL.COM', serverDomain: 'mail.yahoo.com' },
    { provider: YAHOO_PROVIDER, domain: 'Yahoo.CO.UK', serverDomain: 'mail.yahoo.com' },
    { provider: YAHOO_PROVIDER, domain: 'YAHOO.COM', serverDomain: 'mail.yahoo.com' },
    { provider: YANDEX_PROVIDER, domain: 'YANDEX.COM', serverDomain: 'yandex.com' },
    { provider: GENERIC_PROVIDER, domain: 'FASTMAIL.COM', serverDomain: 'fastmail.com' },
  ])('tests $provider.id for $domain without creating an account and retains the credential for the final save', async ({ provider, domain, serverDomain }) => {
    const { client, onCreated } = setup()
    await select(provider)
    const credential = ' synthetic-authorization-code '
    const emailAddress = fill(provider, `Synthetic@${domain}`, credential, serverDomain)
    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Ambos aprovados', { description: succeeded }))
    expect(client.verifyDraftConnection).toHaveBeenCalledOnce()
    const [connection, signal] = client.verifyDraftConnection.mock.calls[0]
    expect(connection).toMatchObject({
      emailAddress, providerId: provider.id,
      imap: { host: `imap.${serverDomain}`, port: 993, tls: 'implicit', username: emailAddress },
      smtp: { host: `smtp.${serverDomain}`, port: 465, tls: 'implicit', username: emailAddress },
      authentication: { kind: 'password', mode: 'shared', password: { action: 'replace', value: credential } },
      route: { kind: 'inherit' },
    })
    expect(signal).toBeInstanceOf(AbortSignal)
    expect(screen.getByLabelText(credentialLabel(provider))).toHaveValue(credential)
    expect(client.createAccount).not.toHaveBeenCalled()
    expect(client.updateConnection).not.toHaveBeenCalled()
    expect(client.verifyAccountConnection).not.toHaveBeenCalled()
    expect(client.refreshSync).not.toHaveBeenCalled()
    expect(client.queueSend).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))
    await screen.findByLabelText('Nome da conta')
    await userEvent.click(screen.getByRole('button', { name: 'Concluir' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
    expect(client.createAccount).toHaveBeenCalledOnce()
    expect(client.createAccount.mock.calls[0][0].config).toMatchObject(connection)
    expect(client.verifyDraftConnection).toHaveBeenCalledOnce()
  })

  it('preserves a Yahoo IMAP override across address changes and resumes with the tested connection', async () => {
    const { client, onCreated } = setup()
    await select(YAHOO_PROVIDER)
    fill(YAHOO_PROVIDER, 'Synthetic@YAHOO.COM')
    await userEvent.click(screen.getByText('Configurações avançadas'))
    expect(screen.getByLabelText('Host de IMAP')).toHaveValue('imap.mail.yahoo.com')
    expect(screen.getByLabelText('Host de SMTP')).toHaveValue('smtp.mail.yahoo.com')
    const email = screen.getByLabelText('Endereço de e-mail')
    fireEvent.change(screen.getByLabelText('Host de IMAP'), { target: { value: 'custom.example.test' } })
    fireEvent.change(email, { target: { value: ' Synthetic@YMAIL.COM ' } })
    fireEvent.change(email, { target: { value: ' Synthetic@YAHOO.COM ' } })
    expect(screen.getByLabelText('Host de IMAP')).toHaveValue('custom.example.test')
    expect(screen.getByLabelText('Host de SMTP')).toHaveValue('smtp.mail.yahoo.com')
    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Ambos aprovados', { description: succeeded }))
    const [tested] = client.verifyDraftConnection.mock.calls[0]
    expect(tested).toMatchObject({
      emailAddress: 'Synthetic@YAHOO.COM',
      imap: { host: 'custom.example.test', username: 'Synthetic@YAHOO.COM' }, smtp: { host: 'smtp.mail.yahoo.com' },
    })
    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))
    await userEvent.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(screen.getByLabelText('Host de IMAP')).toHaveValue('custom.example.test')
    expect(screen.getByLabelText('Host de SMTP')).toHaveValue('smtp.mail.yahoo.com')
    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))
    await userEvent.click(screen.getByRole('button', { name: 'Concluir' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
    expect(client.createAccount.mock.calls[0][0].config).toMatchObject(tested)
  })

  it.each([
    { provider: YAHOO_PROVIDER, address: 'me@yahoo.co.jp', guidance: 'O Yahoo! JAPAN (@yahoo.co.jp / @ymail.ne.jp) usa servidores e configurações de login diferentes', english: 'Yahoo! JAPAN (@yahoo.co.jp / @ymail.ne.jp) uses different servers' },
    { provider: YAHOO_PROVIDER, address: 'me@company.com', guidance: 'Digite um endereço internacional completo do Yahoo Mail', english: 'Enter a full international Yahoo Mail address' },
    { provider: YANDEX_PROVIDER, address: 'me@company.com/path', guidance: 'Digite um endereço válido do Yandex Mail ou Yandex 360', english: 'Enter a valid Yandex Mail or Yandex 360 address' },
  ])('blocks testing and creating $provider.id for $address, with localized correction', async ({ provider, address, guidance, english }) => {
    const { client, dialog } = setup()
    await select(provider)
    fill(provider, address)
    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    expect(screen.getByLabelText('Endereço de e-mail')).toHaveAttribute('aria-invalid', 'true')
    expect(dialog).toHaveTextContent(guidance)
    expect(screen.getByLabelText(credentialLabel(provider))).toHaveValue('synthetic-authorization-code')
    expect(client.verifyDraftConnection).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))
    expect(screen.queryByLabelText('Nome da conta')).not.toBeInTheDocument()
    expect(client.createAccount).not.toHaveBeenCalled()
    try {
      await act(async () => { await i18n.changeLanguage('en') })
      expect(dialog).toHaveTextContent(english)
    } finally {
      await act(async () => { await i18n.changeLanguage('pt-BR') })
    }
  })

  it.each([
    { provider: YAHOO_PROVIDER, serverDomain: 'mail.yahoo.com', code: 'authentication', advice: /Certifique-se de ter digitado a senha de aplicativo de 16 caracteres/, help: 'Como gerar uma senha específica de app' },
    { provider: YAHOO_PROVIDER, serverDomain: 'mail.yahoo.com', code: 'providerPolicy', advice: /^Acesse a Segurança da Conta Yahoo/, help: 'Ver ajuda oficial' },
    { provider: YANDEX_PROVIDER, serverDomain: 'yandex.com', code: 'providerPolicy', advice: /^Abra as configurações web do Yandex Mail/, help: 'Ver ajuda oficial' },
  ] as const)('sends one test to $serverDomain and opens only $provider.id help on failure ($code)', async ({ provider, serverDomain, code, advice, help }) => {
    const client = testClient()
    client.verifyDraftConnection.mockResolvedValue({ ...success, imap: { status: 'failed', stage: 'authentication', code } })
    setup(client)
    await select(provider)
    fill(provider)
    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    const report = (await screen.findByText(advice)).closest<HTMLElement>('[role="status"]')!
    await userEvent.click(within(report).getByRole('button', { name: help }))
    expect(client.openProviderHelp).toHaveBeenCalledExactlyOnceWith(provider.id)
    expect(client.verifyDraftConnection).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      providerId: provider.id, imap: expect.objectContaining({ host: `imap.${serverDomain}` }), smtp: expect.objectContaining({ host: `smtp.${serverDomain}` }),
    }), expect.any(AbortSignal))
    expect(client.verifyAccountConnection).not.toHaveBeenCalled()
    expect(client.createAccount).not.toHaveBeenCalled()
  })

  it('keeps IMAP success separate from SMTP failure, offers app-password help, and allows continuing', async () => {
    const client = testClient()
    client.verifyDraftConnection.mockResolvedValue({ ...success, smtp: { status: 'failed', stage: 'authentication', code: 'authentication' } })
    setup(client)
    await select(YAHOO_PROVIDER)
    fill(YAHOO_PROVIDER)
    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    const reason = await screen.findByText('O servidor de e-mail recusou o login. Verifique sua senha ou senha de aplicativo.')
    expect(reason).toHaveClass('text-xs', 'text-destructive')
    const report = within(reason.closest('[role="status"]')!)
    expect(report.getAllByText('Aprovado')).toHaveLength(1)
    expect(report.getByText('Falhou')).toBeInTheDocument()
    expect(screen.queryByText(succeeded)).not.toBeInTheDocument()
    const help = screen.getAllByRole('button', { name: 'Como gerar uma senha específica de app' }).at(-1)!
    await userEvent.click(help)
    expect(client.openProviderHelp).toHaveBeenCalledWith('yahoo')
    expect(screen.getByLabelText('Senha específica de app')).toHaveValue('synthetic-authorization-code')
    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))
    expect(await screen.findByLabelText('Nome da conta')).toBeInTheDocument()
    expect(client.createAccount).not.toHaveBeenCalled()
  })

  it('focuses invalid local fields without contacting either protocol or erasing the current credential', async () => {
    const { client } = setup()
    await select(YAHOO_PROVIDER)
    fill(YAHOO_PROVIDER)
    await userEvent.click(screen.getByText('Configurações avançadas'))
    fireEvent.change(screen.getByLabelText('Porta de IMAP'), { target: { value: '0' } })
    await userEvent.click(screen.getByText('Configurações avançadas'))
    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    const port = screen.getByLabelText('Porta de IMAP')
    await waitFor(() => {
      expect(port).toHaveAttribute('aria-invalid', 'true')
      expect(port).toBeVisible()
      expect(port).toHaveFocus()
    })
    expect(screen.getByLabelText('Senha específica de app')).toHaveValue('synthetic-authorization-code')
    expect(client.verifyDraftConnection).not.toHaveBeenCalled()
    expect(client.createAccount).not.toHaveBeenCalled()
    expect(client.refreshSync).not.toHaveBeenCalled()
  })

  it.each([{ provider: YAHOO_PROVIDER, serverDomain: 'mail.yahoo.com' }, { provider: YANDEX_PROVIDER, serverDomain: 'yandex.com' }])('cancels a running $provider.id test without fallback and retries only on request', async ({ provider, serverDomain }) => {
    const client = testClient()
    const pending = deferred<Report>()
    client.verifyDraftConnection.mockReturnValueOnce(pending.promise).mockResolvedValue(success)
    setup(client)
    await select(provider)
    fill(provider)
    const test = screen.getByRole('button', { name: 'Testar login' })
    fireEvent.click(test)
    fireEvent.click(test)
    expect(client.verifyDraftConnection).toHaveBeenCalledOnce()
    const [connection, signal] = client.verifyDraftConnection.mock.calls[0]
    expect(connection).toMatchObject({ providerId: provider.id, imap: { host: `imap.${serverDomain}` }, smtp: { host: `smtp.${serverDomain}` } })
    expect(screen.getByRole('button', { name: 'Testando…' })).toBeDisabled()
    expect(screen.getByLabelText(credentialLabel(provider))).toHaveValue('synthetic-authorization-code')
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar teste' }))
    expect(signal?.aborted).toBe(true)
    expect(toast.info).toHaveBeenCalledWith('Verificação cancelada')
    await act(async () => pending.resolve(success))
    expect(toast.success).not.toHaveBeenCalled()
    expect(client.verifyDraftConnection).toHaveBeenCalledOnce()
    expect(client.verifyAccountConnection).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Ambos aprovados', { description: succeeded }))
    expect(client.verifyDraftConnection).toHaveBeenCalledTimes(2)
    expect(client.verifyDraftConnection.mock.calls[1][0]).toEqual(connection)
    expect(client.verifyDraftConnection.mock.calls[1][1]!.aborted).toBe(false)
  })

  it('invalidates a pending test when a connection field changes and clears a failed report after a later edit', async () => {
    const client = testClient()
    const pending = deferred<Report>()
    client.verifyDraftConnection
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce({ ...success, smtp: { status: 'failed', stage: 'authentication', code: 'authentication' } })
    setup(client)
    await select(GENERIC_PROVIDER)
    fill()
    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    const signal = client.verifyDraftConnection.mock.calls[0][1]!
    fireEvent.change(screen.getByLabelText('Nome de usuário de login de IMAP'), { target: { value: 'changed-user' } })
    expect(signal.aborted).toBe(true)
    expect(toast.success).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    expect(await screen.findByText('Falhou')).toBeInTheDocument()
    expect(toast.error).toHaveBeenCalledWith('Falha na saída', { description: 'O servidor de e-mail recusou o login. Verifique sua senha ou senha de aplicativo.' })
    const checked = client.verifyDraftConnection.mock.calls[1][0]
    if (!('imap' in checked)) throw new Error('IMAP fixture')
    expect(checked.imap.username).toBe('changed-user')
    await act(async () => pending.resolve(success))
    expect(toast.success).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Senha de entrada e saída'), { target: { value: 'changed-secret' } })
    expect(screen.queryByText('Falhou')).not.toBeInTheDocument()
  })

  it('tests the selected proxy, encryption and separate login identities without dropping their credentials', async () => {
    const { client } = setup()
    await select(GENERIC_PROVIDER)
    fill()
    await chooseOption('Segurança da conexão de SMTP', 'STARTTLS')
    fireEvent.change(screen.getByLabelText('Porta de SMTP'), { target: { value: '587' } })
    fireEvent.change(screen.getByLabelText('Nome de usuário de login de IMAP'), { target: { value: 'receive-user' } })
    fireEvent.change(screen.getByLabelText('Nome de usuário de login de SMTP'), { target: { value: 'send-user' } })
    await userEvent.click(screen.getByRole('radio', { name: 'Usar senhas separadas para entrada e saída' }))
    fireEvent.change(screen.getByLabelText('Senha de entrada'), { target: { value: 'synthetic-imap-secret' } })
    fireEvent.change(screen.getByLabelText('Senha de saída'), { target: { value: 'synthetic-smtp-secret' } })
    await chooseOption('Modo de conexão', 'Proxy personalizado')
    fireEvent.change(screen.getByLabelText('Host do proxy'), { target: { value: 'proxy.example.com' } })
    fireEvent.change(screen.getByLabelText('Porta do proxy'), { target: { value: '1088' } })
    await userEvent.click(screen.getByRole('switch', { name: 'O proxy requer autenticação' }))
    fireEvent.change(screen.getByLabelText('Nome de usuário do proxy'), { target: { value: 'proxy-user' } })
    fireEvent.change(screen.getByLabelText('Senha do proxy'), { target: { value: 'synthetic-proxy-secret' } })
    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Ambos aprovados', { description: succeeded }))
    expect(client.verifyDraftConnection.mock.calls[0][0]).toMatchObject({
      imap: { username: 'receive-user' }, smtp: { port: 587, tls: 'startTls', username: 'send-user' },
      authentication: { kind: 'password', mode: 'separate', imapPassword: { action: 'replace', value: 'synthetic-imap-secret' }, smtpPassword: { action: 'replace', value: 'synthetic-smtp-secret' } },
      route: { kind: 'custom', proxyKind: 'socks5', host: 'proxy.example.com', port: 1088, dns: 'proxy', imageProxyDns: false,
        authentication: { username: 'proxy-user', password: { action: 'replace', value: 'synthetic-proxy-secret' } } },
    })
    expect(screen.getByLabelText('Senha de entrada')).toHaveValue('synthetic-imap-secret')
    expect(screen.getByLabelText('Senha de saída')).toHaveValue('synthetic-smtp-secret')
    expect(screen.getByLabelText('Senha do proxy')).toHaveValue('synthetic-proxy-secret')
  })

  it('can continue during a test and ignores the old report on returning from the profile', async () => {
    const client = testClient()
    const pending = deferred<Report>()
    client.verifyDraftConnection.mockReturnValue(pending.promise)
    setup(client)
    await select(YAHOO_PROVIDER)
    fill(YAHOO_PROVIDER)
    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))
    expect(await screen.findByLabelText('Nome da conta')).toBeInTheDocument()
    expect(client.verifyDraftConnection.mock.calls[0][1]!.aborted).toBe(true)
    await act(async () => pending.resolve(success))
    await userEvent.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(toast.success).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Senha específica de app')).toHaveValue('synthetic-authorization-code')
    expect(client.createAccount).not.toHaveBeenCalled()
  })

  it('cancels when returning to providers and does not show a late report for another provider', async () => {
    const client = testClient()
    const pending = deferred<Report>()
    client.verifyDraftConnection.mockReturnValue(pending.promise)
    setup(client)
    await select(YAHOO_PROVIDER)
    fill(YAHOO_PROVIDER)
    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    await userEvent.click(screen.getByRole('button', { name: 'Voltar' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Descartar alterações' }))
    expect(client.verifyDraftConnection.mock.calls[0][1]!.aborted).toBe(true)
    await select(YANDEX_PROVIDER)
    await act(async () => pending.resolve(success))
    expect(toast.success).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Endereço de e-mail')).toHaveValue('')
    expect(screen.getByLabelText('Senha específica de app')).toHaveValue('')
  })

  it('cancels on a close attempt even if editing resumes, and clears input on a later fresh opening', async () => {
    const client = testClient()
    const pending = deferred<Report>()
    client.verifyDraftConnection.mockReturnValue(pending.promise)
    const { rerender, onClose, onCreated } = setup(client)
    await select(YAHOO_PROVIDER)
    fill(YAHOO_PROVIDER)
    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    const confirm = await screen.findByRole('alertdialog')
    await waitFor(() => expect(client.verifyDraftConnection.mock.calls[0][1]!.aborted).toBe(true))
    await userEvent.click(within(confirm).getByRole('button', { name: 'Continuar editando' }))
    await act(async () => pending.resolve(success))
    expect(toast.success).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Senha específica de app')).toHaveValue('synthetic-authorization-code')
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Descartar alterações' }))
    expect(onClose).toHaveBeenCalledOnce()
    rerender(<AddAccountDialog client={client} accounts={[]} onClose={onClose} onCreated={onCreated} open={false} />)
    rerender(<AddAccountDialog client={client} accounts={[]} onClose={onClose} onCreated={onCreated} open />)
    await select(YAHOO_PROVIDER)
    expect(toast.success).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Senha específica de app')).toHaveValue('')
  })

  it('shows a controlled failure message while retaining inputs after a rejected test request', async () => {
    const client = testClient()
    client.verifyDraftConnection.mockRejectedValue(new UnificaMailClientError({ code: 'internal', field: null, message: 'PRIVATE_SYNTHETIC_SERVER_RESPONSE' }))
    const { dialog } = setup(client)
    await select(YAHOO_PROVIDER)
    fill(YAHOO_PROVIDER)
    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    expect(await screen.findByText('Não foi possível concluir a ação. Tente novamente.')).toBeInTheDocument()
    expect(dialog).not.toHaveTextContent('PRIVATE_SYNTHETIC_SERVER_RESPONSE')
    expect(screen.getByLabelText('Senha específica de app')).toHaveValue('synthetic-authorization-code')
    expect(screen.getByRole('button', { name: 'Avançar' })).toBeEnabled()
    expect(client.createAccount).not.toHaveBeenCalled()
  })
})
