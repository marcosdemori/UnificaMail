import { act, fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from '@/components/ui/toast'
import { UnificaMailClientError } from '@/lib/unificamail-client'
import { i18n } from '@/i18n'
import { exampleAccount, testClient } from './test-fixtures'
import { AddAccountDialog } from './add-account-dialog'
import { GMAIL_PROVIDER, ICLOUD_PROVIDER, MAIL_139_PROVIDER, MICROSOFT_PERSONAL_PROVIDER, MICROSOFT_WORK_PROVIDER, NETEASE_126_PROVIDER, NETEASE_163_PROVIDER, NETEASE_YEAH_PROVIDER, type MailProvider } from './providers'

vi.mock('@/components/ui/toast', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn(), close: vi.fn() } }))

function renderDialog(client = testClient(), accounts = [exampleAccount({ color: '#2563eb' })]) {
  const onClose = vi.fn()
  const onCreated = vi.fn()
  render(<AddAccountDialog client={client} open accounts={accounts} onClose={onClose} onCreated={onCreated} />)
  return { client, onClose, onCreated, dialog: screen.getByRole('dialog', { name: 'Adicionar conta de e-mail' }) }
}

function fillConnection(dialog: HTMLElement, password = 'synthetic-secret') {
  for (const [label, value] of Object.entries({
    'Endereço de e-mail': 'new@example.com',
    'Host de IMAP': 'imap.example.com', 'Host de SMTP': 'smtp.example.com',
    'Nome de usuário de login de IMAP': 'new@example.com', 'Nome de usuário de login de SMTP': 'new@example.com',
    'Senha de entrada e saída': password,
  })) fireEvent.change(within(dialog).getByLabelText(label), { target: { value } })
}

async function chooseImap(dialog: HTMLElement) {
  await userEvent.click(within(dialog).getByRole('radio', { name: /IMAP\/SMTP/ }))
  await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
}

async function chooseQq(dialog: HTMLElement, query = 'qq') {
  fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: query } })
  await userEvent.click(within(dialog).getByRole('radio', { name: 'QQ Mail' }))
  await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
}

function fillQqConnection(dialog: HTMLElement, emailAddress = 'synthetic@qq.com') {
  fireEvent.change(within(dialog).getByLabelText('Endereço de e-mail'), { target: { value: emailAddress } })
  fireEvent.change(within(dialog).getByLabelText('Código de autorização'), { target: { value: 'syntheticcodeabc' } })
}

async function chooseProvider(dialog: HTMLElement, provider: MailProvider) {
  const domains = provider.preset?.domains
  const query = domains && domains !== 'organization' ? domains[0] : provider.name
  fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: query } })
  const option = within(dialog).getByRole('radio', { name: provider.name })
  const logo = option.closest('label')!.querySelector('img')
  if (provider.logo) expect(logo).toHaveAttribute('src', provider.logo)
  else expect(logo).toBeNull()
  await userEvent.click(option)
  await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
}

async function toProfile(dialog: HTMLElement, method: 'manual' | 'qq' = 'manual') {
  if (method === 'manual') {
    await chooseImap(dialog)
    fillConnection(dialog)
  } else {
    await chooseQq(dialog)
    fillQqConnection(dialog)
  }
  await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
  return within(dialog).findByText('Por fim, dê um nome a esta caixa de correio')
}

async function backToProviders(dialog: HTMLElement) {
  await userEvent.click(within(dialog).getByRole('button', { name: 'Voltar' }))
  await userEvent.click(within(dialog).getByRole('button', { name: 'Voltar' }))
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Descartar alterações' }))
  fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: '' } })
}

describe('add account wizard', () => {
  beforeEach(() => vi.clearAllMocks())
  it('starts with the searchable provider list and shows no connection fields yet', () => {
    const { dialog } = renderDialog()
    expect(within(dialog).getByText('Etapa 1 de 3')).toBeInTheDocument()
    expect(within(dialog).getByRole('radio', { name: /IMAP\/SMTP/ })).toBeInTheDocument()
    expect(within(dialog).getByRole('searchbox', { name: 'Pesquisar provedores de e-mail' })).toBeInTheDocument()
    expect(within(dialog).queryByLabelText('Endereço de e-mail')).not.toBeInTheDocument()
  })

  it('omits Fastmail from the picker and keeps manual setup available', () => {
    const { dialog } = renderDialog()
    const picker = within(dialog)
    const search = picker.getByRole('searchbox')
    expect(picker.queryByRole('radio', { name: /fastmail/i })).not.toBeInTheDocument()
    fireEvent.change(search, { target: { value: 'fastmail.com' } })
    expect(picker.queryByRole('radio', { name: /fastmail/i })).not.toBeInTheDocument()
    fireEvent.change(search, { target: { value: 'IMAP/SMTP' } })
    expect(picker.getByRole('radio', { name: 'IMAP/SMTP' })).toBeEnabled()
  })

  it('selects a provider on click and moves on only with the next button', async () => {
    const { dialog } = renderDialog()
    const next = within(dialog).getByRole('button', { name: 'Avançar' })
    expect(next).toBeDisabled()
    const option = within(dialog).getByRole('radio', { name: /IMAP\/SMTP/ })
    expect(option).toHaveAccessibleDescription('Configurar outro provedor de e-mail manualmente')
    await userEvent.click(option)
    expect(option).toBeChecked()
    expect(within(dialog).queryByLabelText('Endereço de e-mail')).not.toBeInTheDocument()
    await userEvent.click(next)
    expect(within(dialog).getByLabelText('Endereço de e-mail')).toBeInTheDocument()
    expect(within(dialog).getByText('Etapa 2 de 3')).toBeInTheDocument()
  })

  it('connects, then names the account with the address and a color no other account uses', async () => {
    const { client, dialog, onCreated } = renderDialog()
    await toProfile(dialog)
    expect(client.createAccount).not.toHaveBeenCalled()
    expect(within(dialog).getByText('Etapa 3 de 3')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Nome da conta')).toHaveValue('new@example.com')
    expect(within(dialog).getByRole('radio', { name: 'Azul' })).toHaveAttribute('aria-checked', 'false')
    expect(within(dialog).getByRole('radio', { name: 'Verde' })).toHaveAttribute('aria-checked', 'true')

    fireEvent.change(within(dialog).getByLabelText('Nome da conta'), { target: { value: 'Novo e-mail' } })
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Roxo' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
    const request = client.createAccount.mock.calls[0][0]
    expect(request.requestId).toMatch(/^[0-9a-f-]{36}$/)
    expect(request.config).toMatchObject({
      displayName: 'Novo e-mail', color: '#7c3aed', emailAddress: 'new@example.com', providerId: null,
      authentication: { kind: 'password', mode: 'shared', password: { action: 'replace', value: 'synthetic-secret' } },
    })
  })

  it.each(['123456789@qq.com', 'synthetic@qq.com', 'synthetic@vip.qq.com', 'Synthetic@VIP.QQ.COM', 'synthetic@foxmail.com'])('saves %s with the QQ preset from only an address and authorization code', async (emailAddress) => {
    const { client, dialog, onCreated } = renderDialog(testClient(), [])
    await chooseQq(dialog, emailAddress.split('@')[1])
    expect(within(dialog).getByText('Configurações avançadas')).toBeInTheDocument()
    expect(within(dialog).queryByLabelText('Senha de entrada e saída')).not.toBeInTheDocument()
    fillQqConnection(dialog, emailAddress)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    expect(await within(dialog).findByLabelText('Nome da conta')).toHaveValue(emailAddress)
    expect(within(dialog).getByRole('radio', { name: 'Nenhuma' })).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
    expect(client.createAccount).toHaveBeenCalledOnce()
    expect(client.createAccount.mock.calls[0][0].config).toMatchObject({
      emailAddress, providerId: 'qq', color: null, useProviderIcon: true,
      imap: { host: 'imap.qq.com', port: 993, tls: 'implicit', username: emailAddress },
      smtp: { host: 'smtp.qq.com', port: 465, tls: 'implicit', username: emailAddress },
      authentication: { kind: 'password', mode: 'shared', password: { action: 'replace', value: 'syntheticcodeabc' } },
      route: { kind: 'inherit' },
    })
  })

  it('auto-picks an unused identification color when adding a second known-provider account', async () => {
    const { client, dialog, onCreated } = renderDialog()
    await chooseQq(dialog, 'qq')
    fillQqConnection(dialog, 'second@qq.com')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    await within(dialog).findByLabelText('Nome da conta')
    expect(within(dialog).getByRole('radio', { name: 'Verde' })).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
    expect(client.createAccount.mock.calls[0][0].config).toMatchObject({
      emailAddress: 'second@qq.com', providerId: 'qq', color: '#16a34a', useProviderIcon: true,
    })
  })

  it.each([
    'Synthetic@ICLOUD.COM', 'synthetic@me.com', 'synthetic@mac.com',
  ])('tests and saves %s with the iCloud endpoints and an unchanged app password', async (emailAddress) => {
    const { client, dialog, onCreated } = renderDialog()
    await chooseProvider(dialog, ICLOUD_PROVIDER)
    expect(within(dialog).getAllByText('Senha específica de app')).toHaveLength(1)
    expect(within(dialog).getByLabelText('Senha específica de app')).toHaveAttribute('placeholder', 'Digite sua senha específica de app')
    expect(within(dialog).queryByLabelText('Código de autorização')).not.toBeInTheDocument()
    expect(within(dialog).getByText(ICLOUD_PROVIDER.setup!.description)).toHaveTextContent('autenticação de dois fatores')
    expect(within(dialog).getByText(ICLOUD_PROVIDER.setup!.credentialHint)).toHaveTextContent('revoga todas as senhas específicas de app')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Como gerar uma senha específica de app' }))
    expect(client.openProviderHelp).toHaveBeenCalledWith('icloud')
    fireEvent.change(within(dialog).getByLabelText('Endereço de e-mail'), { target: { value: emailAddress } })
    fireEvent.change(within(dialog).getByLabelText('Senha específica de app'), { target: { value: 'abcd-efgh-ijkl-mnop' } })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Testar login' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Ambos aprovados', { description: 'Login verificado. A entrega real ainda não foi testada.' }))
    const expected = {
      emailAddress, providerId: 'icloud',
      imap: { host: 'imap.mail.me.com', port: 993, tls: 'implicit', username: emailAddress },
      smtp: { host: 'smtp.mail.me.com', port: 587, tls: 'startTls', username: emailAddress },
      authentication: { kind: 'password', mode: 'shared', password: { action: 'replace', value: 'abcd-efgh-ijkl-mnop' } },
      route: { kind: 'inherit' },
    }
    expect(client.verifyDraftConnection.mock.calls[0][0]).toEqual(expected)
    expect(client.createAccount).not.toHaveBeenCalled()
    expect(client.queueSend).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    expect(await within(dialog).findByLabelText('Nome da conta')).toHaveValue(emailAddress)
    expect(within(dialog).getByRole('switch', { name: 'Usar ícone do provedor' })).toBeChecked()
    expect(within(dialog).getByLabelText('Nome da conta').parentElement!.querySelector('img')).toHaveAttribute('src', ICLOUD_PROVIDER.logo)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
    expect(client.createAccount.mock.calls[0][0].config).toMatchObject({ ...expected, useProviderIcon: true })
  })

  it.each(['Synthetic@GMAIL.COM', 'synthetic@googlemail.com', 'member@workspace.example'])('tests and saves %s with the Gmail endpoints and an app password', async (emailAddress) => {
    const { client, dialog, onCreated } = renderDialog()
    await chooseProvider(dialog, GMAIL_PROVIDER)
    expect(within(dialog).getByLabelText('Senha específica de app')).toHaveAttribute('placeholder', 'Digite sua senha específica de app')
    expect(within(dialog).getByText(GMAIL_PROVIDER.setup!.description)).toHaveTextContent('verificação em duas etapas')
    expect(within(dialog).getByText(GMAIL_PROVIDER.setup!.credentialHint)).toHaveTextContent('Remova os espaços')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Como gerar uma senha específica de app' }))
    expect(client.openProviderHelp).toHaveBeenCalledWith('gmail')
    fireEvent.change(within(dialog).getByLabelText('Endereço de e-mail'), { target: { value: emailAddress } })
    fireEvent.change(within(dialog).getByLabelText('Senha específica de app'), { target: { value: 'abcdefghijklmnop' } })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Testar login' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Ambos aprovados', { description: 'Login verificado. A entrega real ainda não foi testada.' }))
    const expected = {
      emailAddress, providerId: 'gmail',
      imap: { host: 'imap.gmail.com', port: 993, tls: 'implicit', username: emailAddress },
      smtp: { host: 'smtp.gmail.com', port: 465, tls: 'implicit', username: emailAddress },
      authentication: { kind: 'password', mode: 'shared', password: { action: 'replace', value: 'abcdefghijklmnop' } },
      route: { kind: 'inherit' },
    }
    expect(client.verifyDraftConnection.mock.calls[0][0]).toEqual(expected)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    expect(await within(dialog).findByLabelText('Nome da conta')).toHaveValue(emailAddress)
    expect(within(dialog).getByLabelText('Nome da conta').parentElement!.querySelector('img')).toHaveAttribute('src', GMAIL_PROVIDER.logo)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
    expect(client.createAccount.mock.calls[0][0].config).toMatchObject({ ...expected, useProviderIcon: true })
  })

  it('allows switching Gmail SMTP to port 587 STARTTLS in Advanced settings for a Workspace address', async () => {
    const { client, dialog, onCreated } = renderDialog()
    await chooseProvider(dialog, GMAIL_PROVIDER)
    fireEvent.change(within(dialog).getByLabelText('Endereço de e-mail'), { target: { value: 'member@workspace.example' } })
    fireEvent.change(within(dialog).getByLabelText('Senha específica de app'), { target: { value: 'abcdefghijklmnop' } })
    await userEvent.click(within(dialog).getByText('Configurações avançadas'))
    const smtpPort = within(dialog).getByLabelText('Porta de SMTP')
    expect(smtpPort).not.toHaveAttribute('readonly')
    fireEvent.change(smtpPort, { target: { value: '587' } })
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Segurança da conexão de SMTP' }))
    await userEvent.click(await screen.findByRole('option', { name: 'STARTTLS' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Testar login' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Ambos aprovados', { description: 'Login verificado. A entrega real ainda não foi testada.' }))
    const expected = {
      emailAddress: 'member@workspace.example', providerId: 'gmail',
      imap: { host: 'imap.gmail.com', port: 993, tls: 'implicit', username: 'member@workspace.example' },
      smtp: { host: 'smtp.gmail.com', port: 587, tls: 'startTls', username: 'member@workspace.example' },
      authentication: { kind: 'password', mode: 'shared', password: { action: 'replace', value: 'abcdefghijklmnop' } },
      route: { kind: 'inherit' },
    }
    expect(client.verifyDraftConnection.mock.calls[0][0]).toEqual(expected)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    await within(dialog).findByLabelText('Nome da conta')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Voltar' }))
    expect(within(dialog).getByLabelText('Porta de SMTP')).toHaveValue('587')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    await within(dialog).findByLabelText('Nome da conta')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
    expect(client.createAccount.mock.calls[0][0].config).toMatchObject({ ...expected, useProviderIcon: true })
  })

  it('keeps iCloud IMAP and SMTP username overrides through the profile step', async () => {
    const { client, dialog, onCreated } = renderDialog()
    await chooseProvider(dialog, ICLOUD_PROVIDER)
    fireEvent.change(within(dialog).getByLabelText('Endereço de e-mail'), { target: { value: 'synthetic@me.com' } })
    fireEvent.change(within(dialog).getByLabelText('Senha específica de app'), { target: { value: 'abcd-efgh-ijkl-mnop' } })
    await userEvent.click(within(dialog).getByText('Configurações avançadas'))
    fireEvent.change(within(dialog).getByLabelText('Nome de usuário de login de IMAP'), { target: { value: 'synthetic' } })
    fireEvent.change(within(dialog).getByLabelText('Nome de usuário de login de SMTP'), { target: { value: 'synthetic@icloud.com' } })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    await within(dialog).findByLabelText('Nome da conta')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Voltar' }))
    expect(within(dialog).getByLabelText('Nome de usuário de login de IMAP')).toHaveValue('synthetic')
    expect(within(dialog).getByLabelText('Nome de usuário de login de SMTP')).toHaveValue('synthetic@icloud.com')
    expect(within(dialog).getByLabelText('Senha específica de app')).toHaveValue('abcd-efgh-ijkl-mnop')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    await within(dialog).findByLabelText('Nome da conta')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
    expect(client.createAccount.mock.calls[0][0].config).toMatchObject({
      emailAddress: 'synthetic@me.com', imap: { username: 'synthetic' }, smtp: { username: 'synthetic@icloud.com' },
    })
  })

  it('keeps a custom domain in manual setup and clears its rejected iCloud app password', async () => {
    const { client, dialog } = renderDialog()
    await chooseProvider(dialog, ICLOUD_PROVIDER)
    fireEvent.change(within(dialog).getByLabelText('Endereço de e-mail'), { target: { value: 'synthetic@example.com' } })
    fireEvent.change(within(dialog).getByLabelText('Senha específica de app'), { target: { value: 'abcd-efgh-ijkl-mnop' } })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    expect(within(dialog).getByLabelText('Endereço de e-mail')).toHaveAttribute('aria-invalid', 'true')
    expect(within(dialog).getByLabelText('Senha específica de app')).toHaveValue('')
    expect(dialog).toHaveTextContent('Para um domínio personalizado do iCloud+, escolha a configuração manual')
    expect(within(dialog).queryByLabelText('Nome da conta')).not.toBeInTheDocument()
    expect(client.createAccount).not.toHaveBeenCalled()
  })

  it('updates iCloud app-password labels, placeholders and help when switching languages', async () => {
    const { dialog } = renderDialog()
    await chooseProvider(dialog, ICLOUD_PROVIDER)
    try {
      await act(async () => { await i18n.changeLanguage('en') })
      expect(within(dialog).getByText('Connect iCloud Mail')).toBeInTheDocument()
      expect(within(dialog).getAllByText('App-specific password')).toHaveLength(1)
      expect(within(dialog).getByLabelText('App-specific password')).toHaveAttribute('placeholder', 'Enter your app-specific password')
      expect(within(dialog).getByRole('button', { name: 'How to generate an app-specific password' })).toBeInTheDocument()
      expect(dialog).toHaveTextContent('two-factor authentication')
      expect(within(dialog).queryByLabelText('Authorization code')).not.toBeInTheDocument()
    } finally {
      await act(async () => { await i18n.changeLanguage('pt-BR') })
    }
    expect(within(dialog).getByLabelText('Senha específica de app')).toHaveAttribute('placeholder', 'Digite sua senha específica de app')
  })

  it.each([
    { provider: NETEASE_163_PROVIDER, emailAddress: 'Synthetic@163.COM', domain: '163.com' },
    { provider: NETEASE_126_PROVIDER, emailAddress: 'Synthetic@126.COM', domain: '126.com' },
    { provider: NETEASE_YEAH_PROVIDER, emailAddress: 'Synthetic@YEAH.NET', domain: 'yeah.net' },
    { provider: MAIL_139_PROVIDER, emailAddress: 'Synthetic@139.COM', domain: '139.com' },
  ])('adds $provider.id through the authorization-code flow and keeps the original login identity', async ({ provider, emailAddress, domain }) => {
    const { client, dialog, onCreated } = renderDialog()
    await chooseProvider(dialog, provider)
    expect(within(dialog).getByLabelText('Endereço de e-mail')).toHaveAttribute('placeholder', `you@${domain}`)
    expect(within(dialog).getByText('Configurações avançadas')).toBeInTheDocument()
    expect(within(dialog).queryByLabelText('Senha de entrada e saída')).not.toBeInTheDocument()
    if (provider === MAIL_139_PROVIDER) {
      expect(within(dialog).getByText(provider.setup!.description)).toHaveTextContent('Números da China Broadnet atualmente não podem ativar códigos de autorização')
      expect(within(dialog).getByText(provider.setup!.credentialHint)).toHaveTextContent('90 dias')
      expect(within(dialog).getByText(provider.setup!.emailHint)).toHaveTextContent('edite os nomes de usuário de login IMAP e SMTP separadamente nas configurações Avançadas')
    }
    await userEvent.click(within(dialog).getByRole('button', { name: 'Como obter um código de autorização' }))
    expect(client.openProviderHelp).toHaveBeenCalledWith(provider.id)
    fillQqConnection(dialog, emailAddress)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    const preference = await within(dialog).findByRole('switch', { name: 'Usar ícone do provedor' })
    expect(preference).toBeChecked()
    expect(within(dialog).getByRole('radio', { name: 'Verde' })).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(preference)
    expect(within(dialog).getByRole('radio', { name: 'Verde' })).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Voltar' }))
    expect(within(dialog).getByLabelText('Endereço de e-mail')).toHaveValue(emailAddress)
    expect(within(dialog).getByLabelText('Código de autorização')).toHaveValue('syntheticcodeabc')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    expect(await within(dialog).findByRole('switch', { name: 'Usar ícone do provedor' })).not.toBeChecked()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
    expect(client.createAccount).toHaveBeenCalledOnce()
    expect(client.createAccount.mock.calls[0][0].config).toMatchObject({
      emailAddress, providerId: provider.id, color: '#16a34a', useProviderIcon: false,
      imap: { host: `imap.${domain}`, port: 993, tls: 'implicit', username: emailAddress },
      smtp: { host: `smtp.${domain}`, port: 465, tls: 'implicit', username: emailAddress },
      authentication: { kind: 'password', mode: 'shared', password: { action: 'replace', value: 'syntheticcodeabc' } },
      route: { kind: 'inherit' },
    })
  })

  it.each([
    { provider: NETEASE_163_PROVIDER, emailAddress: 'synthetic@126.com' },
    { provider: NETEASE_126_PROVIDER, emailAddress: 'synthetic@163.com' },
    { provider: NETEASE_YEAH_PROVIDER, emailAddress: 'synthetic@163.com' },
    { provider: MAIL_139_PROVIDER, emailAddress: 'synthetic@sub.139.com' },
  ])('keeps an unsupported domain out of $provider.id and clears its entered authorization code', async ({ provider, emailAddress }) => {
    const { client, dialog } = renderDialog()
    await chooseProvider(dialog, provider)
    fillQqConnection(dialog, emailAddress)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    expect(within(dialog).getByLabelText('Endereço de e-mail')).toHaveAttribute('aria-invalid', 'true')
    expect(within(dialog).getByLabelText('Código de autorização')).toHaveValue('')
    expect(within(dialog).queryByLabelText('Nome da conta')).not.toBeInTheDocument()
    expect(client.createAccount).not.toHaveBeenCalled()
  })

  it('adds a POP3 mailbox through its own step without IMAP or SMTP endpoints', async () => {
    const { client, dialog, onCreated } = renderDialog(testClient(), [])
    await userEvent.click(within(dialog).getByRole('radio', { name: 'POP3' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))

    // The POP3 step asks only for the receive server and its password.
    expect(within(dialog).getByLabelText('Host de POP3')).toBeInTheDocument()
    expect(within(dialog).queryByLabelText('Host de IMAP')).not.toBeInTheDocument()
    expect(within(dialog).queryByLabelText('Host de SMTP')).not.toBeInTheDocument()
    expect(within(dialog).getByRole('switch', { name: 'Enviar com SMTP' })).not.toBeChecked()

    for (const [label, value] of Object.entries({
      'Endereço de e-mail': 'old@pop3.example.com', 'Host de POP3': 'pop3.example.com', 'Senha de recebimento': 'synthetic-secret',
    })) fireEvent.change(within(dialog).getByLabelText(label), { target: { value } })

    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    await within(dialog).findByLabelText('Nome da conta')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))

    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
    const config = client.createAccount.mock.calls[0][0].config as Record<string, unknown>
    expect(config).toMatchObject({
      emailAddress: 'old@pop3.example.com', providerId: 'pop3', backend: 'pop3',
      pop3: {
        host: 'pop3.example.com', port: 995, tls: 'implicit', username: 'old@pop3.example.com',
        leaveOnServer: 'keepForever', deleteOnServerWhenDeletedLocally: false,
      },
      authentication: { kind: 'password', mode: 'pop3', password: { action: 'replace', value: 'synthetic-secret' }, smtpPassword: null },
    })
    expect(config).not.toHaveProperty('imap')
    expect(config).not.toHaveProperty('smtp')
  })

  it('updates the 139 authorization-code guidance when switching languages', async () => {
    const { dialog } = renderDialog()
    await chooseProvider(dialog, MAIL_139_PROVIDER)
    try {
      await act(async () => { await i18n.changeLanguage('en') })
      expect(within(dialog).getByText('Connect 139 Mail')).toBeInTheDocument()
      expect(within(dialog).getByText(MAIL_139_PROVIDER.setup!.description)).toHaveTextContent('China Broadnet numbers currently cannot enable authorization codes')
      expect(within(dialog).getByText(MAIL_139_PROVIDER.setup!.credentialHint)).toHaveTextContent('valid for 90 days')
      expect(within(dialog).getByText(MAIL_139_PROVIDER.setup!.emailHint)).toHaveTextContent('edit the IMAP and SMTP login usernames separately in Advanced settings')
      await act(async () => { await i18n.changeLanguage('pt-BR') })
      expect(within(dialog).getByText('Conectar 139 Mail')).toBeInTheDocument()
      expect(within(dialog).getByText(MAIL_139_PROVIDER.setup!.credentialHint)).toHaveTextContent('confira a data de expiração exibida no site')
    } finally {
      await act(async () => { await i18n.changeLanguage('pt-BR') })
    }
  })

  it('discards a NetEase authorization code and advanced overrides when choosing a different provider', async () => {
    const { client, dialog } = renderDialog()
    await chooseProvider(dialog, NETEASE_163_PROVIDER)
    fillQqConnection(dialog, 'synthetic@163.com')
    await userEvent.click(within(dialog).getByText('Configurações avançadas'))
    fireEvent.change(within(dialog).getByLabelText('Host de IMAP'), { target: { value: 'imap.override.example' } })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Voltar' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Descartar alterações' }))
    await chooseProvider(dialog, NETEASE_126_PROVIDER)
    expect(within(dialog).getByLabelText('Endereço de e-mail')).toHaveValue('')
    expect(within(dialog).getByLabelText('Código de autorização')).toHaveValue('')
    await userEvent.click(within(dialog).getByText('Configurações avançadas'))
    expect(within(dialog).getByLabelText('Host de IMAP')).toHaveValue('imap.126.com')
    expect(client.createAccount).not.toHaveBeenCalled()
  })

  it.each([NETEASE_163_PROVIDER, NETEASE_126_PROVIDER, NETEASE_YEAH_PROVIDER, MAIL_139_PROVIDER])('returns a rejected $id credential to an empty field while preserving the address', async (provider) => {
    const client = testClient()
    client.createAccount.mockRejectedValue(new UnificaMailClientError({ code: 'validation', field: 'sharedPassword', message: 'PRIVATE_SYNTHETIC_SERVER_RESPONSE' }))
    const { dialog } = renderDialog(client)
    await chooseProvider(dialog, provider)
    const emailAddress = `synthetic@${provider.preset!.domains[0]}`
    fillQqConnection(dialog, emailAddress)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    await within(dialog).findByLabelText('Nome da conta')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
    expect(await within(dialog).findByLabelText('Código de autorização')).toHaveValue('')
    expect(within(dialog).getByLabelText('Endereço de e-mail')).toHaveValue(emailAddress)
    expect(within(dialog).getByLabelText('Código de autorização')).toHaveAttribute('aria-invalid', 'true')
    expect(dialog).not.toHaveTextContent('PRIVATE_SYNTHETIC_SERVER_RESPONSE')
    expect(client.createAccount).toHaveBeenCalledOnce()
  })

  it('keeps an opted-out provider icon choice when returning through the connection step', async () => {
    const { client, dialog, onCreated } = renderDialog()
    await chooseQq(dialog)
    fillQqConnection(dialog)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    const preference = await within(dialog).findByRole('switch', { name: 'Usar ícone do provedor' })
    expect(preference).toBeChecked()
    await userEvent.click(preference)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Voltar' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    expect(await within(dialog).findByRole('switch', { name: 'Usar ícone do provedor' })).not.toBeChecked()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
    expect(client.createAccount.mock.calls[0][0].config).toMatchObject({ providerId: 'qq', color: '#16a34a', useProviderIcon: false })
  })

  it.each([
    { initial: 'manual' as const, initialColor: 'Azul', next: 'qq' as const, nextColor: 'Nenhuma', expectedColor: null },
    { initial: 'qq' as const, initialColor: 'Nenhuma', next: 'manual' as const, nextColor: 'Azul', expectedColor: '#2563eb' },
  ])('updates the untouched color default when adding the first account and switching from $initial to $next', async ({ initial, initialColor, next, nextColor, expectedColor }) => {
    const { client, dialog, onCreated } = renderDialog(testClient(), [])
    await toProfile(dialog, initial)
    expect(within(dialog).getByRole('radio', { name: initialColor })).toHaveAttribute('aria-checked', 'true')
    await backToProviders(dialog)
    await toProfile(dialog, next)
    expect(within(dialog).getByRole('radio', { name: nextColor })).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
    expect(client.createAccount.mock.calls[0][0].config.color).toBe(expectedColor)
  })

  it.each([
    { initial: 'qq' as const, next: 'manual' as const, choice: 'Roxo', expectedColor: '#7c3aed' },
    { initial: 'qq' as const, next: 'manual' as const, choice: 'Nenhuma', expectedColor: null },
    { initial: 'manual' as const, next: 'qq' as const, choice: 'Nenhuma', expectedColor: null },
  ])('keeps an explicit $choice choice across connection steps and a switch from $initial to $next', async ({ initial, next, choice, expectedColor }) => {
    const { client, dialog, onCreated } = renderDialog()
    await toProfile(dialog, initial)
    await userEvent.click(within(dialog).getByRole('radio', { name: choice }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Voltar' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    expect(await within(dialog).findByRole('radio', { name: choice })).toHaveAttribute('aria-checked', 'true')
    await backToProviders(dialog)
    await toProfile(dialog, next)
    expect(within(dialog).getByRole('radio', { name: choice })).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
    expect(client.createAccount.mock.calls[0][0].config.color).toBe(expectedColor)
  })

  it.each([
    { method: 'qq' as const, choice: 'Roxo', defaultColor: 'Verde' },
    { method: 'manual' as const, choice: 'Nenhuma', defaultColor: 'Verde' },
  ])('resets an explicit $choice choice on a fresh $method opening', async ({ method, choice, defaultColor }) => {
    const props = { client: testClient(), accounts: [exampleAccount({ color: '#2563eb' })], onClose: vi.fn(), onCreated: vi.fn() }
    const { rerender } = render(<AddAccountDialog {...props} open />)
    await toProfile(screen.getByRole('dialog'), method)
    await userEvent.click(screen.getByRole('radio', { name: choice }))
    rerender(<AddAccountDialog {...props} open={false} />)
    rerender(<AddAccountDialog {...props} open />)
    await toProfile(screen.getByRole('dialog'), method)
    expect(screen.getByRole('radio', { name: defaultColor })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: choice })).toHaveAttribute('aria-checked', 'false')
  })

  it('retains the QQ address and authorization code when returning from the profile', async () => {
    const { dialog } = renderDialog()
    await chooseQq(dialog)
    fillQqConnection(dialog, 'synthetic@foxmail.com')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    await within(dialog).findByLabelText('Nome da conta')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Voltar' }))
    expect(within(dialog).getByLabelText('Endereço de e-mail')).toHaveValue('synthetic@foxmail.com')
    expect(within(dialog).getByLabelText('Código de autorização')).toHaveValue('syntheticcodeabc')
  })

  it('keeps a non-QQ mailbox out of the QQ preset and clears its authorization code after validation', async () => {
    const { client, dialog } = renderDialog()
    await chooseQq(dialog)
    fillQqConnection(dialog, 'synthetic@example.com')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    expect(within(dialog).getByLabelText('Endereço de e-mail')).toHaveAttribute('aria-invalid', 'true')
    expect(within(dialog).getByLabelText('Código de autorização')).toHaveValue('')
    expect(within(dialog).queryByLabelText('Nome da conta')).not.toBeInTheDocument()
    expect(client.createAccount).not.toHaveBeenCalled()
  })

  it('returns a rejected QQ credential to an empty authorization-code field without losing the address', async () => {
    const client = testClient()
    client.createAccount.mockRejectedValue(new UnificaMailClientError({ code: 'validation', field: 'sharedPassword', message: 'Credencial inválida.' }))
    const { dialog } = renderDialog(client)
    await chooseQq(dialog)
    fillQqConnection(dialog)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    await within(dialog).findByLabelText('Nome da conta')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
    expect(await within(dialog).findByLabelText('Código de autorização')).toHaveValue('')
    expect(within(dialog).getByLabelText('Endereço de e-mail')).toHaveValue('synthetic@qq.com')
    expect(within(dialog).getByLabelText('Código de autorização')).toHaveAttribute('aria-invalid', 'true')
  })

  it('sends the sender name with the new account, empty by default', async () => {
    const { client, dialog, onCreated } = renderDialog()
    await toProfile(dialog)
    const field = within(dialog).getByLabelText('Nome do remetente')
    expect(field).toHaveValue('')
    expect(field).toHaveAttribute('placeholder', 'Nome exibido aos destinatários (opcional)')
    fireEvent.change(field, { target: { value: ' Lin Wei ' } })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
    expect(client.createAccount.mock.calls[0][0].config.senderName).toBe('Lin Wei')
  })

  it('sends no sender name when the field is left empty', async () => {
    const { client, dialog, onCreated } = renderDialog()
    await toProfile(dialog)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
    expect(client.createAccount.mock.calls[0][0].config.senderName).toBeNull()
  })

  it('shows a rejected sender name on the profile step', async () => {
    const client = testClient()
    client.createAccount.mockRejectedValue(new UnificaMailClientError({ code: 'validation', field: 'senderName', message: 'O nome do remetente é muito longo.' }))
    const { dialog } = renderDialog(client)
    await toProfile(dialog)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
    expect(await within(dialog).findByText('Algumas configurações são inválidas. Verifique os campos destacados.')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Nome do remetente')).toHaveAttribute('aria-invalid', 'true')
    expect(within(dialog).queryByLabelText('Host de IMAP')).not.toBeInTheDocument()
  })

  it('keeps the connection, password included, when going back from the last step', async () => {
    const { dialog } = renderDialog()
    await toProfile(dialog)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Voltar' }))
    expect(within(dialog).getByLabelText('Host de IMAP')).toHaveValue('imap.example.com')
    expect(within(dialog).getByLabelText('Senha de entrada e saída')).toHaveValue('synthetic-secret')
  })

  it.each(['Roxo', 'Nenhuma'])('returns to a rejected connection without losing an explicit %s choice', async (choice) => {
    const client = testClient()
    client.createAccount.mockRejectedValue(new UnificaMailClientError({ code: 'validation', field: 'imap.host', message: 'Não é possível usar este host.' }))
    const { dialog } = renderDialog(client)
    await toProfile(dialog)
    await userEvent.click(within(dialog).getByRole('radio', { name: choice }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
    expect(await within(dialog).findByLabelText('Host de IMAP')).toHaveAccessibleDescription('Digite um nome de host ou endereço IP sem esquema, caminho, nome de usuário ou senha.')
    expect(within(dialog).getByLabelText('Host de IMAP')).toHaveAttribute('aria-invalid', 'true')
    // The password went out with the failed request and must be entered again.
    expect(within(dialog).getByLabelText('Senha de entrada e saída')).toHaveValue('')
    fillConnection(dialog)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    expect(await within(dialog).findByRole('radio', { name: choice })).toHaveAttribute('aria-checked', 'true')
  })

  it('requires a name before finishing', async () => {
    const { client, dialog } = renderDialog()
    await toProfile(dialog)
    fireEvent.change(within(dialog).getByLabelText('Nome da conta'), { target: { value: '  ' } })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
    expect(within(dialog).getByText('Digite um nome para a conta.')).toBeInTheDocument()
    expect(client.createAccount).not.toHaveBeenCalled()
  })

  it('confirms before discarding a started connection', async () => {
    const { dialog, onClose } = renderDialog()
    await chooseImap(dialog)
    fireEvent.change(within(dialog).getByLabelText('Endereço de e-mail'), { target: { value: 'draft@example.com' } })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Voltar' }))
    const confirm = await screen.findByRole('alertdialog')
    await userEvent.click(within(confirm).getByRole('button', { name: 'Continuar editando' }))
    expect(within(dialog).getByLabelText('Endereço de e-mail')).toHaveValue('draft@example.com')

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await userEvent.click(await screen.findByRole('button', { name: 'Descartar alterações' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('goes back to the providers without a prompt when nothing was typed, keeping the choice', async () => {
    const { dialog } = renderDialog()
    await chooseImap(dialog)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Voltar' }))
    expect(within(dialog).getByRole('radio', { name: /IMAP\/SMTP/ })).toBeChecked()
    expect(within(dialog).getByRole('button', { name: 'Avançar' })).toBeEnabled()
  })

  it('clears a hidden choice and keeps next disabled after clearing the search', async () => {
    const { dialog } = renderDialog()
    await userEvent.click(within(dialog).getByRole('radio', { name: /IMAP\/SMTP/ }))
    const search = within(dialog).getByRole('searchbox', { name: 'Pesquisar provedores de e-mail' })
    fireEvent.change(search, { target: { value: 'not-a-provider' } })
    expect(within(dialog).queryByRole('radio')).not.toBeInTheDocument()
    expect(within(dialog).getByRole('status')).toHaveTextContent('Nenhum provedor encontrado. Tente outra pesquisa.')
    expect(within(dialog).getByRole('button', { name: 'Avançar' })).toBeDisabled()
    fireEvent.change(search, { target: { value: '' } })
    expect(within(dialog).getByRole('radio', { name: /IMAP\/SMTP/ })).not.toBeChecked()
    expect(within(dialog).getByRole('button', { name: 'Avançar' })).toBeDisabled()
  })

  it('keeps the query and choice when returning, and resets them on a fresh opening', async () => {
    const client = testClient()
    const props = { client, accounts: [], onClose: vi.fn(), onCreated: vi.fn() }
    const { rerender } = render(<AddAccountDialog {...props} open />)
    const search = screen.getByRole('searchbox', { name: 'Pesquisar provedores de e-mail' })
    fireEvent.change(search, { target: { value: ' imap ' } })
    await chooseImap(screen.getByRole('dialog'))
    await userEvent.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(screen.getByRole('searchbox')).toHaveValue(' imap ')
    expect(screen.getByRole('radio', { name: /IMAP\/SMTP/ })).toBeChecked()
    rerender(<AddAccountDialog {...props} open={false} />)
    rerender(<AddAccountDialog {...props} open />)
    expect(screen.getByRole('searchbox')).toHaveValue('')
    expect(screen.getByRole('radio', { name: /IMAP\/SMTP/ })).not.toBeChecked()
  })

  it('opens the connection step by double clicking a provider row', async () => {
    const { dialog } = renderDialog()
    await userEvent.dblClick(within(dialog).getByText('Configurar outro provedor de e-mail manualmente'))
    expect(within(dialog).getByLabelText('Endereço de e-mail')).toBeInTheDocument()
    expect(within(dialog).getByText('Etapa 2 de 3')).toBeInTheDocument()
  })

  it('clears a choice hidden by a language change and does not restore it when switching back', async () => {
    const { dialog } = renderDialog()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'IMAP/SMTP' }))
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'Configurar outro provedor' } })
    expect(within(dialog).getByRole('button', { name: 'Avançar' })).toBeEnabled()
    try {
      await act(async () => { await i18n.changeLanguage('en') })
      expect(within(dialog).queryByRole('radio')).not.toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Next' })).toBeDisabled()
      await act(async () => { await i18n.changeLanguage('pt-BR') })
      expect(within(dialog).getByRole('radio', { name: 'IMAP/SMTP' })).not.toBeChecked()
      expect(within(dialog).getByRole('button', { name: 'Avançar' })).toBeDisabled()
    } finally {
      await act(async () => { await i18n.changeLanguage('pt-BR') })
    }
  })

  it('validates the retained choice when returning after a language change', async () => {
    const { dialog } = renderDialog()
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'Configurar outro provedor' } })
    await chooseImap(dialog)
    try {
      await act(async () => { await i18n.changeLanguage('en') })
      await userEvent.click(within(dialog).getByRole('button', { name: 'Back' }))
      expect(within(dialog).getByRole('searchbox')).toHaveValue('Configurar outro provedor')
      expect(within(dialog).queryByRole('radio')).not.toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Next' })).toBeDisabled()
      await act(async () => { await i18n.changeLanguage('pt-BR') })
      expect(within(dialog).getByRole('radio', { name: 'IMAP/SMTP' })).not.toBeChecked()
    } finally {
      await act(async () => { await i18n.changeLanguage('pt-BR') })
    }
  })

  describe('browser sign-in providers', () => {
    const SESSION = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'

    /** Picks an entry and moves to step 2, where there is no address to type yet. */
    async function toSignInStep(dialog: HTMLElement, provider: MailProvider) {
      fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: provider.name } })
      await userEvent.click(within(dialog).getByRole('radio', { name: provider.name }))
      await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
      return within(dialog).findByRole('button', { name: 'Entrar no navegador' })
    }
    const name = (dialog: HTMLElement) => within(dialog).getByLabelText('Nome da conta')

    it('shows the help under the Microsoft entries', async () => {
      const { dialog } = renderDialog()
      fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'outlook' } })
      expect(within(dialog).getByText(/não é preciso ativar o IMAP nas configurações do Outlook/)).toBeInTheDocument()
      expect(within(dialog).getByText(/servidor Exchange hospedado pela empresa/)).toBeInTheDocument()
    })

    it('goes straight to signing in: no address, servers, password or login test on step 2', async () => {
      const { dialog } = renderDialog()
      await toSignInStep(dialog, MICROSOFT_PERSONAL_PROVIDER)
      expect(within(dialog).getByText('Etapa 2 de 3')).toBeInTheDocument()
      expect(within(dialog).getByText('Adicionar uma caixa de correio do Outlook')).toBeInTheDocument()
      expect(within(dialog).getByText('O UnificaMail abrirá a página de login da Microsoft no seu navegador.')).toBeInTheDocument()
      expect(within(dialog).queryByLabelText('Endereço de e-mail')).not.toBeInTheDocument()
      expect(within(dialog).queryByLabelText('Host de IMAP')).not.toBeInTheDocument()
      expect(within(dialog).queryByLabelText('Senha de entrada e saída')).not.toBeInTheDocument()
      expect(within(dialog).queryByRole('button', { name: 'Testar login' })).not.toBeInTheDocument()
      // The usual network settings stay available: sign-in uses the same route.
      await userEvent.click(within(dialog).getByText('Configurações avançadas'))
      expect(within(dialog).getByLabelText('Modo de conexão')).toBeInTheDocument()
    })

    it.each([[MICROSOFT_PERSONAL_PROVIDER, 'lin@outlook.com'], [MICROSOFT_WORK_PROVIDER, 'lin@contoso.com']])('learns the address from the sign-in for %s, names the account after it and creates it from the session', async (provider, address) => {
      const client = testClient()
      client.finishOAuthAccount.mockResolvedValue({ kind: 'verified', emailAddress: address })
      const { dialog, onCreated } = renderDialog(client, [])
      await userEvent.click(await toSignInStep(dialog, provider))
      expect(await within(dialog).findByText('Etapa 3 de 3')).toBeInTheDocument()
      expect(client.beginOAuthAccount).toHaveBeenCalledExactlyOnceWith({ providerId: provider.id, route: { kind: 'inherit' } })
      expect(client.verifyDraftConnection).not.toHaveBeenCalled()
      expect(name(dialog)).toHaveValue(address)
      expect(within(dialog).getByText(`E-mail: ${address}`)).toBeInTheDocument()
      // The last step is the usual naming step with its usual button.
      expect(within(dialog).queryByRole('button', { name: 'Entrar no navegador' })).not.toBeInTheDocument()
      fireEvent.change(name(dialog), { target: { value: 'Minha caixa de correio' } })
      await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
      await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
      expect(client.createAccount).not.toHaveBeenCalled()
      const request = client.createOAuthAccount.mock.calls[0][0]
      expect(request.sessionId).toBe(SESSION)
      expect(request.requestId).toMatch(/^[0-9a-f-]{36}$/)
      // Only the profile comes from the page; the host takes the rest from the session.
      expect(request).toEqual({ sessionId: SESSION, requestId: request.requestId, profile: { displayName: 'Minha caixa de correio', color: null, senderName: null, useProviderIcon: true, syncWindow: null } })
    })

    it('allows overriding the sign-in route to direct under Advanced settings', async () => {
      const client = testClient()
      client.finishOAuthAccount.mockResolvedValue({ kind: 'verified', emailAddress: 'lin@outlook.com' })
      const { dialog } = renderDialog(client, [])
      const signInButton = await toSignInStep(dialog, MICROSOFT_PERSONAL_PROVIDER)
      await userEvent.click(within(dialog).getByText('Configurações avançadas'))
      await userEvent.click(within(dialog).getByRole('combobox', { name: 'Modo de conexão' }))
      await userEvent.click(await screen.findByRole('option', { name: 'Conexão direta' }))
      await userEvent.click(signInButton)
      expect(await within(dialog).findByText('Etapa 3 de 3')).toBeInTheDocument()
      expect(client.beginOAuthAccount).toHaveBeenCalledExactlyOnceWith({ providerId: 'microsoft-personal', route: { kind: 'direct' } })
    })

    it('asks for the address, prefilled, when the mail server will not open the sign-in name, without another browser trip', async () => {
      const client = testClient()
      client.finishOAuthAccount.mockResolvedValue({ kind: 'needsMailbox', suggestion: 'lin.alias@outlook.com' })
      const { dialog } = renderDialog(client)
      await userEvent.click(await toSignInStep(dialog, MICROSOFT_PERSONAL_PROVIDER))
      const notice = await within(dialog).findByText(/não conseguiu abrir uma caixa de correio com o nome de login desta conta Microsoft/)
      expect(notice).toHaveTextContent(/@outlook\.com/)
      expect(notice).toHaveTextContent(/alcançar os serviços da Microsoft/)
      const field = within(dialog).getByLabelText('Endereço de e-mail')
      expect(field).toHaveValue('lin.alias@outlook.com')
      expect(within(dialog).getByText('Etapa 2 de 3')).toBeInTheDocument()
      expect(within(dialog).queryByRole('button', { name: 'Entrar no navegador' })).not.toBeInTheDocument()
      fireEvent.change(field, { target: { value: ' real@outlook.com ' } })
      await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
      expect(await within(dialog).findByText('Etapa 3 de 3')).toBeInTheDocument()
      expect(client.confirmOAuthMailbox).toHaveBeenCalledExactlyOnceWith({ sessionId: SESSION, emailAddress: 'real@outlook.com' })
      // The sign-in is reused: the browser was opened once.
      expect(client.beginOAuthAccount).toHaveBeenCalledOnce()
      expect(client.finishOAuthAccount).toHaveBeenCalledOnce()
      expect(name(dialog)).toHaveValue('real@outlook.com')
      expect(within(dialog).getByText('E-mail: real@outlook.com')).toBeInTheDocument()
    })

    it('starts with an empty address field when the sign-in offered none, and needs a typed address to go on', async () => {
      const client = testClient()
      client.finishOAuthAccount.mockResolvedValue({ kind: 'needsMailbox', suggestion: null })
      const { dialog } = renderDialog(client)
      await userEvent.click(await toSignInStep(dialog, MICROSOFT_WORK_PROVIDER))
      const field = await within(dialog).findByLabelText('Endereço de e-mail')
      expect(within(dialog).getByText(/O login da Microsoft foi concluído, mas não incluiu um endereço de e-mail/)).toBeInTheDocument()
      expect(within(dialog).queryByText(/não conseguiu abrir uma caixa de correio com o nome de login desta conta Microsoft/)).not.toBeInTheDocument()
      expect(field).toHaveValue('')
      expect(within(dialog).getByRole('button', { name: 'Avançar' })).toBeDisabled()
      fireEvent.change(field, { target: { value: 'lin@contoso.com' } })
      expect(within(dialog).getByRole('button', { name: 'Avançar' })).toBeEnabled()
    })

    it('keeps the address field and shows the plain refusal text when the typed address is refused, then accepts a corrected one', async () => {
      const client = testClient()
      client.finishOAuthAccount.mockResolvedValue({ kind: 'needsMailbox', suggestion: 'alias@outlook.com' })
      client.confirmOAuthMailbox
        .mockRejectedValueOnce(new UnificaMailClientError({ code: 'oauthMailboxRefused', message: '', field: null }))
        .mockResolvedValueOnce({ kind: 'verified', emailAddress: 'right@outlook.com' })
      const { dialog } = renderDialog(client)
      await userEvent.click(await toSignInStep(dialog, MICROSOFT_PERSONAL_PROVIDER))
      await userEvent.click(await within(dialog).findByRole('button', { name: 'Avançar' }))
      expect(await within(dialog).findByText(/Não foi possível abrir esta caixa de correio com essa conta Microsoft/)).toBeInTheDocument()
      const field = within(dialog).getByLabelText('Endereço de e-mail')
      expect(field).toHaveAttribute('aria-invalid', 'true')
      expect(within(dialog).getByText('Etapa 2 de 3')).toBeInTheDocument()
      fireEvent.change(field, { target: { value: 'right@outlook.com' } })
      expect(within(dialog).queryByText(/Não foi possível abrir esta caixa de correio com essa conta Microsoft/)).not.toBeInTheDocument()
      await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
      expect(await within(dialog).findByText('Etapa 3 de 3')).toBeInTheDocument()
      expect(client.beginOAuthAccount).toHaveBeenCalledOnce()
    })

    it('goes back to signing in with the reason when the sign-in session ran out while asking for the address', async () => {
      const client = testClient()
      client.finishOAuthAccount.mockResolvedValue({ kind: 'needsMailbox', suggestion: null })
      client.confirmOAuthMailbox.mockRejectedValue(new UnificaMailClientError({ code: 'oauthSessionExpired', message: '', field: null }))
      const { dialog } = renderDialog(client)
      await userEvent.click(await toSignInStep(dialog, MICROSOFT_PERSONAL_PROVIDER))
      fireEvent.change(await within(dialog).findByLabelText('Endereço de e-mail'), { target: { value: 'x@outlook.com' } })
      await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
      expect(await within(dialog).findByRole('alert')).toHaveTextContent('Este login demorou muito. Faça login novamente.')
      expect(within(dialog).getByRole('button', { name: 'Entrar no navegador' })).toBeEnabled()
      expect(within(dialog).queryByLabelText('Endereço de e-mail')).not.toBeInTheDocument()
    })

    it('shows a waiting state while the browser is open and cancels the session on request', async () => {
      const client = testClient()
      let release: (reason: unknown) => void = () => undefined
      client.finishOAuthAccount.mockImplementation(() => new Promise((_resolve, reject) => { release = reject }))
      client.cancelOAuthAccount.mockImplementation(async () => { release(new UnificaMailClientError({ code: 'oauthSessionExpired', message: '', field: null })) })
      const { dialog, onCreated } = renderDialog(client)
      await userEvent.click(await toSignInStep(dialog, MICROSOFT_PERSONAL_PROVIDER))
      expect(await within(dialog).findByText('Conclua o login no navegador')).toBeInTheDocument()
      await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
      await waitFor(() => expect(client.cancelOAuthAccount).toHaveBeenCalledWith(SESSION))
      await waitFor(() => expect(within(dialog).queryByText('Conclua o login no navegador')).not.toBeInTheDocument())
      // Canceling is not an error, and the user can try again.
      expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Entrar no navegador' })).toBeEnabled()
      expect(onCreated).not.toHaveBeenCalled()
    })

    it.each([
      ['oauthUsePersonalEntry', /Adicione-a usando a opção "Outlook"/],
      ['oauthUseOrganizationEntry', /Adicione-a usando a opção "Microsoft 365 \/ Exchange"/],
      ['oauthAuthorizationDenied', /não recebeu permissão para acessar sua caixa de correio/],
      ['oauthNetwork', /Não é possível alcançar seu provedor de e-mail no momento/],
    ] as const)('shows a plain message on step 2 for %s and lets the user sign in again', async (code, text) => {
      const client = testClient()
      client.finishOAuthAccount.mockRejectedValue(new UnificaMailClientError({ code, message: '', field: null }))
      const { dialog, onCreated } = renderDialog(client)
      await userEvent.click(await toSignInStep(dialog, MICROSOFT_PERSONAL_PROVIDER))
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(text)
      expect(within(dialog).getByText('Etapa 2 de 3')).toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Entrar no navegador' })).toBeEnabled()
      expect(onCreated).not.toHaveBeenCalled()
    })

    it('ends the signed-in session when going back from the naming step, and signing in again starts a new one', async () => {
      const client = testClient()
      client.finishOAuthAccount.mockResolvedValue({ kind: 'verified', emailAddress: 'lin@outlook.com' })
      const { dialog } = renderDialog(client)
      await userEvent.click(await toSignInStep(dialog, MICROSOFT_PERSONAL_PROVIDER))
      await within(dialog).findByText('Etapa 3 de 3')
      await userEvent.click(within(dialog).getByRole('button', { name: 'Voltar' }))
      expect(await within(dialog).findByRole('button', { name: 'Entrar no navegador' })).toBeInTheDocument()
      expect(client.cancelOAuthAccount).toHaveBeenCalledExactlyOnceWith(SESSION)
      await userEvent.click(within(dialog).getByRole('button', { name: 'Entrar no navegador' }))
      await within(dialog).findByText('Etapa 3 de 3')
      expect(client.beginOAuthAccount).toHaveBeenCalledTimes(2)
    })

    it('returns to the sign-in step with the reason when the signed-in session ran out before the account was created', async () => {
      const client = testClient()
      client.createOAuthAccount.mockRejectedValue(new UnificaMailClientError({ code: 'oauthSessionExpired', message: '', field: null }))
      const { dialog, onCreated } = renderDialog(client)
      await userEvent.click(await toSignInStep(dialog, MICROSOFT_PERSONAL_PROVIDER))
      await within(dialog).findByText('Etapa 3 de 3')
      await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
      expect(await within(dialog).findByText('Este login demorou muito. Faça login novamente.')).toBeInTheDocument()
      expect(within(dialog).getByText('Etapa 2 de 3')).toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Entrar no navegador' })).toBeEnabled()
      expect(onCreated).not.toHaveBeenCalled()
    })

    it('stays on the naming step with the profile error and keeps the session for a retry', async () => {
      const client = testClient()
      client.createOAuthAccount.mockRejectedValueOnce(new UnificaMailClientError({ code: 'validation', message: '', field: 'displayName' }))
      const { dialog, onCreated } = renderDialog(client)
      await userEvent.click(await toSignInStep(dialog, MICROSOFT_PERSONAL_PROVIDER))
      await within(dialog).findByText('Etapa 3 de 3')
      await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
      expect(await within(dialog).findByText('Digite um nome para a conta.')).toBeInTheDocument()
      expect(client.cancelOAuthAccount).not.toHaveBeenCalled()
      await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir' }))
      await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
      // The same request id and session are used for the retry.
      const [first, second] = client.createOAuthAccount.mock.calls.map(([request]) => request)
      expect(second).toEqual(first)
    })

    it.each(['waiting', 'signed in'])('drops the session when the dialog is closed while %s', async (moment) => {
      const client = testClient()
      if (moment === 'waiting') client.finishOAuthAccount.mockImplementation(() => new Promise(() => undefined))
      const props = { client, accounts: [exampleAccount({ color: '#2563eb' })], onClose: vi.fn(), onCreated: vi.fn() }
      const view = render(<AddAccountDialog {...props} open />)
      const dialog = screen.getByRole('dialog', { name: 'Adicionar conta de e-mail' })
      await userEvent.click(await toSignInStep(dialog, MICROSOFT_WORK_PROVIDER))
      await within(dialog).findByText(moment === 'waiting' ? 'Conclua o login no navegador' : 'Etapa 3 de 3')
      view.rerender(<AddAccountDialog {...props} open={false} />)
      await waitFor(() => expect(client.cancelOAuthAccount).toHaveBeenCalledWith(SESSION))
    })

    it('renders the device code card and lets the user copy the code and open the verification page', async () => {
      const client = testClient()
      let resolveFinish!: (result: { kind: 'verified'; emailAddress: string }) => void
      client.beginOAuthAccount.mockResolvedValue({
        sessionId: SESSION,
        deviceCode: {
          userCode: 'TEST-CODE',
          verificationUri: 'https://www.microsoft.com/link',
          verificationUriComplete: 'https://www.microsoft.com/link?otc=TEST-CODE',
          expiresInSecs: 900,
        },
      })
      client.finishOAuthAccount.mockImplementation(() => new Promise((resolve) => { resolveFinish = resolve }))
      const writeText = vi.fn().mockResolvedValue(undefined)
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
      const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
      try {
        render(<AddAccountDialog open accounts={[]} client={client} onClose={vi.fn()} onCreated={vi.fn()} />)
        const dialog = screen.getByRole('dialog', { name: 'Adicionar conta de e-mail' })
        await userEvent.click(await toSignInStep(dialog, MICROSOFT_PERSONAL_PROVIDER))

        expect(await within(dialog).findByText('TEST-CODE')).toBeInTheDocument()
        await userEvent.click(within(dialog).getByRole('button', { name: 'Copiar código' }))
        expect(writeText).toHaveBeenCalledWith('TEST-CODE')
        expect(await within(dialog).findByRole('button', { name: 'Copiado' })).toBeInTheDocument()

        await userEvent.click(within(dialog).getByRole('button', { name: 'Abrir página de verificação' }))
        expect(openSpy).toHaveBeenCalledWith('https://www.microsoft.com/link?otc=TEST-CODE', '_blank', 'noopener,noreferrer')

        resolveFinish({ kind: 'verified', emailAddress: 'lin@outlook.com' })
        expect(await within(dialog).findByText('Etapa 3 de 3')).toBeInTheDocument()
      } finally {
        openSpy.mockRestore()
      }
    })
  })
})
