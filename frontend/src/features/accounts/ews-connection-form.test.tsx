import { act, fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { EwsSettingsDiscovery } from '@/generated/accounts'
import { EwsConnectionForm } from './ews-connection-form'
import { ConnectionForm } from './connection-form'
import { AddAccountDialog } from './add-account-dialog'
import { exampleAccount, testClient } from './test-fixtures'

const ews = { url: 'https://mail.example.com/EWS/Exchange.asmx', username: 'EXAMPLE\\alice' }
const found: EwsSettingsDiscovery = { status: 'found', endpoint: ews, source: 'https://autodiscover.example.com/autodiscover/autodiscover.xml', targetGrant: null }
const props = () => ({ submitLabel: 'Avançar', submittingLabel: 'Salvando…', onBusyChange: vi.fn(), onDirtyChange: vi.fn(), onSubmit: vi.fn() })

function address(value = 'alice@example.com') { fireEvent.change(screen.getByLabelText('Endereço de e-mail'), { target: { value } }) }

describe('independent self-hosted Exchange setup', () => {
  it('keeps the original IMAP/SMTP path manual and never starts Exchange discovery', async () => {
    const client = testClient()
    render(<AddAccountDialog client={client} open accounts={[]} onClose={vi.fn()} onCreated={vi.fn()} />)
    const dialog = screen.getByRole('dialog', { name: 'Adicionar conta de e-mail' })
    await userEvent.click(within(dialog).getByRole('radio', { name: 'IMAP/SMTP' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avançar' }))
    expect(screen.getByLabelText('Host de IMAP')).toBeInTheDocument()
    expect(screen.getByLabelText('Host de SMTP')).toBeInTheDocument()
    address()
    expect(client.discoverEwsSettings).not.toHaveBeenCalled()
    expect(screen.queryByLabelText('URL do servidor Exchange')).not.toBeInTheDocument()
  })

  it('adds Exchange through its own entry without fabricated IMAP/SMTP endpoints', async () => {
    const client = testClient()
    const onCreated = vi.fn()
    render(<AddAccountDialog client={client} open accounts={[]} onClose={vi.fn()} onCreated={onCreated} />)
    await userEvent.click(screen.getByRole('radio', { name: 'Exchange (auto-hospedado)' }))
    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))
    address()
    await userEvent.click(screen.getByRole('button', { name: 'Inserir URL do servidor manualmente' }))
    fireEvent.change(screen.getByLabelText('URL do servidor Exchange'), { target: { value: ews.url } })
    fireEvent.change(screen.getByLabelText('Nome de login'), { target: { value: ews.username } })
    fireEvent.change(screen.getByLabelText('Senha do Exchange'), { target: { value: 'synthetic-secret' } })
    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))
    await userEvent.click(screen.getByRole('button', { name: 'Concluir' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
    const config = client.createAccount.mock.calls[0][0].config
    expect(config).toMatchObject({ backend: 'ews', ews, providerId: 'exchange-self-hosted' })
    expect(config).not.toHaveProperty('imap')
    expect(config).not.toHaveProperty('smtp')
    expect(client.discoverEwsSettings).not.toHaveBeenCalled()
  })

  it('keeps AuthRequired on the same form and sends credentials only after exact-target consent', async () => {
    const client = testClient()
    const source = 'https://autodiscover.example.com/autodiscover/autodiscover.xml'
    client.discoverEwsSettings.mockResolvedValueOnce({ status: 'authRequired', source, endpoint: null, targetGrant: 'host-grant' }).mockResolvedValueOnce(found)
    render(<EwsConnectionForm {...props()} account={null} client={client} />)
    address()
    await userEvent.click(screen.getByRole('button', { name: 'Localizar servidor' }))
    expect(client.discoverEwsSettings).toHaveBeenCalledWith({ emailAddress: 'alice@example.com', route: { kind: 'inherit' }, username: null, password: null, targetGrant: null })
    expect(await screen.findByText(`Enviar estas credenciais apenas para ${source} para buscar as configurações da caixa de correio.`)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Senha do Exchange'), { target: { value: 'synthetic-secret' } })
    expect(screen.getByLabelText('Nome de login')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Continuar com este servidor' }))
    await waitFor(() => expect(client.discoverEwsSettings).toHaveBeenCalledTimes(2))
    expect(client.discoverEwsSettings.mock.calls[1][0]).toMatchObject({ targetGrant: 'host-grant', username: 'alice@example.com', password: 'synthetic-secret' })
    expect(await screen.findByLabelText('URL do servidor Exchange')).toHaveValue(ews.url)
    expect(screen.getByLabelText('Nome de login')).toHaveValue(ews.username)
  })

  it('discards a late lookup after the email address is edited', async () => {
    const client = testClient()
    let release!: (result: EwsSettingsDiscovery) => void
    client.discoverEwsSettings.mockReturnValue(new Promise((resolve) => { release = resolve }))
    render(<EwsConnectionForm {...props()} account={null} client={client} />)
    address()
    await userEvent.click(screen.getByRole('button', { name: 'Localizar servidor' }))
    address('other@example.com')
    await act(async () => { release(found) })
    expect(screen.queryByLabelText('URL do servidor Exchange')).not.toBeInTheDocument()
    expect(screen.queryByText('Servidor encontrado. Revise a URL e o nome de login antes de continuar.')).not.toBeInTheDocument()
  })

  it('rejects incomplete custom proxies before any discovery request', async () => {
    const client = testClient()
    render(<EwsConnectionForm {...props()} account={null} client={client} />)
    address()
    await userEvent.click(screen.getByRole('combobox', { name: 'Modo de conexão' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Proxy personalizado' }))
    await userEvent.click(screen.getByRole('button', { name: 'Localizar servidor' }))
    expect(client.discoverEwsSettings).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Host do proxy')).toHaveAttribute('aria-invalid', 'true')
  })

  it('preserves the Exchange endpoint when saving a route-only edit', async () => {
    const client = testClient()
    const base = exampleAccount()
    const { imap: _imap, smtp: _smtp, ...common } = base
    void _imap; void _smtp
    const account = { ...common, backend: 'ews' as const, ews, authentication: { kind: 'ewsNtlm' as const, credential: base.authentication.imap } }
    const onSubmit = vi.fn()
    render(<EwsConnectionForm {...props()} account={account} client={client} onSubmit={onSubmit} />)
    await userEvent.click(screen.getByRole('combobox', { name: 'Modo de conexão' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Usar padrão do aplicativo' }))
    expect(screen.getByLabelText('URL do servidor Exchange')).toHaveValue(ews.url)
    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ backend: 'ews', ews, route: { kind: 'inherit' }, authentication: { kind: 'password', mode: 'shared', password: { action: 'keep' } } })
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('imap')
    expect(client.discoverEwsSettings).not.toHaveBeenCalled()
  })

  it('keeps automatic discovery out of the original connection component', () => {
    const client = testClient()
    render(<ConnectionForm {...props()} account={null} intro={{ title: 'Introdução', description: 'Introdução' }} />)
    address()
    expect(client.discoverEwsSettings).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Host de IMAP')).toBeInTheDocument()
  })
})
