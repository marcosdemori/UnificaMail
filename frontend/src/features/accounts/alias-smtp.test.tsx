import { fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { render, screen, waitFor, within } from '@/test/render'
import type { Account, IdentitySmtpSummary, SenderIdentity } from '@/generated/accounts'
import { UnificaMailClientError } from '@/lib/unificamail-client'
import { exampleAccount, testClient } from './test-fixtures'
import { SenderAddresses } from './sender-addresses'

const account = exampleAccount()
const configured: IdentitySmtpSummary = {
  host: 'relay.example.com', port: 587, tls: 'startTls', username: 'sales', passwordConfigured: true, trust: 'trusted',
}
const alias: SenderIdentity = {
  id: 'id-sales', accountId: account.id, address: 'sales@example.com', senderName: null, replyTo: null, bcc: [],
  signature: { mode: 'followAccount' }, smtp: configured, sentFolder: null, template: [], isWildcard: false, isPrimary: false,
  isDefault: false, hidden: false,
}
const primary = { ...alias, id: null, isPrimary: true, address: account.emailAddress, smtp: null, isDefault: true }
const target = { accountId: account.id, identityId: alias.id! }
const changeInput = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const click = async (name: string) => userEvent.click(await screen.findByRole('button', { name }))

function setup(rows: SenderIdentity[] = [primary, alias], owner: Account = account) {
  const client = testClient([owner])
  client.listIdentities.mockResolvedValue(rows)
  client.saveIdentity.mockResolvedValue(rows)
  client.saveIdentitySmtp.mockResolvedValue(rows)
  client.removeIdentitySmtp.mockResolvedValue([primary, { ...alias, smtp: null }])
  render(<SenderAddresses account={owner} client={client} />)
  return client
}

it('saves a new address and retries its separate server without adding a second alias', async () => {
  const client = setup([primary])
  client.listFolders.mockResolvedValue([{
    id: 'project', accountId: account.id, parentId: null, role: 'other', name: 'Project', selectable: true,
    countsKnown: false, unreadCount: 0, totalCount: 0, archivedCount: 0, origin: 'remote', archivedUnreadCount: 0,
  }])
  client.saveIdentity.mockResolvedValue([primary, { ...alias, smtp: null }])
  client.saveIdentitySmtp.mockRejectedValueOnce(new UnificaMailClientError({ code: 'storageUnavailable', message: '', field: null }))
  await click('Adicionar alias')
  changeInput('Endereço de e-mail', alias.address)
  await userEvent.click(screen.getByRole('combobox', { name: 'Cópia de enviados' }))
  await userEvent.click(await screen.findByRole('option', { name: 'Project' }))
  expect(screen.getByText('Usar o servidor de saída da conta')).toBeVisible()
  await click('Configurar separadamente')
  changeInput('Host de SMTP', 'out.example.com')
  changeInput('Senha de saída', 'auth-code')
  await click('Salvar')
  expect(await screen.findByText('O endereço foi salvo. Não foi possível salvar as configurações do servidor de saída.')).toBeVisible()
  expect(client.saveIdentitySmtp).toHaveBeenCalledWith({
    ...target, smtp: { host: 'out.example.com', username: alias.address, tls: 'implicit', port: 465 },
    password: { action: 'replace', value: 'auth-code' },
  })
  expect(screen.getByLabelText('Senha de saída')).toHaveValue('')
  expect(client.saveIdentity.mock.lastCall?.[0].sentFolder).toBe('project')
  const folder = screen.getByRole('combobox', { name: 'Cópia de enviados' })
  folder.focus()
  await userEvent.keyboard('{ArrowDown}')
  await userEvent.click(await screen.findByRole('option', { name: 'Padrão' }))
  changeInput('Senha de saída', 'corrected-code')
  await click('Salvar')
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(client.saveIdentity.mock.lastCall?.[0].id).toBe(alias.id)
  expect(client.saveIdentity.mock.lastCall?.[0].sentFolder).toBeNull()
  expect(client.saveIdentitySmtp.mock.lastCall?.[0].password).toEqual({ action: 'replace', value: 'corrected-code' })
})

it.each([false, true])('edits a configured server, replace=%s, dropping a pin on host change', async (replace) => {
  const client = setup([primary, { ...alias, smtp: { ...configured, trustedCertificate: 'ab'.repeat(32) } }])
  expect(await screen.findByText('relay.example.com:587 · Senha definida')).toBeVisible()
  await click('Editar sales@example.com')
  expect(screen.queryByLabelText('Senha de saída')).not.toBeInTheDocument()
  changeInput('Host de SMTP', 'new.example.com')
  if (replace) {
    await userEvent.click(screen.getByRole('switch', { name: 'Substituir Senha de saída' }))
    changeInput('Senha de saída', 'replacement')
  }
  await click('Salvar')
  await waitFor(() => expect(client.saveIdentitySmtp).toHaveBeenCalledWith({
    ...target, smtp: { host: 'new.example.com', port: 587, tls: 'startTls', username: 'sales' },
    password: replace ? { action: 'replace', value: 'replacement' } : { action: 'keep' },
  }))
})

it('asks before removing an existing endpoint and commits the choice on Save', async () => {
  const client = setup()
  await click('Editar sales@example.com')
  await click('Remover servidor separado')
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }))
  expect(screen.getByLabelText('Host de SMTP')).toBeVisible()
  await click('Remover servidor separado')
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remover servidor separado' }))
  expect(screen.getByText('Usar o servidor de saída da conta')).toBeVisible()
  expect(client.removeIdentitySmtp).not.toHaveBeenCalled()
  await click('Salvar')
  await waitFor(() => expect(client.removeIdentitySmtp).toHaveBeenCalledWith(target))
})

it('verifies the saved endpoint and requires explicit certificate trust', async () => {
  const client = setup()
  const sha256 = 'ab'.repeat(32)
  client.verifyIdentitySmtp.mockResolvedValueOnce({
    status: 'failed', stage: 'tls', code: 'certificate', certificate: {
      problem: 'revoked', subject: 'CN=relay', issuer: 'CN=test', names: [], notBefore: '', notAfter: '', selfSigned: false, sha256,
    },
  }).mockResolvedValueOnce({ status: 'verified', stage: 'complete', code: null })
  await click('Verificar login')
  expect(client.verifyIdentitySmtp).toHaveBeenCalledWith(target, expect.any(AbortSignal))
  await click('Ver certificado')
  const prompt = within(await screen.findByRole('alertdialog'))
  const trust = prompt.getByRole('button', { name: 'Confiar neste certificado' })
  expect(trust).toBeDisabled()
  await userEvent.click(prompt.getByRole('checkbox'))
  await userEvent.click(trust)
  expect(client.saveIdentitySmtp).toHaveBeenCalledWith({
    ...target, smtp: { host: configured.host, port: 587, tls: 'startTls', username: 'sales', trustedCertificate: sha256 }, password: { action: 'keep' },
  })
  await click('Verificar login')
  expect(await screen.findByText('Aprovado')).toBeVisible()
})

it.each(['host', 'port'] as const)('requires fresh plaintext approval when the saved %s changes', async (field) => {
  const smtp = { ...configured, tls: 'none' as const }
  const client = setup([primary, { ...alias, smtp }])
  await click('Editar sales@example.com')
  const next = field === 'host' ? { host: 'new.example.com' } : { port: 2525 }
  changeInput(field === 'host' ? 'Host de SMTP' : 'Porta de SMTP', String(next.host ?? next.port))
  await click('Salvar')
  const confirm = within(await screen.findByRole('alertdialog'))
  expect(confirm.getByText(`${next.host ?? smtp.host}:${next.port ?? smtp.port}`)).toBeVisible()
  await userEvent.click(confirm.getByRole('button', { name: 'Cancelar' }))
  expect(client.saveIdentitySmtp).not.toHaveBeenCalled()
  await click('Salvar')
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Usar sem criptografia' }))
  await click('Salvar')
  await waitFor(() => expect(client.saveIdentitySmtp).toHaveBeenCalledWith({
    ...target, password: { action: 'keep' },
    smtp: { host: smtp.host, port: smtp.port, tls: 'none', username: smtp.username, ...next },
  }))
})

it('only enables plaintext after confirmation', async () => {
  setup()
  await click('Editar sales@example.com')
  const security = screen.getByRole('combobox', { name: /Segurança da conexão de SMTP/ })
  await userEvent.click(security)
  await userEvent.click(await screen.findByRole('option', { name: 'Nenhuma' }))
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }))
  expect(security).toHaveTextContent('STARTTLS')
  await userEvent.click(security)
  await userEvent.click(await screen.findByRole('option', { name: 'Nenhuma' }))
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Usar sem criptografia' }))
  expect(await screen.findByText('Sem criptografia: sua senha e seus e-mails trafegam em texto simples.')).toBeVisible()
})

it.each(['primary', 'ews'])('hides separate SMTP settings for %s', async (kind) => {
  const ews: Account = { ...account, backend: 'ews', ews: { url: 'https://exchange.test/', username: 'work' } }
  setup([primary, { ...alias, smtp: null }], kind === 'ews' ? ews : account)
  await click(kind === 'ews' ? 'Editar sales@example.com' : 'Editar work@example.com')
  expect(screen.queryByText('Usar o servidor de saída da conta')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Configurar separadamente' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Verificar login' })).not.toBeInTheDocument()
})
