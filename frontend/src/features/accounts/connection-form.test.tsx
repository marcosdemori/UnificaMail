import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Account, ConnectionInput } from '@/generated/accounts'
import { UnificaMailClientError } from '@/lib/unificamail-client'
import type { AccountDraft } from './account-draft'
import { ConnectionForm } from './connection-form'
import { exampleAccount } from './test-fixtures'
import { ICLOUD_PROVIDER, MAIL_139_PROVIDER, NETEASE_126_PROVIDER, NETEASE_163_PROVIDER, NETEASE_YEAH_PROVIDER, QQ_PROVIDER, type MailProvider } from './providers'

type Submit = (connection: ConnectionInput, draft: AccountDraft) => Promise<void> | void

function renderForm(account: Account | null = null, onSubmit: Submit = vi.fn(), provider?: MailProvider) {
  const submit = vi.fn(onSubmit)
  const onReload = vi.fn()
  render(
    <ConnectionForm account={account} provider={provider} intro={{ title: 'Introdução', description: 'Introdução' }} submitLabel={account ? 'Salvar alterações' : 'Salvar conta'}
      submittingLabel="Salvando…" onSubmit={submit} onReload={onReload} onBusyChange={vi.fn()} onDirtyChange={vi.fn()} />,
  )
  return { submit, onReload }
}

function fillBasic() {
  for (const [label, value] of Object.entries({
    'Endereço de e-mail': 'me@example.com',
    'Host de IMAP': 'imap.example.com', 'Host de SMTP': 'smtp.example.com',
    'Nome de usuário de login de IMAP': 'receive@example.com', 'Nome de usuário de login de SMTP': 'send@example.com',
  })) fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

describe('connection form', () => {
  it('asks only for the connection, not the profile', () => {
    renderForm()
    expect(screen.queryByLabelText('Nome da conta')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Endereço de e-mail')).toBeInTheDocument()
  })

  it('keeps usernames empty while previewing and submitting the current email as their default', async () => {
    const { submit } = renderForm()
    const imapUsername = screen.getByLabelText('Nome de usuário de login de IMAP')
    const smtpUsername = screen.getByLabelText('Nome de usuário de login de SMTP')
    expect(imapUsername).toHaveAttribute('placeholder', 'Usa seu endereço de e-mail por padrão')
    expect(imapUsername).toHaveAccessibleDescription('Deixe em branco para usar seu endereço de e-mail.')
    for (const [label, value] of Object.entries({
      'Endereço de e-mail': ' first@example.com ', 'Host de IMAP': 'imap.example.com', 'Host de SMTP': 'smtp.example.com',
      'Senha de entrada e saída': 'synthetic-secret',
    })) fireEvent.change(screen.getByLabelText(label), { target: { value } })
    expect(imapUsername).toHaveAttribute('placeholder', 'first@example.com')
    fireEvent.change(screen.getByLabelText('Endereço de e-mail'), { target: { value: 'current@example.com' } })
    expect(imapUsername).toHaveAttribute('placeholder', 'current@example.com')
    expect(smtpUsername).toHaveAttribute('placeholder', 'current@example.com')
    expect(imapUsername).toHaveValue('')
    expect(smtpUsername).toHaveValue('')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar conta' }))
    const [connection, draft] = submit.mock.calls[0]
    expect(connection).toMatchObject({ imap: { username: 'current@example.com' }, smtp: { username: 'current@example.com' } })
    expect(draft.imap.username).toBe('')
    expect(draft.smtp.username).toBe('')
  })

  it('shows saved usernames on edit and uses the new email only after a username is cleared', async () => {
    const account = exampleAccount()
    const { submit } = renderForm(account)
    expect(screen.getByLabelText('Nome de usuário de login de IMAP')).toHaveValue(account.imap.username)
    expect(screen.getByLabelText('Nome de usuário de login de SMTP')).toHaveValue(account.smtp.username)
    fireEvent.change(screen.getByLabelText('Endereço de e-mail'), { target: { value: 'new@example.com' } })
    fireEvent.change(screen.getByLabelText('Nome de usuário de login de SMTP'), { target: { value: '' } })
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    expect(submit.mock.calls[0][0]).toMatchObject({
      imap: { username: account.imap.username }, smtp: { username: 'new@example.com' },
      authentication: { kind: 'password', mode: 'shared', password: { action: 'keep' } },
    })
  })

  it.each([QQ_PROVIDER, NETEASE_163_PROVIDER, NETEASE_126_PROVIDER, NETEASE_YEAH_PROVIDER, MAIL_139_PROVIDER, ICLOUD_PROVIDER])('keeps saved $id endpoints, login identities, credentials and proxy instead of reapplying its preset', async (provider) => {
    const account = exampleAccount({
      providerId: provider.id, emailAddress: `synthetic@${provider.preset!.domains[0]}`,
      imap: { host: 'imap.custom.example', port: 1993, tls: 'implicit', username: 'receive-identity@qq.com' },
      smtp: { host: 'smtp.custom.example', port: 1587, tls: 'startTls', username: 'send-identity@qq.com' },
      route: { kind: 'custom', proxyKind: 'httpConnect', host: 'proxy.example.com', port: 8080, dns: 'proxy', imageProxyDns: false, authentication: null },
    })
    const { submit } = renderForm(account, vi.fn(), provider)
    const advanced = screen.getByText('Configurações avançadas').closest('details')
    if (!advanced?.open) await userEvent.click(screen.getByText('Configurações avançadas'))
    expect(screen.getByLabelText('Host de IMAP')).toHaveValue(account.imap.host)
    expect(screen.getByLabelText('Host de SMTP')).toHaveValue(account.smtp.host)
    expect(screen.getByLabelText('Nome de usuário de login de IMAP')).toHaveValue(account.imap.username)
    expect(screen.getByLabelText('Nome de usuário de login de SMTP')).toHaveValue(account.smtp.username)
    expect(screen.getByLabelText('Host do proxy')).toHaveValue('proxy.example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    expect(submit).toHaveBeenCalledOnce()
    expect(submit.mock.calls[0][0]).toMatchObject({
      providerId: provider.id, emailAddress: account.emailAddress,
      imap: account.imap, smtp: account.smtp, route: account.route,
      authentication: { kind: 'password', mode: 'shared', password: { action: 'keep' } },
    })
  })

  it('round-trips a saved fastmail id, endpoints and separate credentials after its preset is removed', async () => {
    const savedAuth = exampleAccount().authentication
    const account = exampleAccount({
      providerId: 'fastmail', emailAddress: 'owner@fastmail.com',
      imap: { host: 'imap.fastmail.com', port: 993, tls: 'implicit', username: 'original-in' },
      smtp: { host: 'relay.example.com', port: 587, tls: 'startTls', username: 'original-out' },
      authentication: { ...savedAuth, mode: 'separate', smtp: { ...savedAuth.smtp, id: 'auth-out' } },
    })
    const { submit } = renderForm(account)
    expect(screen.getByLabelText('Host de IMAP')).toHaveValue(account.imap.host)
    expect(screen.getByLabelText('Host de SMTP')).toHaveValue(account.smtp.host)
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    expect(submit).toHaveBeenCalledOnce()
    expect(submit.mock.calls[0][0]).toMatchObject({
      providerId: 'fastmail', emailAddress: account.emailAddress, imap: account.imap, smtp: account.smtp,
      authentication: { kind: 'password', mode: 'separate', imapPassword: { action: 'keep' }, smtpPassword: { action: 'keep' } },
    })
  })

  it('uses app-password labels and placeholders for separate iCloud credentials', async () => {
    renderForm(null, vi.fn(), ICLOUD_PROVIDER)
    expect(screen.getByLabelText('Senha específica de app')).toHaveAttribute('placeholder', 'Digite sua senha específica de app')
    expect(screen.queryByLabelText('Código de autorização')).not.toBeInTheDocument()
    await userEvent.click(screen.getByText('Configurações avançadas'))
    await userEvent.click(screen.getByRole('radio', { name: 'Usar senhas separadas para entrada e saída' }))
    expect(screen.getByLabelText('Senha específica de app de entrada')).toHaveAttribute('placeholder', 'Digite sua senha específica de app')
    expect(screen.getByLabelText('Senha específica de app de saída')).toHaveAttribute('placeholder', 'Digite sua senha específica de app')
    expect(screen.queryByLabelText('Código de autorização de entrada')).not.toBeInTheDocument()
  })

  it.each([QQ_PROVIDER, NETEASE_163_PROVIDER, NETEASE_126_PROVIDER, NETEASE_YEAH_PROVIDER, MAIL_139_PROVIDER])('opens $id advanced settings and focuses a hidden field rejected by the backend', async (provider) => {
    const account = exampleAccount({ providerId: provider.id, emailAddress: `synthetic@${provider.preset!.domains[0]}` })
    renderForm(account, () => {
      throw new UnificaMailClientError({ code: 'validation', field: 'imap.host', message: 'Servidor inválido.' })
    }, provider)
    const summary = screen.getByText('Configurações avançadas')
    const details = summary.closest('details')
    expect(details).not.toHaveAttribute('open')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    const host = screen.getByLabelText('Host de IMAP')
    await waitFor(() => {
      expect(details).toHaveAttribute('open')
      expect(host).toBeVisible()
      expect(host).toHaveAttribute('aria-invalid', 'true')
      expect(host).toHaveFocus()
    })
  })

  it('lets a 139 user explicitly replace each login name without changing the mailbox address', async () => {
    const { submit } = renderForm(null, vi.fn(), MAIL_139_PROVIDER)
    expect(screen.getByText(MAIL_139_PROVIDER.setup!.emailHint)).toHaveTextContent('nas configurações Avançadas')
    expect(screen.getByText(MAIL_139_PROVIDER.setup!.credentialHint)).toHaveTextContent('90 dias')
    fireEvent.change(screen.getByLabelText('Endereço de e-mail'), { target: { value: 'synthetic@139.com' } })
    fireEvent.change(screen.getByLabelText('Código de autorização'), { target: { value: 'synthetic-code' } })
    await userEvent.click(screen.getByText('Configurações avançadas'))
    expect(screen.getByLabelText('Nome de usuário de login de IMAP')).toHaveValue('')
    expect(screen.getByLabelText('Nome de usuário de login de SMTP')).toHaveValue('')
    fireEvent.change(screen.getByLabelText('Nome de usuário de login de IMAP'), { target: { value: 'synthetic-phone-login' } })
    fireEvent.change(screen.getByLabelText('Nome de usuário de login de SMTP'), { target: { value: 'synthetic-outgoing-login' } })
    await userEvent.click(screen.getByRole('button', { name: 'Salvar conta' }))
    expect(submit.mock.calls[0][0]).toMatchObject({
      emailAddress: 'synthetic@139.com', providerId: '139',
      imap: { username: 'synthetic-phone-login' }, smtp: { username: 'synthetic-outgoing-login' },
    })
  })

  it('keeps the username default hint accessible alongside a field error', async () => {
    renderForm(exampleAccount(), () => {
      throw new UnificaMailClientError({ code: 'validation', field: 'imap.username', message: 'Nome de login inválido.' })
    })
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    const username = screen.getByLabelText('Nome de usuário de login de IMAP')
    expect(username).toHaveAttribute('aria-invalid', 'true')
    expect(username).toHaveAttribute('aria-describedby', 'imap.username-description imap.username-error')
    expect(username).toHaveAccessibleDescription(/Deixe em branco para usar seu endereço de e-mail\./)
    expect(document.getElementById('imap.username-error')).toBeInTheDocument()
  })

  it('submits shared credentials once, clears secret input while pending, and retains different login names', async () => {
    let finish!: () => void
    const { submit } = renderForm(null, () => new Promise<void>((resolve) => { finish = resolve }))
    fillBasic()
    fireEvent.change(screen.getByLabelText('Senha de entrada e saída'), { target: { value: 'synthetic-shared-secret' } })
    const save = screen.getByRole('button', { name: 'Salvar conta' })
    fireEvent.click(save)
    fireEvent.click(save)
    expect(submit).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText('Senha de entrada e saída')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Salvando…' })).toBeDisabled()
    const [connection, draft] = submit.mock.calls[0]
    expect(connection).not.toHaveProperty('displayName')
    expect(connection.authentication).toEqual({ kind: 'password', mode: 'shared', password: { action: 'replace', value: 'synthetic-shared-secret' } })
    if (!('imap' in connection)) throw new Error('IMAP fixture')
    expect(connection.imap.username).toBe('receive@example.com')
    expect(connection.smtp.username).toBe('send@example.com')
    // The caller gets the draft as submitted, so a wizard can come back to it.
    expect(draft.sharedPassword.value).toBe('synthetic-shared-secret')
    await act(async () => { finish() })
    expect(screen.getByRole('button', { name: 'Salvar conta' })).toBeEnabled()
  })

  it('switches to separate credentials without retaining the hidden shared secret', async () => {
    const user = userEvent.setup()
    const { submit } = renderForm()
    fillBasic()
    fireEvent.change(screen.getByLabelText('Senha de entrada e saída'), { target: { value: 'must-be-cleared' } })
    await user.click(screen.getByRole('radio', { name: 'Usar senhas separadas para entrada e saída' }))
    expect(screen.queryByLabelText('Senha de entrada e saída')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Senha de entrada'), { target: { value: 'receive-secret' } })
    fireEvent.change(screen.getByLabelText('Senha de saída'), { target: { value: 'send-secret' } })
    await user.click(screen.getByRole('button', { name: 'Salvar conta' }))
    expect(submit.mock.calls[0][0].authentication).toEqual({ kind: 'password', mode: 'separate', imapPassword: { action: 'replace', value: 'receive-secret' }, smtpPassword: { action: 'replace', value: 'send-secret' } })
  })

  it.each([NETEASE_163_PROVIDER, NETEASE_126_PROVIDER, NETEASE_YEAH_PROVIDER])('clears an in-flight $id authorization code and prevents duplicate submissions', async (provider) => {
    let finish!: () => void
    const { submit } = renderForm(null, () => new Promise<void>((resolve) => { finish = resolve }), provider)
    fireEvent.change(screen.getByLabelText('Endereço de e-mail'), { target: { value: `synthetic@${provider.preset!.domains[0]}` } })
    fireEvent.change(screen.getByLabelText('Código de autorização'), { target: { value: 'synthetic-authorization-code' } })
    const save = screen.getByRole('button', { name: 'Salvar conta' })
    fireEvent.click(save)
    fireEvent.click(save)
    expect(submit).toHaveBeenCalledOnce()
    expect(screen.getByLabelText('Código de autorização')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Salvando…' })).toBeDisabled()
    expect(submit.mock.calls[0][0].authentication).toEqual({ kind: 'password', mode: 'shared', password: { action: 'replace', value: 'synthetic-authorization-code' } })
    await act(async () => { finish() })
    expect(screen.getByRole('button', { name: 'Salvar conta' })).toBeEnabled()
  })

  it('edits with explicit keep actions without reading any password', async () => {
    const { submit } = renderForm(exampleAccount())
    expect(screen.queryByLabelText('Senha de entrada e saída')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    expect(submit.mock.calls[0][0]).toMatchObject({ emailAddress: 'work@example.com', authentication: { kind: 'password', mode: 'shared', password: { action: 'keep' } } })
  })

  it('shows conflict, clears a replacement password, and preserves non-sensitive edits', async () => {
    const user = userEvent.setup()
    const { onReload } = renderForm(exampleAccount(), () => {
      throw new UnificaMailClientError({ code: 'conflict', field: null, message: 'Essas configurações foram alteradas. Recarregue e tente novamente.' })
    })
    fireEvent.change(screen.getByLabelText('Host de IMAP'), { target: { value: 'imap.changed.example' } })
    await user.click(screen.getByRole('switch', { name: 'Substituir Senha de entrada e saída' }))
    fireEvent.change(screen.getByLabelText('Senha de entrada e saída'), { target: { value: 'new-synthetic-secret' } })
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    expect(await screen.findByText('Essas configurações foram alteradas. Recarregue e tente novamente.')).toBeInTheDocument()
    expect(screen.getByLabelText('Senha de entrada e saída')).toHaveValue('')
    expect(screen.getByLabelText('Host de IMAP')).toHaveValue('imap.changed.example')
    await user.click(screen.getByRole('button', { name: 'Recarregar configurações' }))
    expect(onReload).toHaveBeenCalledOnce()
  })

  it('does not submit invalid ports and clears secrets after validation failure', async () => {
    const { submit } = renderForm()
    fillBasic()
    fireEvent.change(screen.getByLabelText('Porta de IMAP'), { target: { value: '0' } })
    fireEvent.change(screen.getByLabelText('Senha de entrada e saída'), { target: { value: 'synthetic-secret' } })
    await userEvent.click(screen.getByRole('button', { name: 'Salvar conta' }))
    expect(submit).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Porta de IMAP')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Senha de entrada e saída')).toHaveValue('')
    expect(screen.getByLabelText('Endereço de e-mail')).toHaveValue('me@example.com')
  })

  it('shows a credential-store failure without claiming success', async () => {
    renderForm(exampleAccount(), () => {
      throw new UnificaMailClientError({ code: 'secretStoreLocked', message: 'O cofre de credenciais do sistema está bloqueado. Desbloqueie-o e tente novamente.', field: null })
    })
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(screen.getByText(/O cofre de credenciais do sistema está bloqueado/)).toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Salvar alterações' })).toBeEnabled()
  })

  it('starts from a resumed draft and shows an error passed in', () => {
    render(
      <ConnectionForm account={null} intro={{ title: 'Introdução', description: 'Introdução' }} submitLabel="Avançar" submittingLabel="Avançar"
        initialError={{ code: 'validation', field: 'imap.host', message: 'Não é possível usar este host.' }}
        initialDraft={{ ...(() => { const d = { emailAddress: 'me@example.com' }; return d })(), imap: { host: 'bad', port: '993', tls: 'implicit', username: 'me' }, smtp: { host: 'smtp.example.com', port: '465', tls: 'implicit', username: 'me' }, pop3: { host: '', port: '995', tls: 'implicit', username: '' }, pop3Smtp: false, pop3MarkHistoryRead: false, mode: 'shared', sharedPassword: { replace: true, value: '' }, imapPassword: { replace: true, value: '' }, smtpPassword: { replace: true, value: '' }, pop3Password: { replace: true, value: '' }, routeKind: 'direct', proxyKind: 'socks5', proxyHost: '', proxyPort: '1080', proxyAuth: false, proxyUsername: '', proxyPassword: { replace: true, value: '' }, imageProxyDns: false, confirmImageProxyDns: false }}
        onSubmit={vi.fn()} onBusyChange={vi.fn()} onDirtyChange={vi.fn()} />,
    )
    expect(screen.getByLabelText('Endereço de e-mail')).toHaveValue('me@example.com')
    expect(screen.getByLabelText('Host de IMAP')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Host de IMAP')).toHaveAccessibleDescription('Digite um nome de host ou endereço IP sem esquema, caminho, nome de usuário ou senha.')
  })

  it('revokes the image proxy switch on endpoint edits and allows an explicit new selection', async () => {
    const account = exampleAccount({ route: { kind: 'custom', proxyKind: 'socks5', host: 'proxy.example.com', port: 1080, dns: 'proxy', imageProxyDns: true, authentication: null } })
    const { submit } = renderForm(account)
    const toggle = screen.getByRole('switch', { name: 'Carregar imagens remotas por este proxy' })
    expect(toggle).toBeChecked()
    fireEvent.change(screen.getByLabelText('Host do proxy'), { target: { value: 'other.example.com' } })
    expect(toggle).not.toBeChecked()
    await userEvent.click(toggle)
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    expect(submit.mock.calls[0][0].route).toMatchObject({ host: 'other.example.com', imageProxyDns: true, confirmImageProxyDns: true })
  })
})


it('keeps OAuth authorization separate from password editors', async () => {
  const endpoint = { id: 'oauth-profile', generation: 1, credentialConfigured: true, trust: 'trusted' as const }
  const account = exampleAccount({ authentication: { kind: 'oauth2', configuration: { providerId: 'reviewed-provider', issuer: 'https://issuer.example', clientRegistrationId: 'registration', authorizationSubject: 'subject', targetMailboxResource: null }, state: 'connected', imap: endpoint, smtp: endpoint } })
  const { submit } = renderForm(account)
  expect(document.querySelector('input[type="password"]')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Salvar alterações' })).not.toBeInTheDocument()
  expect(screen.getByText('Esta conta faz login pelo seu provedor de e-mail. Ainda não é possível alterar suas configurações de conexão aqui.')).toBeInTheDocument()
  expect(submit).not.toHaveBeenCalled()
})
