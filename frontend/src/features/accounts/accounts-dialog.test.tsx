import { act, fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Account, AccountRemoval } from '@/generated/accounts'
import { UnificaMailClientError } from '@/lib/unificamail-client'
import { exampleAccount, exampleSyncState, testClient } from './test-fixtures'
import { AccountsDialog } from './accounts-dialog'
import { i18n } from '@/i18n'
import { toast } from '@/components/ui/toast'

vi.mock('@/components/ui/toast', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), close: vi.fn() } }))

/** Old enough to be past the quiet window for retryable failures. */
const FAILING_SINCE = '2026-10-18T08:00:00.000Z'

const second = exampleAccount({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', displayName: 'Pessoal', emailAddress: 'me@example.com', color: '#16a34a' })

function renderDialog(rows: Account[] = [exampleAccount()], target: { accountId?: string } = {}, client = testClient(rows), syncStates = {}) {
  const onClose = vi.fn()
  const onAccountsChanged = vi.fn()
  const onAddAccount = vi.fn()
  const view = render(<AccountsDialog client={client} target={target} accounts={rows} syncStates={syncStates} onClose={onClose} onAccountsChanged={onAccountsChanged} onAddAccount={onAddAccount} />)
  return { client, onClose, onAccountsChanged, onAddAccount, view, dialog: screen.getByRole('dialog', { name: 'Contas de e-mail' }) }
}

describe('accounts dialog', () => {
  it('distinguishes mailboxes with the same display name and identifies profiles without members or a desktop shortcut', () => {
    const mailboxes = [exampleAccount({ displayName: 'Inbox' }), { ...second, displayName: 'Inbox' }]
    const shared = { id: 'shared', name: 'Shared', accountIds: mailboxes.map(a => a.id), color: '#2563eb', defaultSenderAccountId: null }
    const empty = { ...shared, id: 'empty', name: 'Empty', accountIds: [] }
    const onEdit = vi.fn()
    render(<AccountsDialog client={testClient(mailboxes)} target={{ section: 'profiles' }} accounts={mailboxes} syncStates={{}}
      onClose={vi.fn()} onAccountsChanged={vi.fn()} onAddAccount={vi.fn()}
      profiles={{ items: [shared, empty], shortcutSlots: [null, shared.id], busy: false, onNew: vi.fn(), onEdit, onReorder: vi.fn() }} />)
    const profilesNav = screen.getByRole('button', { name: 'Perfis' })
    expect(profilesNav.closest('[data-sidebar="footer"]')).not.toBeNull()
    expect(profilesNav).toHaveAttribute('aria-current', 'page')
    expect(profilesNav).toHaveAttribute('data-active')
    const row = screen.getByRole('button', { name: 'Editar Shared' })
    for (const account of mailboxes) expect(row).toHaveAccessibleDescription(expect.stringContaining(account.emailAddress))
    expect(row).toHaveAccessibleDescription(/Atalho de teclado.*2/)
    expect(screen.getByRole('button', { name: 'Editar Empty' })).toHaveAccessibleDescription(/Nenhuma conta.*Atalho de teclado.*Nenhum/)
    fireEvent.click(row)
    expect(onEdit).toHaveBeenCalledExactlyOnceWith('shared')
  })

  it('keeps unsaved profile input and updates an existing field error when switching language', async () => {
    const { client, dialog } = renderDialog()
    const name = await within(dialog).findByLabelText('Nome da conta')
    fireEvent.change(name, { target: { value: ' ' } })
    fireEvent.blur(name)
    expect(within(dialog).getByText('Digite um nome para a conta.')).toBeInTheDocument()
    await act(async () => { await i18n.changeLanguage('en') })
    expect(within(dialog).getByLabelText('Account name')).toBe(name)
    expect(name).toHaveValue(' ')
    expect(within(dialog).getByText('Enter an account name.')).toBeInTheDocument()
    expect(client.updateProfile).not.toHaveBeenCalled()
  })

  it('shows the profile and a read-only connection summary', async () => {
    const account = exampleAccount()
    const { client, dialog } = renderDialog([account])
    expect(await within(dialog).findByLabelText('Nome da conta')).toHaveValue('Trabalho')
    expect(client.getAccount).toHaveBeenCalledWith(account.id)
    expect(within(dialog).getByText('Método de conexão')).toBeInTheDocument()
    expect(within(dialog).getAllByText('IMAP/SMTP').length).toBeGreaterThan(0)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Detalhes da conexão' }))
    expect(within(dialog).getByText(/IMAP · imap\.example\.com:993 · TLS/)).toBeInTheDocument()
    expect(within(dialog).getAllByText('Conexão direta').length).toBeGreaterThan(0)
    // Connection fields are not editable here.
    expect(within(dialog).queryByLabelText('Host de IMAP')).not.toBeInTheDocument()
  })

  it('saves a renamed account on blur through the profile request only', async () => {
    const { client, dialog, onAccountsChanged } = renderDialog()
    const name = await within(dialog).findByLabelText('Nome da conta')
    fireEvent.change(name, { target: { value: '  Novo nome ' } })
    fireEvent.blur(name)
    await waitFor(() => expect(onAccountsChanged).toHaveBeenCalledOnce())
    expect(client.updateProfile).toHaveBeenCalledWith({ accountId: exampleAccount().id, profile: { displayName: 'Novo nome', color: null, senderName: null, useProviderIcon: true, syncWindow: null } })
    expect(client.updateConnection).not.toHaveBeenCalled()
    expect(await within(dialog).findByText('Salvo')).toBeInTheDocument()
  })

  it('saves a color as soon as it is picked, keeping the saved name', async () => {
    const { client, dialog } = renderDialog()
    await within(dialog).findByLabelText('Nome da conta')
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Roxo' }))
    await waitFor(() => expect(client.updateProfile).toHaveBeenCalledWith({ accountId: exampleAccount().id, profile: { displayName: 'Trabalho', color: '#7c3aed', senderName: null, useProviderIcon: true, syncWindow: null } }))
    expect(within(dialog).getByRole('radio', { name: 'Roxo' })).toHaveAttribute('aria-checked', 'true')
  })

  it('saves provider icon choices per account without changing the connection', async () => {
    const first = exampleAccount({ providerId: 'yahoo', useProviderIcon: true })
    const other = exampleAccount({ ...second, providerId: 'yahoo', useProviderIcon: false })
    const { client, dialog } = renderDialog([first, other])
    const preference = await within(dialog).findByRole('switch', { name: 'Usar ícone do provedor' })
    expect(preference).toBeChecked()
    await userEvent.click(preference)
    await waitFor(() => expect(client.updateProfile).toHaveBeenCalledWith({
      accountId: first.id,
      profile: { displayName: first.displayName, color: first.color, senderName: first.senderName, useProviderIcon: false, syncWindow: null },
    }))
    await userEvent.click(within(dialog).getByRole('button', { name: new RegExp('^' + other.displayName) }))
    const otherPreference = await within(dialog).findByRole('switch', { name: 'Usar ícone do provedor' })
    expect(otherPreference).not.toBeChecked()
    await userEvent.click(otherPreference)
    await waitFor(() => expect(client.updateProfile).toHaveBeenLastCalledWith({
      accountId: other.id,
      profile: { displayName: other.displayName, color: other.color, senderName: other.senderName, useProviderIcon: true, syncWindow: null },
    }))
    expect(client.updateConnection).not.toHaveBeenCalled()
  })

  it('offers no provider icon preference for a manually configured mailbox', async () => {
    const { dialog } = renderDialog()
    await within(dialog).findByLabelText('Nome da conta')
    expect(within(dialog).queryByRole('switch', { name: 'Usar ícone do provedor' })).not.toBeInTheDocument()
  })

  it('saves the sender name when editing settles, trimmed, and clears it with an empty value', async () => {
    const { client, dialog } = renderDialog([exampleAccount({ senderName: 'Lin Wei' })])
    const field = await within(dialog).findByLabelText('Nome do remetente')
    expect(field).toHaveValue('Lin Wei')
    expect(field).toHaveAttribute('placeholder', 'Nome exibido aos destinatários (opcional)')
    fireEvent.change(field, { target: { value: '  Lin Wei Chen ' } })
    fireEvent.blur(field)
    await waitFor(() => expect(client.updateProfile).toHaveBeenCalledWith({
      accountId: exampleAccount().id, profile: { displayName: 'Trabalho', color: null, senderName: 'Lin Wei Chen', useProviderIcon: true, syncWindow: null },
    }))
    expect(field).toHaveValue('Lin Wei Chen')

    fireEvent.change(field, { target: { value: ' ' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await waitFor(() => expect(client.updateProfile).toHaveBeenLastCalledWith({
      accountId: exampleAccount().id, profile: { displayName: 'Trabalho', color: null, senderName: null, useProviderIcon: true, syncWindow: null },
    }))
  })

  it('shows a rejected sender name on its own field', async () => {
    const client = testClient()
    client.updateProfile.mockRejectedValue(new UnificaMailClientError({ code: 'validation', field: 'senderName', message: 'O nome do remetente não pode conter caracteres de controle.' }))
    const { dialog } = renderDialog([exampleAccount()], {}, client)
    const field = await within(dialog).findByLabelText('Nome do remetente')
    fireEvent.change(field, { target: { value: 'bad' } })
    fireEvent.blur(field)
    expect(await within(dialog).findByText('Algumas configurações são inválidas. Verifique os campos destacados.')).toBeInTheDocument()
    expect(field).toHaveAttribute('aria-invalid', 'true')
  })

  it('does not save an empty name', async () => {
    const { client, dialog } = renderDialog()
    const name = await within(dialog).findByLabelText('Nome da conta')
    fireEvent.change(name, { target: { value: ' ' } })
    fireEvent.blur(name)
    expect(within(dialog).getByText('Digite um nome para a conta.')).toBeInTheDocument()
    expect(client.updateProfile).not.toHaveBeenCalled()
  })

  it('reports a failed profile save with a toast', async () => {
    const client = testClient([exampleAccount()])
    client.updateProfile.mockRejectedValue(new UnificaMailClientError({ code: 'storageUnavailable', field: null, message: 'Não foi possível gravar os dados locais.' }))
    const { dialog } = renderDialog([exampleAccount()], {}, client)
    await within(dialog).findByLabelText('Nome da conta')
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Vermelho' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Perfil não salvo', { description: 'Não foi possível acessar os dados locais. Verifique o espaço disponível e as permissões.' }))
    // An event, not a state: nothing about it stays in the page.
    expect(within(dialog).queryByText('Perfil não salvo')).not.toBeInTheDocument()
  })

  it('saves a name typed but not committed when switching accounts', async () => {
    const { client, dialog } = renderDialog([exampleAccount(), second])
    fireEvent.change(await within(dialog).findByLabelText('Nome da conta'), { target: { value: 'Sem pressionar Enter' } })
    await userEvent.click(within(dialog).getByRole('button', { name: /^Pessoal/ }))
    await waitFor(() => expect(client.updateProfile).toHaveBeenCalledWith({ accountId: exampleAccount().id, profile: { displayName: 'Sem pressionar Enter', color: null, senderName: null, useProviderIcon: true, syncWindow: null } }))
    await waitFor(() => expect(client.getAccount).toHaveBeenCalledWith(second.id))
  })

  it('opens the requested account', async () => {
    const { client } = renderDialog([exampleAccount(), second], { accountId: second.id })
    await waitFor(() => expect(client.getAccount).toHaveBeenCalledWith(second.id))
  })

  it('edits the connection in its own dialog and saves it through the connection request', async () => {
    const { client, dialog, onAccountsChanged } = renderDialog()
    await within(dialog).findByLabelText('Nome da conta')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Editar conexão' }))
    const connection = await screen.findByRole('dialog', { name: 'Editar conexão' })
    expect(await within(connection).findByText('IMAP/SMTP')).toBeInTheDocument()
    fireEvent.change(await within(connection).findByLabelText('Host de IMAP'), { target: { value: 'imap.moved.example' } })
    await userEvent.click(within(connection).getByRole('button', { name: 'Salvar e reconectar' }))
    await waitFor(() => expect(client.updateConnection).toHaveBeenCalledOnce())
    expect(client.updateConnection.mock.calls[0][0]).toMatchObject({ accountId: exampleAccount().id, expectedRevision: 3, connection: { imap: { host: 'imap.moved.example' } } })
    expect(client.updateProfile).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar conexão' })).not.toBeInTheDocument())
    expect(onAccountsChanged).toHaveBeenCalled()
  })

  it('points to the connection when credentials need confirming or sync stopped', async () => {
    const pending = exampleAccount({ authentication: { kind: 'password', mode: 'shared', imap: { id: 'a', generation: 1, passwordConfigured: true, trust: 'needsConfirmation' }, smtp: { id: 'a', generation: 1, passwordConfigured: true, trust: 'needsConfirmation' } } })
    const { dialog, view } = renderDialog([pending])
    expect(await within(dialog).findByText('As credenciais precisam de confirmação')).toBeInTheDocument()
    view.unmount()

    const stopped = exampleSyncState({ phase: 'failed', failure: { code: 'authentication', message: 'O servidor recusou o login.', detail: null, willRetry: false } })
    const again = renderDialog([exampleAccount()], {}, testClient([exampleAccount()]), { [exampleAccount().id]: stopped })
    expect(await within(again.dialog).findByText('Sincronização interrompida')).toBeInTheDocument()
    expect(within(again.dialog).getByText(/O servidor de e-mail recusou o login/)).toBeInTheDocument()
  })

  it('places connection actions in the connection group and keeps removing in its own bottom section without a fixed footer', async () => {
    const { dialog } = renderDialog()
    const remove = await within(dialog).findByRole('button', { name: 'Remover conta' })
    expect(dialog.querySelector('footer')).toBeNull()
    expect(remove).toHaveClass('text-destructive')
    const connectionGroup = within(dialog).getByRole('group', { name: 'Conexão' })
    expect(within(connectionGroup).getByRole('button', { name: 'Editar conexão' })).toBeInTheDocument()
    expect(within(connectionGroup).getByRole('button', { name: 'Verificar conexões de entrada e saída' })).toBeInTheDocument()
    expect(within(connectionGroup).queryByRole('button', { name: 'Remover conta' })).not.toBeInTheDocument()
  })

  it('folds the connection details, and opens them with the reason under the failing server after a failed check', async () => {
    const account = exampleAccount()
    const client = testClient([account])
    client.verifyAccountConnection.mockImplementation(async (accountId, revision) => ({
      accountId, revision,
      imap: { status: 'verified', stage: 'complete', code: null },
      smtp: { status: 'failed', stage: 'authentication', code: 'authentication' },
    }))
    const { dialog } = renderDialog([account], {}, client)
    const details = await within(dialog).findByRole('button', { name: 'Detalhes da conexão' })
    expect(details).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Verificar conexões de entrada e saída' }))
    expect(await within(dialog).findByText('· Falha na saída')).toHaveClass('text-destructive')
    expect(details).toHaveAttribute('aria-expanded', 'true')
    const smtpRow = within(dialog).getByText(/SMTP · smtp\.example\.com/).parentElement!.parentElement!
    expect(within(smtpRow).getByText(/O servidor de e-mail recusou o login/)).toHaveClass('text-xs', 'text-destructive')
    const imapRow = within(dialog).getByText(/IMAP · imap\.example\.com/).parentElement!.parentElement!
    expect(within(imapRow).getByText('Aprovado')).toBeInTheDocument()
    // The user can still fold it again.
    await userEvent.click(details)
    expect(details).toHaveAttribute('aria-expanded', 'false')
  })

  it('trusts a refused certificate on the saved account without asking for the password again', async () => {
    const account = exampleAccount()
    const client = testClient([account])
    const sha256 = 'cd'.repeat(32)
    client.verifyAccountConnection.mockImplementation(async (accountId, revision) => ({
      accountId, revision,
      imap: { status: 'verified', stage: 'complete', code: null },
      smtp: {
        status: 'failed', stage: 'tls', code: 'certificate',
        certificate: { problem: 'untrustedIssuer', subject: 'CN=smtp.example.com', issuer: 'CN=smtp.example.com', names: ['smtp.example.com'], notBefore: '', notAfter: '', selfSigned: true, sha256 },
      },
    }))
    client.updateConnection.mockImplementation(async ({ connection }) => {
      if (!('imap' in connection)) throw new Error('the saved fixture is IMAP/SMTP')
      return { ...account, revision: account.revision + 1, imap: connection.imap, smtp: connection.smtp }
    })
    const { dialog } = renderDialog([account], {}, client)
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Verificar conexões de entrada e saída' }))
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Ver certificado' }))
    const certificate = await screen.findByRole('alertdialog', { name: 'Não foi possível verificar o certificado do servidor' })
    expect(within(certificate).getByText('Autoassinado')).toBeInTheDocument()
    await userEvent.click(within(certificate).getByRole('button', { name: 'Confiar neste certificado' }))
    await waitFor(() => expect(client.updateConnection).toHaveBeenCalledTimes(1))
    const { connection } = client.updateConnection.mock.calls[0][0]
    expect('imap' in connection && connection.smtp?.trustedCertificate).toBe(sha256)
    expect('imap' in connection && connection.imap.trustedCertificate).toBeUndefined()
    expect(connection.authentication).toEqual({ kind: 'password', mode: 'shared', password: { action: 'keep' } })
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  })

  it('says a passed check does not test delivery', async () => {
    const { dialog } = renderDialog()
    expect(await within(dialog).findByText('Verifica as conexões salvas e o login sem enviar e-mails.')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Verificar conexões de entrada e saída' }))
    expect(await within(dialog).findByText('· Ambos aprovados')).toHaveClass('text-muted-foreground')
    expect(within(dialog).getByText('Login verificado. A entrega real ainda não foi testada.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Detalhes da conexão' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('shows a whole-request failure as a small line in the connection group, not a toast', async () => {
    const client = testClient([exampleAccount()])
    client.verifyAccountConnection.mockRejectedValue(new UnificaMailClientError({ code: 'internal', field: null, message: 'x' }))
    const { dialog } = renderDialog([exampleAccount()], {}, client)
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Verificar conexões de entrada e saída' }))
    await waitFor(() => expect(dialog.querySelector('[role="status"].text-xs p.text-destructive')).not.toBeNull())
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('shows credentials that need confirming or a missing password on the method row without opening the details', async () => {
    const pending = exampleAccount({ authentication: { kind: 'password', mode: 'shared', imap: { id: 'a', generation: 1, passwordConfigured: true, trust: 'needsConfirmation' }, smtp: { id: 'a', generation: 1, passwordConfigured: true, trust: 'needsConfirmation' } } })
    const { dialog, view } = renderDialog([pending])
    const details = await within(dialog).findByRole('button', { name: 'Detalhes da conexão' })
    expect(details).toHaveAttribute('aria-expanded', 'false')
    expect(within(dialog).getByText('· Credenciais precisam de confirmação')).toHaveClass('text-destructive')
    view.unmount()

    const missing = exampleAccount({ authentication: { kind: 'password', mode: 'shared', imap: { id: 'a', generation: 1, passwordConfigured: false, trust: 'trusted' }, smtp: { id: 'a', generation: 1, passwordConfigured: false, trust: 'trusted' } } })
    const again = renderDialog([missing])
    expect(await within(again.dialog).findByText('· Senha ausente')).toHaveClass('text-destructive')
  })

  it('shows who the account is in the header, with the last sync time when healthy', async () => {
    const account = exampleAccount({ providerId: 'yahoo' })
    const { dialog } = renderDialog([account], {}, testClient([account]), { [account.id]: exampleSyncState() })
    await within(dialog).findByLabelText('Nome da conta')
    const header = dialog.querySelector('header')!
    expect(within(header).getByRole('heading', { name: 'Trabalho' })).toBeInTheDocument()
    expect(within(header).getByText('work@example.com')).toHaveClass('text-muted-foreground')
    expect(within(header).getByText(/^Última sincronização: /)).toHaveClass('text-muted-foreground')
    expect(header.querySelector('[data-slot="provider-badge"]')).not.toBeNull()
    // The header follows the name as it is typed.
    fireEvent.change(within(dialog).getByLabelText('Nome da conta'), { target: { value: 'Renomeando' } })
    expect(within(header).getByRole('heading', { name: 'Renomeando' })).toBeInTheDocument()
  })

  it('tells a failure that will retry from one that stopped, in the header', async () => {
    const account = exampleAccount()
    const failure = (willRetry: boolean) => ({ [account.id]: exampleSyncState({ phase: 'failed', failure: { code: 'network', message: '', detail: null, willRetry }, failureSince: FAILING_SINCE }) })
    const retrying = renderDialog([account], {}, testClient([account]), failure(true))
    expect(await within(retrying.dialog).findByText(/^A sincronização encontrou um problema e tentará novamente: /)).not.toHaveClass('text-destructive')
    expect(within(retrying.dialog).queryByText('Sincronização interrompida')).not.toBeInTheDocument()
    expect(within(retrying.dialog).queryByText(/^Última sincronização: /)).not.toBeInTheDocument()
    expect(within(retrying.dialog).getAllByRole('button', { name: 'Editar conexão' })).toHaveLength(1)
    retrying.view.unmount()

    const stopped = renderDialog([account], {}, testClient([account]), failure(false))
    expect(await within(stopped.dialog).findByText('Sincronização interrompida')).toHaveClass('text-destructive')
    expect(within(stopped.dialog).queryByText(/^A sincronização encontrou um problema/)).not.toBeInTheDocument()
    // The repair action lives in the footer only.
    expect(within(stopped.dialog).getAllByRole('button', { name: 'Editar conexão' })).toHaveLength(1)
  })

  it('lists each account with its address and marks the ones that have a problem', async () => {
    const failing = (willRetry: boolean) => exampleSyncState({ accountId: second.id, phase: 'failed', failure: { code: 'network', message: '', detail: null, willRetry }, failureSince: FAILING_SINCE })
    const { dialog, view } = renderDialog([exampleAccount(), second], {}, testClient([exampleAccount(), second]), { [second.id]: failing(true) })
    const row = within(dialog).getByTitle('me@example.com · IMAP/SMTP')
    expect(within(row).getByText('me@example.com')).toHaveClass('opacity-70')
    expect(within(row).getByRole('img', { name: 'A sincronização encontrou um problema e tentará novamente' })).toHaveTextContent('!')
    expect(within(row).getByRole('img', { name: 'A sincronização encontrou um problema e tentará novamente' })).toHaveClass('text-amber-600')
    expect(within(within(dialog).getByTitle('work@example.com · IMAP/SMTP')).queryByRole('img')).not.toBeInTheDocument()
    view.unmount()

    const stopped = renderDialog([exampleAccount(), second], {}, testClient([exampleAccount(), second]), { [second.id]: failing(false) })
    expect(within(within(stopped.dialog).getByTitle('me@example.com · IMAP/SMTP')).getByRole('img', { name: 'Sincronização interrompida' })).toHaveClass('text-destructive')
  })

  it('opens on the first account unless a target is given, never one with a sync failure', async () => {
    const third = exampleAccount({ id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', displayName: 'E-mail reserva', emailAddress: 'backup@example.com' })
    const rows = [exampleAccount(), second, third]
    const states = {
      [exampleAccount().id]: exampleSyncState({ accountId: exampleAccount().id, phase: 'failed', failure: { code: 'network', message: '', detail: null, willRetry: true }, failureSince: FAILING_SINCE }),
      [third.id]: exampleSyncState({ accountId: third.id, phase: 'failed', failure: { code: 'authentication', message: '', detail: null, willRetry: false }, failureSince: FAILING_SINCE }),
    }
    const first = renderDialog(rows, {}, testClient(rows), states)
    await waitFor(() => expect(within(first.dialog).getByLabelText('Nome da conta')).toHaveValue('Trabalho'))
    expect(first.client.getAccount).not.toHaveBeenCalledWith(third.id)
    first.view.unmount()

    const explicit = renderDialog(rows, { accountId: second.id }, testClient(rows), states)
    await waitFor(() => expect(within(explicit.dialog).getByLabelText('Nome da conta')).toHaveValue('Pessoal'))
    explicit.view.unmount()

    const healthy = renderDialog(rows)
    await waitFor(() => expect(within(healthy.dialog).getByLabelText('Nome da conta')).toHaveValue('Trabalho'))
  })

  it('saves a custom color when the picker settles, previewing it before that, with readable avatar text', async () => {
    const { client, dialog } = renderDialog()
    await within(dialog).findByLabelText('Nome da conta')
    const picker = within(dialog).getByLabelText('Cor personalizada')
    const avatar = () => dialog.querySelector('header [data-slot="account-avatar"]')!
    expect(avatar()).toHaveClass('bg-muted')
    fireEvent.input(picker, { target: { value: '#fde68a' } })
    expect(avatar()).toHaveStyle({ backgroundColor: '#fde68a', color: '#000000' })
    expect(picker.closest('label')).toHaveAttribute('data-checked')
    expect(client.updateProfile).not.toHaveBeenCalled()
    fireEvent.change(picker)
    await waitFor(() => expect(client.updateProfile).toHaveBeenCalledOnce())
    expect(client.updateProfile).toHaveBeenCalledWith({ accountId: exampleAccount().id, profile: { displayName: 'Trabalho', color: '#fde68a', senderName: null, useProviderIcon: true, syncWindow: null } })
    // A preset still works and takes the selection from the custom color.
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Roxo' }))
    expect(within(dialog).getByRole('radio', { name: 'Roxo' })).toHaveAttribute('aria-checked', 'true')
    expect(picker.closest('label')).not.toHaveAttribute('data-checked')
    expect(avatar()).toHaveStyle({ color: '#ffffff' })
  })

  it('shows an empty state with an add button when there are no accounts', async () => {
    const { dialog, onAddAccount } = renderDialog([])
    await userEvent.click(within(dialog).getByRole('button', { name: 'Adicionar sua primeira conta' }))
    expect(onAddAccount).toHaveBeenCalledOnce()
  })

  it('confirms removal from the footer, and cancellation leaves the account intact', async () => {
    const { client, dialog } = renderDialog()
    const remove = await within(dialog).findByRole('button', { name: 'Remover conta' })
    await userEvent.click(remove)
    const confirmation = await screen.findByRole('alertdialog')
    expect(within(confirmation).getByText('work@example.com')).toBeInTheDocument()
    expect(within(confirmation).getByText(/As mensagens no servidor permanecerão intactas/)).toBeInTheDocument()
    expect(within(confirmation).getByText('As mensagens já enviadas, incluindo aquelas com status incerto, podem já ter chegado ao destino. Remover a conta não cancela o envio delas.')).toBeInTheDocument()
    expect(await within(confirmation).findByText('Rascunhos locais: 0 · Aguardando envio: 0.')).toBeInTheDocument()
    await waitFor(() => expect(within(confirmation).getByRole('button', { name: 'Cancelar' })).toHaveFocus())
    await userEvent.click(within(confirmation).getByRole('button', { name: 'Cancelar' }))
    expect(client.removeAccount).not.toHaveBeenCalled()
    expect(within(dialog).getByLabelText('Nome da conta')).toHaveValue('Trabalho')
  })

  it('removes the selected account and selects its neighbour before the parent refresh finishes', async () => {
    const { client, dialog } = renderDialog([exampleAccount(), second])
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Remover conta' }))
    const confirmation = await screen.findByRole('alertdialog')
    await waitFor(() => expect(within(confirmation).getByRole('button', { name: 'Remover conta' })).toBeEnabled())
    await userEvent.click(within(confirmation).getByRole('button', { name: 'Remover conta' }))
    expect(client.removeAccount).toHaveBeenCalledWith({ accountId: exampleAccount().id, expectedRevision: 3 })
    await waitFor(() => expect(within(dialog).getByLabelText('Nome da conta')).toHaveValue('Pessoal'))
    expect(within(dialog).queryByRole('button', { name: /^Trabalho/ })).not.toBeInTheDocument()
  })

  it('shows the empty state after removing the last account and does not flush its unsaved profile', async () => {
    const { client, dialog } = renderDialog()
    fireEvent.change(await within(dialog).findByLabelText('Nome da conta'), { target: { value: 'Não enviado' } })
    // fireEvent avoids the input blur that a normal mouse click would save first.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remover conta' }))
    const confirmation = await screen.findByRole('alertdialog')
    await waitFor(() => expect(within(confirmation).getByRole('button', { name: 'Remover conta' })).toBeEnabled())
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Remover conta' }))
    expect(await within(dialog).findByRole('button', { name: 'Adicionar sua primeira conta' })).toBeInTheDocument()
    expect(client.updateProfile).not.toHaveBeenCalled()
  })

  it('keeps a sending failure in the confirmation and prevents duplicate removal or account switching while pending', async () => {
    const client = testClient([exampleAccount(), second])
    let reject!: (reason: unknown) => void
    client.removeAccount.mockReturnValue(new Promise((_, no) => { reject = no }))
    const { dialog } = renderDialog([exampleAccount(), second], {}, client)
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Remover conta' }))
    const confirmation = await screen.findByRole('alertdialog')
    const remove = within(confirmation).getByRole('button', { name: 'Remover conta' })
    await waitFor(() => expect(remove).toBeEnabled())
    fireEvent.click(remove)
    fireEvent.click(remove)
    expect(client.removeAccount).toHaveBeenCalledOnce()
    expect(within(confirmation).getByRole('button', { name: 'Cancelar' })).toBeDisabled()
    expect(within(dialog).getByTitle('me@example.com · IMAP/SMTP')).toBeDisabled()
    await act(async () => reject(new UnificaMailClientError({ code: 'alreadySending', message: 'private server reply', field: null })))
    expect(await within(confirmation).findByText('Uma mensagem está sendo enviada. Aguarde a conclusão antes de remover esta conta.')).toBeInTheDocument()
    expect(screen.queryByText('private server reply')).not.toBeInTheDocument()
    expect(within(confirmation).getByRole('button', { name: 'Remover conta' })).toBeEnabled()
  })

  it('keeps the active removal locked when another account is removed', async () => {
    const account = exampleAccount()
    const third = exampleAccount({ id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', displayName: 'E-mail reserva', emailAddress: 'backup@example.com' })
    const client = testClient([account, second, third])
    const listeners = new Set<(removal: AccountRemoval) => void>()
    client.onAccountRemoved.mockImplementation((listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    })
    let reject!: (reason: unknown) => void
    client.removeAccount.mockReturnValue(new Promise((_, no) => { reject = no }))
    const { dialog, onClose, onAddAccount } = renderDialog([account, second, third], {}, client)
    const trigger = await within(dialog).findByRole('button', { name: 'Remover conta' })
    fireEvent.click(trigger)
    const confirmation = await screen.findByRole('alertdialog')
    const remove = within(confirmation).getByRole('button', { name: 'Remover conta' })
    await waitFor(() => expect(remove).toBeEnabled())
    fireEvent.click(remove)

    act(() => {
      for (const listener of [...listeners]) listener({ accountId: second.id, draftIds: [], credentialsPending: false })
    })
    act(() => {
      for (const listener of [...listeners]) listener({ accountId: second.id, draftIds: [], credentialsPending: false })
    })

    expect(screen.getByRole('alertdialog')).toBe(confirmation)
    expect(within(dialog).getByLabelText('Nome da conta')).toHaveValue('Trabalho')
    expect(within(dialog).queryByTitle('me@example.com · IMAP/SMTP')).not.toBeInTheDocument()
    const otherAccount = within(dialog).getByTitle('backup@example.com · IMAP/SMTP')
    expect(otherAccount).toBeDisabled()
    fireEvent.click(otherAccount)
    const add = within(dialog).getByRole('button', { name: 'Adicionar conta', hidden: true })
    expect(add).toBeDisabled()
    fireEvent.click(add)
    fireEvent.keyDown(confirmation, { key: 'Escape' })
    expect(within(confirmation).getByRole('button', { name: 'Cancelar' })).toBeDisabled()
    expect(client.getAccount).not.toHaveBeenCalledWith(third.id)
    expect(onAddAccount).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()

    await act(async () => reject(new UnificaMailClientError({ code: 'alreadySending', message: 'private server reply', field: null })))
    expect(await within(confirmation).findByText('Uma mensagem está sendo enviada. Aguarde a conclusão antes de remover esta conta.')).toBeInTheDocument()
    expect(otherAccount).toBeEnabled()
    await userEvent.click(within(confirmation).getByRole('button', { name: 'Cancelar' }))
    await userEvent.click(otherAccount)
    await waitFor(() => expect(client.getAccount).toHaveBeenCalledWith(third.id))
    await waitFor(() => expect(within(dialog).getByLabelText('Nome da conta')).toHaveValue('E-mail reserva'))

    act(() => {
      for (const listener of [...listeners]) listener({ accountId: third.id, draftIds: [], credentialsPending: false })
    })
    await waitFor(() => expect(within(dialog).getByLabelText('Nome da conta')).toHaveValue('Trabalho'))
    act(() => {
      for (const listener of [...listeners]) listener({ accountId: third.id, draftIds: [], credentialsPending: false })
    })
    expect(within(dialog).getByLabelText('Nome da conta')).toHaveValue('Trabalho')
    expect(within(dialog).queryByTitle('me@example.com · IMAP/SMTP')).not.toBeInTheDocument()

    act(() => {
      for (const listener of [...listeners]) listener({ accountId: account.id, draftIds: [], credentialsPending: false })
    })
    expect(await within(dialog).findByRole('button', { name: 'Adicionar sua primeira conta' })).toBeInTheDocument()
    act(() => {
      for (const listener of [...listeners]) listener({ accountId: account.id, draftIds: [], credentialsPending: false })
    })
    expect(within(dialog).getByRole('button', { name: 'Adicionar sua primeira conta' })).toBeInTheDocument()
    expect(within(dialog).queryByLabelText('Nome da conta')).not.toBeInTheDocument()
  })

  it('suppresses a late profile result after removal', async () => {
    const client = testClient([exampleAccount()])
    let resolve!: (value: Account) => void
    client.updateProfile.mockReturnValue(new Promise((yes) => { resolve = yes }))
    const { dialog, onAccountsChanged } = renderDialog([exampleAccount()], {}, client)
    fireEvent.change(await within(dialog).findByLabelText('Nome da conta'), { target: { value: 'Salvamento em andamento' } })
    fireEvent.blur(within(dialog).getByLabelText('Nome da conta'))
    await waitFor(() => expect(client.updateProfile).toHaveBeenCalledOnce())
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remover conta' }))
    const confirmation = await screen.findByRole('alertdialog')
    await waitFor(() => expect(within(confirmation).getByRole('button', { name: 'Remover conta' })).toBeEnabled())
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Remover conta' }))
    await within(dialog).findByRole('button', { name: 'Adicionar sua primeira conta' })
    const calls = onAccountsChanged.mock.calls.length
    await act(async () => resolve(exampleAccount({ displayName: 'Salvamento em andamento' })))
    expect(onAccountsChanged).toHaveBeenCalledTimes(calls)
    expect(within(dialog).queryByLabelText('Nome da conta')).not.toBeInTheDocument()
  })

  describe('an account that signs in through the browser', () => {
    const endpoint = { id: 'oauth-profile', generation: 1, credentialConfigured: true, trust: 'trusted' as const }
    const oauthAccount = (state: 'connected' | 'needsReauthorization' = 'connected', trust: 'trusted' | 'needsConfirmation' = 'trusted') => exampleAccount({
      providerId: 'microsoft-work', emailAddress: 'lin@contoso.com',
      imap: { host: 'outlook.office365.com', port: 993, tls: 'implicit', username: 'lin@contoso.com' },
      smtp: { host: 'smtp.office365.com', port: 587, tls: 'startTls', username: 'lin@contoso.com' },
      authentication: { kind: 'oauth2', configuration: { providerId: 'microsoft-work', issuer: 'https://issuer.example', clientRegistrationId: 'registration', authorizationSubject: 'subject', targetMailboxResource: null }, state, imap: { ...endpoint, trust }, smtp: { ...endpoint, trust } },
    })
    const failure = (code: 'signInRequired' | 'providerPolicy' | 'credentialMissing') => exampleSyncState({
      accountId: exampleAccount().id, phase: 'failed', failure: { code, message: '', detail: null, willRetry: false },
    })

    it('shows a refused certificate without offering to trust it', async () => {
      const account = oauthAccount()
      const client = testClient([account])
      client.verifyAccountConnection.mockImplementation(async (accountId, revision) => ({
        accountId, revision,
        imap: { status: 'failed', stage: 'tls', code: 'certificate', certificate: { problem: 'other', subject: '', issuer: '', names: [], notBefore: '', notAfter: '', selfSigned: false, sha256: 'ef'.repeat(32) } },
        smtp: { status: 'verified', stage: 'complete', code: null },
      }))
      const { dialog } = renderDialog([account], {}, client)
      await userEvent.click(await within(dialog).findByRole('button', { name: 'Verificar conexões de entrada e saída' }))
      expect(await within(dialog).findByText('Não foi possível verificar o certificado do servidor.')).toBeInTheDocument()
      expect(within(dialog).queryByRole('button', { name: 'Ver certificado' })).not.toBeInTheDocument()
    })

    it('has no edit-connection button, but keeps removing and verifying, and shows the real servers', async () => {
      const account = oauthAccount()
      const { dialog } = renderDialog([account])
      expect(await within(dialog).findByText('Microsoft 365 · Login pelo navegador')).toBeInTheDocument()
      await userEvent.click(within(dialog).getByRole('button', { name: 'Detalhes da conexão' }))
      expect(await within(dialog).findByText(/IMAP · outlook\.office365\.com:993 · TLS · lin@contoso\.com/)).toBeInTheDocument()
      expect(within(dialog).getByText(/SMTP · smtp\.office365\.com:587 · STARTTLS · lin@contoso\.com/)).toBeInTheDocument()
      expect(within(dialog).queryByRole('button', { name: 'Editar conexão' })).not.toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Remover conta' })).toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Verificar conexões de entrada e saída' })).toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Entrar novamente' })).toBeInTheDocument()
    })

    it('puts the sign-in renewal in the connection group, and only a needed warning in the header', async () => {
      const { dialog, view } = renderDialog([oauthAccount()])
      const remove = await within(dialog).findByRole('button', { name: 'Remover conta' })
      const connectionGroup = within(dialog).getByRole('group', { name: 'Conexão' })
      const signIn = within(connectionGroup).getByRole('button', { name: 'Entrar novamente' })
      expect(within(connectionGroup).getByRole('button', { name: 'Verificar conexões de entrada e saída' })).toBeInTheDocument()
      expect(connectionGroup).not.toContainElement(remove)
      expect(signIn).toBeInTheDocument()
      expect(within(dialog).queryByText('Entre novamente para manter esta caixa de correio funcionando')).not.toBeInTheDocument()
      view.unmount()

      const second = renderDialog([oauthAccount('needsReauthorization')])
      const warning = await within(second.dialog).findByText('Entre novamente para manter esta caixa de correio funcionando')
      const buttons = within(second.dialog).getAllByRole('button', { name: 'Entrar novamente' })
      expect(buttons).toHaveLength(1)
      expect(within(second.dialog).getByRole('group', { name: 'Conexão' })).toContainElement(buttons[0])
      expect(second.dialog.querySelector('header')).toContainElement(warning)
    })

    it('offers signing in again instead of editing when the sign-in is no longer valid', async () => {
      const account = oauthAccount()
      for (const code of ['signInRequired', 'credentialMissing'] as const) {
        const { dialog, view } = renderDialog([account], {}, testClient([account]), { [account.id]: { ...failure(code), accountId: account.id } })
        expect(await within(dialog).findByText('Entre novamente para manter esta caixa de correio funcionando')).toBeInTheDocument()
        expect(within(dialog).getByRole('button', { name: 'Entrar novamente' })).toBeInTheDocument()
        expect(within(dialog).queryByText('Sincronização interrompida')).not.toBeInTheDocument()
        expect(within(dialog).queryByRole('button', { name: 'Editar conexão' })).not.toBeInTheDocument()
        view.unmount()
      }
    })

    it('shows other stopped-sync reasons without an edit button or a promise to retry after editing', async () => {
      const account = oauthAccount()
      const { dialog } = renderDialog([account], {}, testClient([account]), { [account.id]: { ...failure('providerPolicy'), accountId: account.id } })
      expect(await within(dialog).findByText('Sincronização interrompida')).toBeInTheDocument()
      expect(within(dialog).queryByRole('button', { name: 'Editar conexão' })).not.toBeInTheDocument()
      expect(within(dialog).queryByText('Tentará novamente após a conexão ser atualizada.')).not.toBeInTheDocument()
    })

    it('does not tell the user to edit the connection when the saved servers no longer match', async () => {
      const account = oauthAccount('connected', 'needsConfirmation')
      const { dialog } = renderDialog([account])
      expect(await within(dialog).findByText('As credenciais precisam de confirmação')).toBeInTheDocument()
      expect(within(dialog).getByText(/Remova a conta e adicione-a novamente/)).toBeInTheDocument()
      expect(within(dialog).queryByRole('button', { name: 'Editar conexão' })).not.toBeInTheDocument()
    })

    it('leaves password accounts unchanged', async () => {
      const { dialog } = renderDialog([exampleAccount()], {}, testClient([exampleAccount()]), { [exampleAccount().id]: exampleSyncState({ phase: 'failed', failure: { code: 'authentication', message: '', detail: null, willRetry: false } }) })
      expect(await within(dialog).findByText('Sincronização interrompida')).toBeInTheDocument()
      expect(within(dialog).getAllByRole('button', { name: 'Editar conexão' })).toHaveLength(1)
      expect(within(dialog).queryByRole('button', { name: 'Entrar novamente' })).not.toBeInTheDocument()
    })
  })
})


it('verifies a saved Exchange account and shows the HTTPS endpoint without IMAP/SMTP placeholders', async () => {
  const base = exampleAccount()
  const { imap: _imap, smtp: _smtp, ...common } = base
  void _imap; void _smtp
  const account: Account = { ...common, providerId: 'exchange-self-hosted', backend: 'ews', ews: { url: 'https://mail.example.com/EWS/Exchange.asmx', username: 'EXAMPLE\\alice' }, authentication: { kind: 'ewsNtlm', credential: base.authentication.imap } }
  const client = testClient([account])
  const unused = { status: 'failed' as const, stage: 'configuration' as const, code: 'unsupported' as const }
  client.verifyAccountConnection.mockResolvedValue({ accountId: account.id, revision: account.revision, imap: unused, smtp: unused, ews: { status: 'verified', stage: 'complete', code: null } })
  const { dialog } = renderDialog([account], {}, client)
  await within(dialog).findByLabelText('Nome da conta')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Verificar conexão' }))
  expect(await within(dialog).findByText('Conexão e login verificados. A entrega real ainda não foi testada.')).toBeInTheDocument()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Detalhes da conexão' }))
  expect(within(dialog).getByText('https://mail.example.com/EWS/Exchange.asmx · EXAMPLE\\alice')).toBeInTheDocument()
  expect(within(dialog).queryByText(/IMAP ·|SMTP ·/)).not.toBeInTheDocument()
})

it('saves a per-account sync window override without touching the connection', async () => {
  const { client, dialog } = renderDialog()
  const select = await within(dialog).findByRole('combobox', { name: 'Período de sincronização' })
  expect(select).toHaveTextContent(/Seguir padrão global/)
  await userEvent.click(select)
  await userEvent.click(await screen.findByRole('option', { name: 'Último 1 ano' }))
  await waitFor(() => expect(client.updateProfile).toHaveBeenCalledWith({
    accountId: exampleAccount().id,
    profile: { displayName: 'Trabalho', color: null, senderName: null, useProviderIcon: true, syncWindow: 'year1' },
  }))
  expect(client.updateConnection).not.toHaveBeenCalled()
})

it('scrolls the detail pane inside an inner container below the close-button clearance', async () => {
  const { dialog } = renderDialog()
  await within(dialog).findByLabelText('Nome da conta')
  const main = within(dialog).getByRole('main')
  expect(main).toHaveClass('overflow-hidden')
  expect(main).not.toHaveClass('overflow-y-auto')
  const scroller = main.querySelector('[data-slot="accounts-detail-scroll"]')!
  expect(scroller).toHaveClass('overflow-y-auto')
  expect(main.firstElementChild).toHaveClass('h-11', 'shrink-0')
  expect(main.firstElementChild).not.toBe(scroller)
  const closeButton = within(dialog).getByRole('button', { name: 'Fechar' })
  expect(closeButton).toHaveClass('z-10')
})

it('confirms inline profile deletion and lets accounts toggle profile membership with sole-member protection', async () => {
  const user = userEvent.setup()
  const mailboxes = [exampleAccount({ displayName: 'Primary' }), second]
  const soloProfile = { id: 'solo', name: 'Solo', accountIds: [mailboxes[0].id], color: '#2563eb', defaultSenderAccountId: null }
  const sharedProfile = { id: 'shared', name: 'Shared', accountIds: mailboxes.map((a) => a.id), color: '#16a34a', defaultSenderAccountId: null }
  const onDelete = vi.fn().mockResolvedValue(undefined)
  const onToggleAccount = vi.fn().mockResolvedValue(undefined)
  const profilesManager = {
    items: [soloProfile, sharedProfile],
    busy: false,
    onNew: vi.fn(),
    onEdit: vi.fn(),
    onReorder: vi.fn().mockResolvedValue(undefined),
    onDelete,
    onToggleAccount,
  }

  const { rerender } = render(
    <AccountsDialog
      client={testClient(mailboxes)}
      target={{ accountId: mailboxes[0].id }}
      accounts={mailboxes}
      syncStates={{}}
      onClose={vi.fn()}
      onAccountsChanged={vi.fn()}
      onAddAccount={vi.fn()}
      profiles={profilesManager}
    />,
  )

  const soloCheck = await screen.findByRole('checkbox', { name: 'Solo' })
  const sharedCheck = screen.getByRole('checkbox', { name: 'Shared' })
  expect(soloCheck).toHaveAttribute('aria-checked', 'true')
  expect(soloCheck).toBeDisabled()
  expect(sharedCheck).toHaveAttribute('aria-checked', 'true')
  expect(sharedCheck).not.toBeDisabled()

  await user.click(sharedCheck)
  expect(onToggleAccount).toHaveBeenCalledExactlyOnceWith('shared', mailboxes[0].id, false)

  rerender(
    <AccountsDialog
      client={testClient(mailboxes)}
      target={{ section: 'profiles' }}
      accounts={mailboxes}
      syncStates={{}}
      onClose={vi.fn()}
      onAccountsChanged={vi.fn()}
      onAddAccount={vi.fn()}
      profiles={profilesManager}
    />,
  )

  await user.click(await screen.findByRole('button', { name: 'Excluir Solo' }))
  const confirm = await screen.findByRole('alertdialog')
  expect(within(confirm).getByText('Suas contas de e-mail e mensagens serão mantidas.')).toBeInTheDocument()
  await user.click(within(confirm).getByRole('button', { name: 'Excluir perfil' }))
  await waitFor(() => expect(onDelete).toHaveBeenCalledExactlyOnceWith('solo'))
})

it('keeps per-account network routing folded under Advanced for both IMAP and OAuth2 accounts and saves via updateAccountRoute', async () => {
  const user = userEvent.setup()
  const imap = exampleAccount({ route: { kind: 'inherit' } })
  const endpoint = { id: 'oauth-profile', generation: 1, credentialConfigured: true, trust: 'trusted' as const }
  const oauth = exampleAccount({
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    displayName: 'Outlook OAuth',
    emailAddress: 'oauth@outlook.com',
    providerId: 'microsoft-personal',
    route: { kind: 'inherit' },
    authentication: {
      kind: 'oauth2',
      configuration: {
        providerId: 'microsoft-personal',
        issuer: 'https://login.microsoftonline.com/consumers/v2.0',
        clientRegistrationId: 'desktop',
        authorizationSubject: 'sub-1',
        targetMailboxResource: null,
      },
      state: 'connected',
      imap: endpoint,
      smtp: endpoint,
    },
  })
  const client = testClient([imap, oauth])
  const { dialog, onAccountsChanged } = renderDialog([imap, oauth], { accountId: imap.id }, client)

  // Folded by default on IMAP account
  const toggle = await within(dialog).findByRole('button', { name: /^Avançado/ })
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(within(dialog).queryByLabelText('Modo de conexão')).not.toBeInTheDocument()

  await user.click(toggle)
  expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await user.click(within(dialog).getByRole('combobox', { name: 'Modo de conexão' }))
  await user.click(await screen.findByRole('option', { name: 'Conexão direta' }))
  await user.click(within(dialog).getByRole('button', { name: 'Salvar rota' }))
  await waitFor(() => expect(client.updateAccountRoute).toHaveBeenCalledWith({
    accountId: imap.id,
    expectedRevision: imap.revision,
    route: { kind: 'direct' },
  }))
  expect(onAccountsChanged).toHaveBeenCalledOnce()

  // Switch to OAuth2 account: Advanced disclosure is also available and folded by default
  await user.click(within(dialog).getByRole('button', { name: /^Outlook OAuth/ }))
  const oauthToggle = await within(dialog).findByRole('button', { name: /^Avançado/ })
  expect(oauthToggle).toHaveAttribute('aria-expanded', 'false')
  await user.click(oauthToggle)
  await user.click(within(dialog).getByRole('combobox', { name: 'Modo de conexão' }))
  await user.click(await screen.findByRole('option', { name: 'Proxy personalizado' }))
  await user.type(within(dialog).getByLabelText('Host do proxy'), '127.0.0.1')
  await user.clear(within(dialog).getByLabelText('Porta do proxy'))
  await user.type(within(dialog).getByLabelText('Porta do proxy'), '7890')
  await user.click(within(dialog).getByRole('button', { name: 'Salvar rota' }))
  await waitFor(() => expect(client.updateAccountRoute).toHaveBeenLastCalledWith({
    accountId: oauth.id,
    expectedRevision: oauth.revision,
    route: {
      kind: 'custom',
      proxyKind: 'socks5',
      host: '127.0.0.1',
      port: 7890,
      dns: 'proxy',
      imageProxyDns: false,
      confirmImageProxyDns: false,
      authentication: null,
    },
  }))
})
