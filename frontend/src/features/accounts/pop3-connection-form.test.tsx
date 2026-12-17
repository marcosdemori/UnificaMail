import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ConnectionInput } from '@/generated/accounts'
import { UnificaMailClientError } from '@/lib/unificamail-client'
import { Pop3ConnectionForm } from './pop3-connection-form'
import { POP3_PROVIDER } from './providers'
import { examplePop3Account, testClient } from './test-fixtures'

const props = () => ({
  submitLabel: 'Avançar', submittingLabel: 'Salvando…',
  onBusyChange: vi.fn(), onDirtyChange: vi.fn(),
})

function field(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

function fillReceiveOnly(password = 'synthetic-secret', email = 'me@pop3.example.com') {
  field('Endereço de e-mail', email)
  field('Host de POP3', 'pop3.example.com')
  field('Senha de recebimento', password)
}

describe('POP3 connection form', () => {
  it('builds a receive-only connection by default, with no outgoing server', async () => {
    const client = testClient()
    const onSubmit = vi.fn()
    render(<Pop3ConnectionForm client={client} account={null} provider={POP3_PROVIDER} {...props()} onSubmit={onSubmit} />)

    fillReceiveOnly()
    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
    const connection = onSubmit.mock.calls[0][0] as ConnectionInput & { pop3: Record<string, unknown> }
    expect(connection).toMatchObject({
      emailAddress: 'me@pop3.example.com', providerId: 'pop3', backend: 'pop3',
      pop3: {
        host: 'pop3.example.com', port: 995, tls: 'implicit', username: 'me@pop3.example.com',
        leaveOnServer: 'keepForever', deleteOnServerWhenDeletedLocally: false,
        // The one-time history option is off unless the user turns it on.
        markHistoryReadOnFirstSync: false,
      },
      authentication: { kind: 'password', mode: 'pop3', password: { action: 'replace', value: 'synthetic-secret' }, smtpPassword: null },
      route: { kind: 'inherit' },
    })
    expect(connection).not.toHaveProperty('smtp')
    expect(connection).not.toHaveProperty('imap')
  })

  it('offers the first-sync history option and sends it when chosen', async () => {
    const client = testClient()
    const onSubmit = vi.fn()
    render(<Pop3ConnectionForm client={client} account={null} provider={POP3_PROVIDER} {...props()} onSubmit={onSubmit} />)

    // The form is where a new account decides this, because the first round
    // starts as soon as the account exists.
    const toggle = screen.getByRole('switch', { name: 'Marcar histórico como lido' })
    expect(toggle).not.toBeChecked()
    fillReceiveOnly()
    await userEvent.click(toggle)
    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
    const connection = onSubmit.mock.calls[0][0] as ConnectionInput & { pop3: Record<string, unknown> }
    expect(connection.pop3.markHistoryReadOnFirstSync).toBe(true)
  })

  it('adds an outgoing server only after the switch is turned on', async () => {
    const client = testClient()
    const onSubmit = vi.fn()
    render(<Pop3ConnectionForm client={client} account={null} provider={POP3_PROVIDER} {...props()} onSubmit={onSubmit} />)

    fillReceiveOnly()
    // The form says what receive-only means before the switch is touched.
    expect(screen.getByText('Somente recebimento: você não pode enviar, responder nem encaminhar por esta caixa de correio, e ela nunca aparece na lista de remetentes.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('switch', { name: 'Enviar com SMTP' }))
    field('Host de SMTP', 'smtp.example.com')
    field('Senha de saída', 'synthetic-send-secret')
    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
    const connection = onSubmit.mock.calls[0][0] as ConnectionInput & { smtp: Record<string, unknown> }
    // The outgoing server keeps the same default as an IMAP account's SMTP side.
    expect(connection.smtp).toMatchObject({ host: 'smtp.example.com', port: 465, tls: 'implicit', username: 'me@pop3.example.com' })
    expect(connection.authentication).toMatchObject({ mode: 'pop3', smtpPassword: { action: 'replace', value: 'synthetic-send-secret' } })
  })

  it('refuses an outgoing server without its password', async () => {
    const client = testClient()
    const onSubmit = vi.fn()
    render(<Pop3ConnectionForm client={client} account={null} provider={POP3_PROVIDER} {...props()} onSubmit={onSubmit} />)

    fillReceiveOnly()
    await userEvent.click(screen.getByRole('switch', { name: 'Enviar com SMTP' }))
    field('Host de SMTP', 'smtp.example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))

    expect(screen.getAllByText('Digite novamente a senha ou o código de autorização. Deixar em branco não substituirá as credenciais salvas.').length).toBeGreaterThan(0)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('reports the POP3 host field instead of sending', async () => {
    const client = testClient()
    const onSubmit = vi.fn()
    render(<Pop3ConnectionForm client={client} account={null} provider={POP3_PROVIDER} {...props()} onSubmit={onSubmit} />)

    field('Endereço de e-mail', 'me@pop3.example.com')
    field('Host de POP3', 'pop3://bad host')
    field('Senha de recebimento', 'synthetic-secret')
    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))

    expect(screen.getByLabelText('Host de POP3')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getAllByText('Digite um nome de host ou endereço IP sem esquema, caminho, nome de usuário ou senha.').length).toBeGreaterThan(0)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('refuses an unencrypted endpoint that the user has not confirmed', async () => {
    const client = testClient()
    const onSubmit = vi.fn()
    render(<Pop3ConnectionForm client={client} account={null} provider={POP3_PROVIDER} {...props()} onSubmit={onSubmit}
      initialDraft={{
        emailAddress: 'me@pop3.example.com', imap: { host: '', port: '993', tls: 'implicit', username: '' },
        smtp: { host: 'smtp.example.com', port: '587', tls: 'startTls', username: '' },
        pop3: { host: 'pop3.example.com', port: '110', tls: 'none', username: '' },
        pop3Smtp: false, pop3MarkHistoryRead: false, mode: 'shared', sharedPassword: { replace: true, value: '' }, imapPassword: { replace: true, value: '' },
        smtpPassword: { replace: true, value: '' }, pop3Password: { replace: true, value: 'synthetic-secret' },
        routeKind: 'direct', proxyKind: 'socks5', proxyHost: '', proxyPort: '1080', proxyAuth: false,
        proxyUsername: '', proxyPassword: { replace: true, value: '' }, imageProxyDns: false, confirmImageProxyDns: false,
      }} />)

    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))
    expect(screen.getByText('Sem criptografia: sua senha e seus e-mails trafegam em texto simples.')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('asks for confirmation before switching a POP3 server to no encryption', async () => {
    const client = testClient()
    render(<Pop3ConnectionForm client={client} account={null} provider={POP3_PROVIDER} {...props()} onSubmit={vi.fn()} />)

    await userEvent.click(screen.getByRole('combobox', { name: 'Segurança da conexão de POP3' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Nenhuma' }))

    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('Usar POP3 sem criptografia?')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByRole('combobox', { name: 'Segurança da conexão de POP3' })).toHaveTextContent('TLS')
  })

  it('keeps the saved server-copy policy and stored credentials when the endpoint is edited', async () => {
    const account = examplePop3Account({
      pop3: {
        host: 'pop3.example.com', port: 995, tls: 'implicit', username: 'me',
        leaveOnServer: 'deleteAfterDays', leaveOnServerDays: 7, deleteOnServerWhenDeletedLocally: true, supportsUidl: true,
        markHistoryReadOnFirstSync: false,
      },
    })
    const client = testClient([account])
    const onSubmit = vi.fn()
    render(<Pop3ConnectionForm client={client} account={account} {...props()} onSubmit={onSubmit} />)

    field('Host de POP3', 'pop3.new.example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
    const connection = onSubmit.mock.calls[0][0] as ConnectionInput & { pop3: Record<string, unknown> }
    expect(connection.pop3).toMatchObject({
      host: 'pop3.new.example.com', leaveOnServer: 'deleteAfterDays', leaveOnServerDays: 7, deleteOnServerWhenDeletedLocally: true,
    })
    expect(connection.authentication).toMatchObject({ mode: 'pop3', password: { action: 'keep' }, smtpPassword: null })
  })

  it('tests only the receiving server when no outgoing server is set', async () => {
    const client = testClient()
    render(<Pop3ConnectionForm client={client} account={null} provider={POP3_PROVIDER} {...props()} onSubmit={vi.fn()} />)

    fillReceiveOnly()
    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))

    await waitFor(() => expect(client.verifyDraftConnection).toHaveBeenCalledOnce())
    const connection = vi.mocked(client.verifyDraftConnection).mock.calls[0][0] as ConnectionInput & { backend: string; pop3: Record<string, unknown> }
    expect(connection.backend).toBe('pop3')
    expect(connection).not.toHaveProperty('smtp')
  })

  it('asks before a new receive server deletes mail that exists only here, then resends the same draft', async () => {
    const account = examplePop3Account()
    const client = testClient([account])
    // The core refuses the first attempt and names how many local-only messages are at stake.
    const onSubmit = vi.fn()
      .mockRejectedValueOnce(new UnificaMailClientError({
        code: 'authoritativeDestroyConfirmationRequired', message: '', field: null, affectedCount: 12,
      }))
      .mockResolvedValueOnce(undefined)
    render(<Pop3ConnectionForm client={client} account={account} {...props()} onSubmit={onSubmit} />)

    field('Host de POP3', 'pop3.other.example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))

    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/12 mensagens nesta conta existem apenas neste computador/)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Excluir estas mensagens e continuar' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2))
    // The password was already sent and cleared from the visible form; the
    // confirmation carries the exact same connection.
    expect(onSubmit.mock.calls[1][0]).toEqual(onSubmit.mock.calls[0][0])
    expect(onSubmit.mock.calls[1][2]).toEqual({ confirmAuthoritativeDestroy: true })
  })

  it('keeps the account when the source change is not confirmed', async () => {
    const account = examplePop3Account()
    const onSubmit = vi.fn().mockRejectedValue(new UnificaMailClientError({
      code: 'authoritativeDestroyConfirmationRequired', message: '', field: null, affectedCount: 3,
    }))
    render(<Pop3ConnectionForm client={testClient([account])} account={account} {...props()} onSubmit={onSubmit} />)

    field('Host de POP3', 'pop3.other.example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))
    const dialog = await screen.findByRole('alertdialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(onSubmit).toHaveBeenCalledOnce()
  })
})
