import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { UnificaMailClient } from '@/lib/unificamail-client'
import type { CertificateDetails, ConnectionInput } from '@/generated/accounts'
import { AddAccountDialog } from './add-account-dialog'
import { changeDraftServer, initialDraft } from './account-draft'
import { GENERIC_PROVIDER } from './providers'
import { testClient } from './test-fixtures'

type Report = Awaited<ReturnType<UnificaMailClient['verifyDraftConnection']>>
const verificationId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const verified = { status: 'verified', stage: 'complete', code: null } as const
const sha256 = 'ab'.repeat(32)
const certificate: CertificateDetails = {
  problem: 'nameMismatch',
  subject: 'CN=*.example.com',
  issuer: 'CN=Example CA',
  names: ['*.example.com', 'example.com'],
  notBefore: '2026-07-01T00:00:00+00:00',
  notAfter: '2027-01-15T23:59:59+00:00',
  selfSigned: false,
  sha256,
}

async function openGenericForm(client: UnificaMailClient) {
  render(<AddAccountDialog client={client} accounts={[]} onClose={vi.fn()} onCreated={vi.fn()} open />)
  await userEvent.click(screen.getByRole('radio', { name: GENERIC_PROVIDER.name }))
  await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))
  fireEvent.change(screen.getByLabelText('Endereço de e-mail'), { target: { value: 'lin@corp.example.com' } })
  fireEvent.change(screen.getByLabelText('Host de IMAP'), { target: { value: 'imap.corp.example.com' } })
  fireEvent.change(screen.getByLabelText('Host de SMTP'), { target: { value: 'smtp.corp.example.com' } })
  fireEvent.change(screen.getByLabelText('Senha de entrada e saída'), { target: { value: 'synthetic-password' } })
}

function imapOf(client: UnificaMailClient, call: number) {
  const connection = vi.mocked(client.verifyDraftConnection).mock.calls[call][0] as ConnectionInput
  if (!('imap' in connection)) throw new Error('expected IMAP/SMTP')
  return connection.imap
}

describe('choosing no encryption', () => {
  it('needs an explicit confirmation and keeps the previous choice otherwise', async () => {
    const client = testClient()
    vi.mocked(client.verifyDraftConnection).mockResolvedValue({ verificationId, imap: verified, smtp: verified } satisfies Report)
    await openGenericForm(client)
    const security = screen.getByRole('combobox', { name: 'Segurança da conexão de IMAP' })

    await userEvent.click(security)
    await userEvent.click(await screen.findByRole('option', { name: 'Nenhuma' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Usar IMAP sem criptografia?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(security).toHaveTextContent('TLS')
    expect(screen.queryByText('Sem criptografia: sua senha e seus e-mails trafegam em texto simples.')).not.toBeInTheDocument()

    await userEvent.click(security)
    await userEvent.click(await screen.findByRole('option', { name: 'Nenhuma' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Usar sem criptografia' }))
    expect(security).toHaveTextContent('Nenhuma')
    expect(screen.getByText('Sem criptografia: sua senha e seus e-mails trafegam em texto simples.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    await waitFor(() => expect(client.verifyDraftConnection).toHaveBeenCalledTimes(1))
    expect(imapOf(client, 0).tls).toBe('none')
  })
})

describe('a refused server certificate', () => {
  it('is shown in a dialog and, once trusted, checked again with only that certificate', async () => {
    const client = testClient()
    const verify = vi.mocked(client.verifyDraftConnection)
      .mockResolvedValueOnce({ verificationId, imap: { status: 'failed', stage: 'tls', code: 'certificate', certificate }, smtp: verified })
      .mockResolvedValueOnce({ verificationId, imap: verified, smtp: verified })
    await openGenericForm(client)

    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Ver certificado' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Não foi possível verificar o certificado do servidor' })
    expect(within(dialog).getByText('Este certificado não foi emitido para imap.corp.example.com.')).toBeInTheDocument()
    expect(within(dialog).getByText('*.example.com, example.com')).toBeInTheDocument()
    expect(within(dialog).getByText(/^AB:AB:AB/)).toBeInTheDocument()
    expect(imapOf(client, 0).trustedCertificate).toBeUndefined()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Confiar neste certificado' }))
    await waitFor(() => expect(verify).toHaveBeenCalledTimes(2))
    expect(imapOf(client, 1).trustedCertificate).toBe(sha256)
    expect(await screen.findByText(/O certificado deste servidor é confiável \(impressão digital AB:AB:AB:AB:AB:AB:AB:AB…\)/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Deixar de confiar' }))
    expect(screen.queryByText(/O certificado deste servidor é confiável/)).not.toBeInTheDocument()
  })

  it('needs an explicit acknowledgement for a revoked certificate', async () => {
    const client = testClient()
    const verify = vi.mocked(client.verifyDraftConnection)
      .mockResolvedValueOnce({ verificationId, imap: { status: 'failed', stage: 'tls', code: 'certificate', certificate: { ...certificate, problem: 'revoked' } }, smtp: verified })
      .mockResolvedValueOnce({ verificationId, imap: verified, smtp: verified })
    await openGenericForm(client)
    await userEvent.click(screen.getByRole('button', { name: 'Testar login' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Ver certificado' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Este certificado apresenta um problema grave' })
    expect(within(dialog).getByText('Este certificado foi revogado pelo emissor.')).toBeInTheDocument()
    const trust = within(dialog).getByRole('button', { name: 'Confiar neste certificado' })
    expect(trust).toBeDisabled()
    await userEvent.click(within(dialog).getByRole('checkbox'))
    expect(trust).toBeEnabled()
    await userEvent.click(trust)
    await waitFor(() => expect(verify).toHaveBeenCalledTimes(2))
    expect(imapOf(client, 1).trustedCertificate).toBe(sha256)
  })

  it('stops being trusted when the server address, port or security changes', () => {
    const draft = changeDraftServer(initialDraft(null), 'imap', 'trustedCertificate', sha256)
    expect(draft.imap.trustedCertificate).toBe(sha256)
    expect(changeDraftServer(draft, 'imap', 'username', 'lin').imap.trustedCertificate).toBe(sha256)
    expect(changeDraftServer(draft, 'imap', 'host', 'imap.other.example').imap.trustedCertificate).toBeUndefined()
    expect(changeDraftServer(draft, 'imap', 'port', '994').imap.trustedCertificate).toBeUndefined()
    expect(changeDraftServer(draft, 'imap', 'tls', 'startTls').imap.trustedCertificate).toBeUndefined()
  })
})
