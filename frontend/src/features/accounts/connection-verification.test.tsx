import { act, render, screen } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { AccountConnectionVerification } from '@/generated/accounts'
import { UnificaMailClientError } from '@/lib/unificamail-client'
import type { Account } from '@/generated/accounts'
import type { UnificaMailClient } from '@/lib/unificamail-client'
import { ConnectionVerificationActions, ProtocolOutcome, VerificationHelp, VerificationNotice, VerificationSummary } from './connection-verification'
import { useConnectionVerification, verificationReport } from './use-connection-verification'
import { exampleAccount, testClient } from './test-fixtures'
import { FEISHU_PROVIDER, ICLOUD_PROVIDER, LARK_PROVIDER, MAIL_139_PROVIDER, NETEASE_126_PROVIDER, NETEASE_163_PROVIDER, NETEASE_YEAH_PROVIDER, QQ_PROVIDER } from './providers'

function report(accountId: string, revision: number): AccountConnectionVerification {
  return {
    accountId, revision,
    imap: { status: 'verified', stage: 'complete', code: null },
    smtp: { status: 'verified', stage: 'complete', code: null },
  }
}

/** What the account page spreads over its footer, method row and details, in one place. */
function Harness({ account, client }: { account: Account; client: UnificaMailClient }) {
  const verification = useConnectionVerification(account, client)
  return <>
    <ConnectionVerificationActions verification={verification} client={client} />
    <VerificationSummary state={verification.state} />
    <VerificationNotice state={verification.state} />
    <ProtocolOutcome state={verification.state} protocol="imap" />
    <ProtocolOutcome state={verification.state} protocol="smtp" />
    <VerificationHelp report={verificationReport(verification.state)} client={client} providerId={account.providerId} />
  </>
}

describe('account connection verification', () => {
  it('shows a short pass without implying that mail is delivered', async () => {
    const account = exampleAccount({ providerId: 'qq' })
    const client = testClient([account])
    render(<Harness account={account} client={client} />)
    await userEvent.click(screen.getByRole('button', { name: 'Verificar conexões de entrada e saída' }))
    expect(await screen.findByText('· Ambos aprovados')).toBeInTheDocument()
    expect(screen.getAllByText('Aprovado')).toHaveLength(2)
    expect(client.verifyAccountConnection).toHaveBeenCalledWith(account.id, account.revision, expect.any(AbortSignal))
    expect(client.queueSend).not.toHaveBeenCalled()
  })

  it('names the side that failed, with the reason in small red text and passed sides kept quiet', async () => {
    const account = exampleAccount()
    const client = testClient([account])
    client.verifyAccountConnection.mockResolvedValue({
      ...report(account.id, account.revision),
      imap: { status: 'failed', stage: 'connection', code: 'configuration' },
      smtp: { status: 'failed', stage: 'connection', code: 'secretStore' },
    })
    render(<Harness account={account} client={client} />)
    await userEvent.click(screen.getByRole('button', { name: 'Verificar conexões de entrada e saída' }))
    expect(await screen.findByText('· Falha em ambos')).toHaveClass('text-xs', 'text-destructive')
    for (const reason of ['As configurações de conexão não estão disponíveis. Edite a conexão e tente novamente.', 'O cofre de credenciais do sistema não está disponível. Desbloqueie-o e tente novamente.']) {
      expect(screen.getByText(reason)).toHaveClass('text-xs', 'text-destructive')
    }
    expect(screen.queryByText('Aprovado')).not.toBeInTheDocument()
  })

  it.each([QQ_PROVIDER, NETEASE_163_PROVIDER, NETEASE_126_PROVIDER, NETEASE_YEAH_PROVIDER, MAIL_139_PROVIDER])('keeps IMAP success distinct from SMTP authentication failure and offers $id authorization help', async (provider) => {
    const account = exampleAccount({ providerId: provider.id })
    const client = testClient([account])
    client.verifyAccountConnection.mockResolvedValue({
      ...report(account.id, account.revision),
      smtp: { status: 'failed', stage: 'authentication', code: 'authentication' },
    })
    render(<Harness account={account} client={client} />)
    await userEvent.click(screen.getByRole('button', { name: 'Verificar conexões de entrada e saída' }))
    expect(await screen.findByText('· Falha na saída')).toBeInTheDocument()
    expect(screen.getAllByText('Aprovado')).toHaveLength(1)
    expect(screen.getByText(provider.setup!.authenticationHelp)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Como obter um código de autorização' }))
    expect(client.openProviderHelp).toHaveBeenCalledWith(provider.id)
    expect(screen.queryByText('· Ambos aprovados')).not.toBeInTheDocument()
  })

  it.each([ICLOUD_PROVIDER, FEISHU_PROVIDER, LARK_PROVIDER])('offers $id app-password recovery when IMAP authentication fails without retrying or sending', async (provider) => {
    const account = exampleAccount({ providerId: provider.id })
    const client = testClient([account])
    client.verifyAccountConnection.mockResolvedValue({
      ...report(account.id, account.revision),
      imap: { status: 'failed', stage: 'authentication', code: 'authentication' },
    })
    render(<Harness account={account} client={client} />)
    await userEvent.click(screen.getByRole('button', { name: 'Verificar conexões de entrada e saída' }))
    expect(await screen.findByText('· Falha na entrada')).toBeInTheDocument()
    expect(screen.getAllByText('Aprovado')).toHaveLength(1)
    expect(screen.getByText(provider.setup!.authenticationHelp)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Como obter um código de autorização' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Como gerar uma senha específica de app' }))
    expect(client.openProviderHelp).toHaveBeenCalledExactlyOnceWith(provider.id)
    expect(client.verifyAccountConnection).toHaveBeenCalledExactlyOnceWith(account.id, account.revision, expect.any(AbortSignal))
    expect(client.verifyDraftConnection).not.toHaveBeenCalled()
    expect(client.queueSend).not.toHaveBeenCalled()
  })

  it.each([NETEASE_163_PROVIDER, NETEASE_126_PROVIDER, NETEASE_YEAH_PROVIDER])('explains a $id mailbox policy refusal separately from a rejected authorization code', async (provider) => {
    const account = exampleAccount({ providerId: provider.id })
    const client = testClient([account])
    client.verifyAccountConnection.mockResolvedValue({
      ...report(account.id, account.revision),
      imap: { status: 'failed', stage: 'mailbox', code: 'providerPolicy' },
    })
    render(<Harness account={account} client={client} />)
    await userEvent.click(screen.getByRole('button', { name: 'Verificar conexões de entrada e saída' }))
    expect(await screen.findByText('· Falha na entrada')).toBeInTheDocument()
    expect(screen.getAllByText('Aprovado')).toHaveLength(1)
    expect(screen.getByText(provider.setup!.providerPolicyHelp!)).toBeInTheDocument()
    expect(screen.queryByText(provider.setup!.authenticationHelp)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Como obter um código de autorização' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ver ajuda oficial' }))
    expect(client.openProviderHelp).toHaveBeenCalledWith(provider.id)
    expect(client.verifyAccountConnection).toHaveBeenCalledOnce()
    expect(client.queueSend).not.toHaveBeenCalled()
  })

  it('keeps a provider policy failure actionable without guessing a provider for a manual account', async () => {
    const account = exampleAccount()
    const client = testClient([account])
    client.verifyAccountConnection.mockResolvedValue({
      ...report(account.id, account.revision),
      imap: { status: 'failed', stage: 'mailbox', code: 'providerPolicy' },
    })
    render(<Harness account={account} client={client} />)
    await userEvent.click(screen.getByRole('button', { name: 'Verificar conexões de entrada e saída' }))
    expect(await screen.findByText('· Falha na entrada')).toBeInTheDocument()
    expect(screen.getByText('Aprovado')).toBeInTheDocument()
    expect(screen.getByText(/A política de segurança do provedor de e-mail bloqueou esta conexão/)).toHaveClass('text-destructive')
    expect(screen.queryByRole('button', { name: 'Ver ajuda oficial' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Como obter um código de autorização' })).not.toBeInTheDocument()
    expect(client.openProviderHelp).not.toHaveBeenCalled()
  })

  it('prioritizes provider policy guidance when the other protocol also rejects authentication', async () => {
    const provider = NETEASE_163_PROVIDER
    const account = exampleAccount({ providerId: provider.id })
    const client = testClient([account])
    client.verifyAccountConnection.mockResolvedValue({
      ...report(account.id, account.revision),
      imap: { status: 'failed', stage: 'mailbox', code: 'providerPolicy' },
      smtp: { status: 'failed', stage: 'authentication', code: 'authentication' },
    })
    render(<Harness account={account} client={client} />)
    await userEvent.click(screen.getByRole('button', { name: 'Verificar conexões de entrada e saída' }))
    expect(await screen.findByText(provider.setup!.providerPolicyHelp!)).toBeInTheDocument()
    expect(screen.queryByText(provider.setup!.authenticationHelp)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Como obter um código de autorização' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ver ajuda oficial' })).toBeInTheDocument()
  })

  it('cancels the request and ignores a successful reply arriving after cancellation', async () => {
    const account = exampleAccount()
    const client = testClient([account])
    let resolve!: (value: AccountConnectionVerification) => void
    client.verifyAccountConnection.mockImplementation(() => new Promise((done) => { resolve = done }))
    render(<Harness account={account} client={client} />)
    await userEvent.click(screen.getByRole('button', { name: 'Verificar conexões de entrada e saída' }))
    const signal = client.verifyAccountConnection.mock.calls[0][2]
    expect(signal?.aborted).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar verificação' }))
    expect(signal?.aborted).toBe(true)
    expect(screen.getByRole('status')).toHaveTextContent('Verificação cancelada')
    await act(async () => { resolve(report(account.id, account.revision)) })
    expect(screen.getByRole('status')).toHaveTextContent('Verificação cancelada')
    expect(screen.queryByText('· Ambos aprovados')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Verificar conexões de entrada e saída' })).toBeEnabled()
  })

  it('cancels the old revision and ignores its reply when the saved configuration changes', async () => {
    const account = exampleAccount()
    const next = { ...account, revision: account.revision + 1 }
    const client = testClient([account])
    let resolve!: (value: AccountConnectionVerification) => void
    client.verifyAccountConnection.mockImplementationOnce(() => new Promise((done) => { resolve = done }))
    const { rerender } = render(<Harness account={account} client={client} />)
    await userEvent.click(screen.getByRole('button', { name: 'Verificar conexões de entrada e saída' }))
    const signal = client.verifyAccountConnection.mock.calls[0][2]
    rerender(<Harness account={next} client={client} />)
    expect(signal?.aborted).toBe(true)
    await act(async () => { resolve(report(account.id, account.revision)) })
    expect(screen.queryByText('· Ambos aprovados')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Verificar conexões de entrada e saída' }))
    expect(await screen.findByText('· Ambos aprovados')).toBeInTheDocument()
    expect(client.verifyAccountConnection.mock.calls[1]).toEqual([next.id, next.revision, expect.any(AbortSignal)])
  })

  it('cancels an in-flight request when the connection view is closed', async () => {
    const account = exampleAccount()
    const client = testClient([account])
    client.verifyAccountConnection.mockImplementation(() => new Promise(() => undefined))
    const { unmount } = render(<Harness account={account} client={client} />)
    await userEvent.click(screen.getByRole('button', { name: 'Verificar conexões de entrada e saída' }))
    const signal = client.verifyAccountConnection.mock.calls[0][2]
    unmount()
    expect(signal?.aborted).toBe(true)
  })

  it('refuses a report for a different saved configuration', async () => {
    const account = exampleAccount()
    const client = testClient([account])
    client.verifyAccountConnection.mockResolvedValue(report(account.id, account.revision + 1))
    render(<Harness account={account} client={client} />)
    await userEvent.click(screen.getByRole('button', { name: 'Verificar conexões de entrada e saída' }))
    expect(await screen.findByText('As configurações mudaram. Verifique a conexão atual novamente.')).toBeInTheDocument()
    expect(screen.queryByText('· Ambos aprovados')).not.toBeInTheDocument()
  })

  it('does not render raw failure messages returned by the transport', async () => {
    const account = exampleAccount()
    const client = testClient([account])
    client.verifyAccountConnection.mockRejectedValue(new UnificaMailClientError({ code: 'internal', field: null, message: 'PRIVATE_SYNTHETIC_SERVER_RESPONSE' }))
    render(<Harness account={account} client={client} />)
    await userEvent.click(screen.getByRole('button', { name: 'Verificar conexões de entrada e saída' }))
    expect(await screen.findByRole('status')).not.toHaveTextContent('PRIVATE_SYNTHETIC_SERVER_RESPONSE')
    expect(screen.getByRole('status')).not.toBeEmptyDOMElement()
    expect(screen.queryByText('· Ambos aprovados')).not.toBeInTheDocument()
  })
})
