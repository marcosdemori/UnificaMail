import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { CertificateDetails, ConnectionInput } from '@/generated/accounts'
import { EwsConnectionForm } from './ews-connection-form'
import { testClient } from './test-fixtures'

const props = () => ({ submitLabel: 'Avançar', submittingLabel: 'Salvando…', onBusyChange: vi.fn(), onDirtyChange: vi.fn(), onSubmit: vi.fn() })
const verificationId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const unused = { status: 'verified', stage: 'complete', code: null } as const
const sha256 = 'ab'.repeat(32)
const certificate: CertificateDetails = {
  problem: 'untrustedIssuer', subject: 'CN=mail.corp.example', issuer: 'CN=mail.corp.example', names: ['mail.corp.example'],
  notBefore: '', notAfter: '', selfSigned: true, sha256,
}

function fill(url: string) {
  fireEvent.change(screen.getByLabelText('Endereço de e-mail'), { target: { value: 'alice@corp.example' } })
  fireEvent.change(screen.getByLabelText('URL do servidor Exchange'), { target: { value: url } })
  fireEvent.change(screen.getByLabelText('Nome de login'), { target: { value: 'CORP\\alice' } })
  fireEvent.change(screen.getByLabelText('Senha do Exchange'), { target: { value: 'synthetic-secret' } })
}

function ewsOf(call: unknown[]) {
  const connection = call[0] as ConnectionInput
  if (!('ews' in connection)) throw new Error('expected Exchange')
  return connection.ews
}

describe('self-hosted Exchange connection security', () => {
  it('asks before using a plain http address and keeps the choice for that address', async () => {
    const client = testClient()
    client.verifyDraftConnection.mockResolvedValue({ verificationId, imap: unused, smtp: unused, ews: unused })
    render(<EwsConnectionForm {...props()} account={null} client={client} />)
    await userEvent.click(screen.getByRole('button', { name: 'Inserir URL do servidor manualmente' }))
    fill('http://mail.corp.example/EWS/Exchange.asmx')
    expect(screen.getByText('Sem criptografia: este é um endereço http, portanto o login e os e-mails trafegam em texto simples.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Usar Exchange sem criptografia?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(client.verifyDraftConnection).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Usar sem criptografia' }))
    await waitFor(() => expect(client.verifyDraftConnection).toHaveBeenCalledTimes(1))
    expect(ewsOf(client.verifyDraftConnection.mock.calls[0]).url).toBe('http://mail.corp.example/EWS/Exchange.asmx')

    // Confirmed once for this address: no second dialog.
    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    await waitFor(() => expect(client.verifyDraftConnection).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('trusts a refused certificate and checks again with it', async () => {
    const client = testClient()
    client.verifyDraftConnection
      .mockResolvedValueOnce({ verificationId, imap: unused, smtp: unused, ews: { status: 'failed', stage: 'tls', code: 'certificate', certificate } })
      .mockResolvedValueOnce({ verificationId, imap: unused, smtp: unused, ews: unused })
    render(<EwsConnectionForm {...props()} account={null} client={client} />)
    await userEvent.click(screen.getByRole('button', { name: 'Inserir URL do servidor manualmente' }))
    fill('https://mail.corp.example/EWS/Exchange.asmx')
    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Ver certificado' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confiar neste certificado' }))
    await waitFor(() => expect(client.verifyDraftConnection).toHaveBeenCalledTimes(2))
    expect(ewsOf(client.verifyDraftConnection.mock.calls[1]).trustedCertificate).toBe(sha256)
    expect(await screen.findByText(/O certificado deste servidor é confiável/)).toBeInTheDocument()

    // A different address does not inherit the trust.
    fireEvent.change(screen.getByLabelText('URL do servidor Exchange'), { target: { value: 'https://other.corp.example/EWS/Exchange.asmx' } })
    expect(screen.queryByText(/O certificado deste servidor é confiável/)).not.toBeInTheDocument()
  })
})
