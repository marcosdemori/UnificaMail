import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMockClient } from '@/lib/mock-client'
import { UnificaMailClientError } from '@/lib/unificamail-client'
import { SyncBackupPane } from './sync-backup-pane'

const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard')

afterEach(() => {
  if (clipboardDescriptor) Object.defineProperty(navigator, 'clipboard', clipboardDescriptor)
  else Reflect.deleteProperty(navigator, 'clipboard')
})

describe('SyncBackupPane', () => {
  it('renders 3 motty-style sections, defaults secrets sync to off, and opens provider modals cleanly', async () => {
    const client = createMockClient()
    render(<SyncBackupPane client={client} />)

    expect(await screen.findByTestId('e2ee-sync-phase-badge')).toHaveTextContent(/(?:Não configurado|Nenhum configurado)/)
    expect(screen.getByText('Arquivo de backup')).toBeInTheDocument()
    expect(screen.getByText('Sincronização na nuvem')).toBeInTheDocument()
    expect(screen.getByText('O que sincronizar')).toBeInTheDocument()

    // Sensitive credentials and network routes switches MUST default to off.
    const secretsSwitch = screen.getByRole('switch', { name: /Credenciais sensíveis/ })
    expect(secretsSwitch).toHaveAttribute('aria-checked', 'false')
    const networkRoutesSwitch = screen.getByRole('switch', { name: /Rotas de rede e proxy/ })
    expect(networkRoutesSwitch).toHaveAttribute('aria-checked', 'false')

    // All 7 provider buttons render cleanly
    for (const label of ['WebDAV', 'S3', 'GitHub', 'Gitee', 'Gitea', 'GitLab', 'CNB']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument()
    }

    // Opening GitHub modal shows GitHub Gist fields + API URL + gh CLI hint, without self-hosted HTTP/cert options.
    await userEvent.click(screen.getByRole('button', { name: 'GitHub' }))
    expect(await screen.findByText('GitHub Gist')).toBeInTheDocument()
    expect(screen.getByLabelText('Token de acesso')).toHaveAttribute(
      'placeholder',
      'Deixe em branco para usar o GitHub CLI (gh)',
    )
    expect(screen.getByLabelText('URL da API (opcional)')).toBeInTheDocument()
    expect(screen.getByLabelText('Frase secreta de sincronização')).toBeInTheDocument()
    expect(screen.queryByLabelText('URL do servidor')).not.toBeInTheDocument()
    expect(screen.queryByText('Confiar em certificado de servidor específico')).not.toBeInTheDocument()
  })

  it('supports GitHub CLI empty-token setup, self-hosted Gitea danger gating, and CNB repository setup', async () => {
    const client = createMockClient()
    render(<SyncBackupPane client={client} />)

    // 1. GitHub Gist with empty token -> saves without credential, opens first-setup recovery key dialog, and shows `GitHub Gist (gh)` summary.
    await userEvent.click(await screen.findByRole('button', { name: 'GitHub' }))
    await userEvent.type(await screen.findByLabelText('Frase secreta de sincronização'), 'gh-cli-passphrase')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Salve sua chave de recuperação da sincronização')).toBeInTheDocument()
    const firstRecoveryDialog = screen.getByTestId('e2ee-recovery-words').closest<HTMLElement>('[role="dialog"]')
    if (!firstRecoveryDialog) throw new Error('first setup recovery dialog missing')
    await userEvent.click(within(firstRecoveryDialog).getByRole('button', { name: /^(?:Concluído|Concluir)$/ }))
    await waitFor(() => expect(screen.getByTestId('e2ee-sync-phase-badge')).toHaveTextContent('Pronto'))
    expect(screen.getByText(/GitHub Gist \(gh\)/)).toBeInTheDocument()

    // 2. Gitea modal hides danger options on official default host, reveals HTTP danger switch on custom http:// host.
    await userEvent.click(screen.getByRole('button', { name: 'Gitea' }))
    expect(await screen.findByText('Repositório Gitea')).toBeInTheDocument()
    expect(screen.queryByText('Confiar em certificado de servidor específico')).not.toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: /Permitir HTTP não criptografado/ })).not.toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('URL do servidor (opcional)'), 'http://git.lan:3000')
    expect(await screen.findByRole('switch', { name: /Permitir HTTP não criptografado/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))

    // 3. CNB repository setup saves repo + filePath and displays repository summary.
    await userEvent.click(screen.getByRole('button', { name: 'CNB' }))
    expect(await screen.findByText('Repositório CNB')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Token de acesso'), 'cnb_secret_tok')
    await userEvent.type(screen.getByLabelText('Repositório'), 'alice/unificamail-backup')
    await userEvent.type(screen.getByLabelText('Frase secreta de sincronização'), 'cnb-vault-pass')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(screen.getByText(/Armazenado em CNB/)).toBeInTheDocument())
    expect(screen.getByText('alice/unificamail-backup (unificamail/unificamail-sync.v1.json)')).toBeInTheDocument()
  })

  it('requires explicit confirmation before enabling unencrypted HTTP inside WebDAV setup modal', async () => {
    const client = createMockClient()
    render(<SyncBackupPane client={client} />)

    await userEvent.click(await screen.findByRole('button', { name: 'WebDAV' }))
    const urlInput = await screen.findByLabelText('URL do servidor')
    await userEvent.type(urlInput, 'http://192.168.1.5/dav/')

    const httpSwitch = await screen.findByRole('switch', { name: /Permitir HTTP não criptografado/ })
    expect(httpSwitch).toHaveAttribute('aria-checked', 'false')

    await userEvent.click(httpSwitch)
    // Confirmation dialog appears; switch stays off until user confirms.
    expect(await screen.findByText('Confirmar conexão HTTP não criptografada')).toBeInTheDocument()
    expect(httpSwitch).toHaveAttribute('aria-checked', 'false')

    await userEvent.click(screen.getByRole('button', { name: 'Entendo o risco, ativar' }))
    await waitFor(() => expect(httpSwitch).toHaveAttribute('aria-checked', 'true'))
    expect(screen.getByTestId('e2ee-dangerous-badge')).toBeInTheDocument()
  })

  it('completes one-step provider setup, runs sync now and restore from remote, and handles local .unificamailbak backup', async () => {
    const client = createMockClient()
    const restoreSpy = vi.spyOn(client, 'e2eeSyncRestoreFromRemote')
    render(<SyncBackupPane client={client} />)

    // One-step GitHub Gist setup: token + passphrase -> Save chains saveConfig + setupOrUnlock and presents recovery key.
    await userEvent.click(await screen.findByRole('button', { name: 'GitHub' }))
    await userEvent.type(await screen.findByLabelText('Token de acesso'), 'ghp_test_token')
    await userEvent.type(screen.getByLabelText('Frase secreta de sincronização'), 'my-strong-passphrase')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Salve sua chave de recuperação da sincronização')).toBeInTheDocument()
    const firstRecoveryDialog = screen.getByTestId('e2ee-recovery-words').closest<HTMLElement>('[role="dialog"]')
    if (!firstRecoveryDialog) throw new Error('first setup recovery dialog missing')
    await userEvent.click(within(firstRecoveryDialog).getByRole('button', { name: /^(?:Concluído|Concluir)$/ }))
    await waitFor(() => expect(screen.getByTestId('e2ee-sync-phase-badge')).toHaveTextContent('Pronto'))

    // Run immediate sync
    await userEvent.click(screen.getByRole('button', { name: 'Sincronizar agora' }))
    expect(await screen.findByText('Sincronização criptografada concluída.')).toBeInTheDocument()

    // Restore from remote requires destructive confirmation modal before invoking RPC.
    await userEvent.click(screen.getByRole('button', { name: 'Restaurar do remoto' }))
    expect(await screen.findByText(/Substitui os itens de sincronização selecionados neste dispositivo pelos do cofre remoto/)).toBeInTheDocument()
    const confirmButtons = screen.getAllByRole('button', { name: 'Restaurar' })
    await userEvent.click(confirmButtons[confirmButtons.length - 1])
    await waitFor(() => expect(restoreSpy).toHaveBeenCalledOnce())
    expect(await screen.findByText(/Configurações locais restauradas do cofre remoto/)).toBeInTheDocument()

    // Top-card local `.unificamailbak` export dialog
    await userEvent.click(screen.getByRole('button', { name: 'Exportar' }))
    const passInput = await screen.findByPlaceholderText('Digite a frase secreta do backup')
    const confirmInput = screen.getByPlaceholderText('Digite a frase secreta novamente')
    await userEvent.type(passInput, 'backup-secret-1')
    await userEvent.type(confirmInput, 'backup-secret-1')
    await userEvent.click(screen.getByRole('button', { name: 'Exportar backup…' }))
    expect(await screen.findByText('Backup criptografado exportado.')).toBeInTheDocument()

    // Top-card local `.unificamailbak` restore dialog shows decoupled source appVersion, source kind & device ID
    await userEvent.click(screen.getByRole('button', { name: 'Restaurar' }))
    const restorePass = await screen.findByPlaceholderText('Digite a frase secreta do backup')
    await userEvent.type(restorePass, 'backup-secret-1')
    await userEvent.click(screen.getByRole('button', { name: 'Descriptografar e visualizar' }))
    const previewMeta = await screen.findByTestId('e2ee-preview-meta')
    expect(previewMeta).toHaveTextContent('UnificaMail v0.8.0')
    expect(previewMeta).toHaveTextContent('Backup manual')
    expect(previewMeta).toHaveTextContent('dev_mock0001')
    await userEvent.click(screen.getByRole('button', { name: 'Restaurar agora' }))
    expect(await screen.findByText(/5 registro\(s\) de configuração restaurado\(s\) do backup criptografado/)).toBeInTheDocument()
  })

  it('shows, copies and saves the sync recovery key, and resets a forgotten passphrase with it', async () => {
    const client = createMockClient()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    const recoverySpy = vi.spyOn(client, 'e2eeSyncRecoveryKey')
    const saveSpy = vi.spyOn(client, 'saveSyncRecoveryKey')
    const resetSpy = vi.spyOn(client, 'e2eeSyncResetPassphrase')
    render(<SyncBackupPane client={client} />)

    await userEvent.click(await screen.findByRole('button', { name: 'GitHub' }))
    await userEvent.type(await screen.findByLabelText('Frase secreta de sincronização'), 'vault-pass-1')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Salve sua chave de recuperação da sincronização')).toBeInTheDocument()
    const initRecoveryDialog = screen.getByTestId('e2ee-recovery-words').closest<HTMLElement>('[role="dialog"]')
    if (!initRecoveryDialog) throw new Error('first setup recovery dialog missing')
    await userEvent.click(within(initRecoveryDialog).getByRole('button', { name: /^(?:Concluído|Concluir)$/ }))
    await waitFor(() => expect(screen.getByTestId('e2ee-sync-phase-badge')).toHaveTextContent('Pronto'))

    // Viewing the words needs the passphrase first.
    await userEvent.click(screen.getByRole('button', { name: 'Ver chave de recuperação' }))
    expect(await screen.findByText('Digite sua frase secreta de sincronização atual para exibir a chave de recuperação.')).toBeInTheDocument()
    expect(screen.queryByTestId('e2ee-recovery-words')).not.toBeInTheDocument()
    await userEvent.type(screen.getByPlaceholderText('Digite a frase secreta de sincronização'), 'vault-pass-1')
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar chave de recuperação' }))

    const words = await screen.findByTestId('e2ee-recovery-words')
    expect(recoverySpy).toHaveBeenCalledWith({ passphrase: 'vault-pass-1' })
    expect(words).toHaveTextContent('abandon ability able')
    expect(screen.getByText(/Sua chave de recuperação é tão importante quanto sua frase secreta/)).toBeInTheDocument()
    expect(screen.getByText('24 palavras')).toBeInTheDocument()

    // Copy takes the whole phrase, not just the visible part.
    await userEvent.click(screen.getByRole('button', { name: 'Copiar' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^abandon ability .* actual$/)))
    expect(await screen.findByRole('button', { name: 'Copiado' })).toBeInTheDocument()

    // Saving writes the same phrase with its explanation.
    await userEvent.click(screen.getByRole('button', { name: 'Salvar em arquivo' }))
    await waitFor(() => expect(saveSpy).toHaveBeenCalledOnce())
    expect(saveSpy.mock.calls[0][0]).toContain('Chave de recuperação de sincronização do UnificaMail')
    expect(saveSpy.mock.calls[0][0]).toContain('actual')
    expect(await screen.findByText('Chave de recuperação salva no local escolhido.')).toBeInTheDocument()
    const recoveryDialog = screen.getByTestId('e2ee-recovery-words').closest<HTMLElement>('[role="dialog"]')
    if (!recoveryDialog) throw new Error('recovery dialog missing')
    await userEvent.click(within(recoveryDialog).getByRole('button', { name: /^(?:Concluído|Concluir)$/ }))

    // Locking the device then forgetting the passphrase leads to the reset dialog.
    await userEvent.click(screen.getByRole('button', { name: 'Bloquear este dispositivo' }))
    await waitFor(() => expect(screen.getByTestId('e2ee-sync-phase-badge')).toHaveTextContent('Bloqueado'))
    await userEvent.click(screen.getByRole('button', { name: 'Desbloquear' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Esqueceu sua frase secreta?' }))
    const keyBox = await screen.findByLabelText('Chave de recuperação')
    await userEvent.type(keyBox, 'abandon ability able')
    await userEvent.type(screen.getAllByPlaceholderText('Nova frase secreta de sincronização')[0], 'vault-pass-2')
    const confirm = screen.getByPlaceholderText('Digite a frase secreta novamente')
    await userEvent.type(confirm, 'vault-pass-2')
    await userEvent.click(screen.getByRole('button', { name: 'Redefinir frase secreta' }))
    await waitFor(() => expect(resetSpy).toHaveBeenCalledOnce())
    expect(resetSpy.mock.calls[0][0]).toEqual({
      recoveryKey: 'abandon ability able',
      newPassphrase: 'vault-pass-2',
    })
    expect(await screen.findByText('Frase secreta de sincronização redefinida; este dispositivo permanece desbloqueado.')).toBeInTheDocument()
  })

  it('opens a .unificamailbak archive with its recovery key instead of the passphrase', async () => {
    const client = createMockClient()
    const previewSpy = vi.spyOn(client, 'e2eeBackupPreview')
    render(<SyncBackupPane client={client} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Restaurar' }))
    await userEvent.click(await screen.findByRole('radio', { name: 'Chave de recuperação' }))
    await userEvent.type(screen.getByLabelText('Chave de recuperação'), 'abandon ability able')
    await userEvent.click(screen.getByRole('button', { name: 'Descriptografar e visualizar' }))
    await waitFor(() => expect(previewSpy).toHaveBeenCalledOnce())
    expect(previewSpy.mock.calls[0][0]).toEqual({
      backupToken: 'mock-backup-token-1',
      recoveryKey: 'abandon ability able',
    })
    expect(await screen.findByTestId('e2ee-preview-meta')).toBeInTheDocument()
  })

  it('rolls back half-saved config on failed initial setup without duplicating error text', async () => {
    const client = createMockClient()
    const disconnectSpy = vi.spyOn(client, 'e2eeSyncDisconnect')
    vi.spyOn(client, 'e2eeSyncSetupOrUnlock').mockRejectedValueOnce(
      new UnificaMailClientError({
        code: 'syncDirectoryMissing',
        message: 'A pasta pai remota não existe e o servidor recusou a criação automática. Crie a pasta no servidor primeiro.',
        field: null,
      }),
    )
    render(<SyncBackupPane client={client} />)

    await userEvent.click(await screen.findByRole('button', { name: 'WebDAV' }))
    await userEvent.type(await screen.findByLabelText('URL do servidor'), 'https://dav.jianguoyun.com/dav/')
    expect(await screen.findByTestId('e2ee-webdav-jianguoyun-hint')).toHaveTextContent('senha de aplicativo de terceiros')

    await userEvent.type(screen.getByLabelText('Frase secreta de sincronização'), 'first-pass-123')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(disconnectSpy).toHaveBeenCalledOnce())
    const matches = await screen.findAllByText(
      'A pasta pai remota não existe e o servidor recusou a criação automática. Crie a pasta no servidor primeiro.',
    )
    expect(matches).toHaveLength(1)

    // Closing the modal leaves the page cleanly in "Não configurado" instead of "Aguardando desbloqueio".
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(await screen.findByTestId('e2ee-sync-phase-badge')).toHaveTextContent(/(?:Não configurado|Nenhum configurado)/)
  })

  it('requires confirm passphrase when testConnection reports empty remote and defaults S3 to us-east-1 + pathStyle', async () => {
    const client = createMockClient()
    render(<SyncBackupPane client={client} />)

    await userEvent.click(await screen.findByRole('button', { name: 'S3' }))
    const regionInput = await screen.findByLabelText('Região')
    expect(regionInput).toHaveAttribute('placeholder', 'us-east-1')
    expect(regionInput).toHaveValue('')
    expect(screen.getByRole('switch', { name: /path-style/ })).toHaveAttribute('aria-checked', 'true')

    await userEvent.type(screen.getByLabelText('URL do endpoint'), 'https://s3.example.com')
    await userEvent.type(screen.getByLabelText('Bucket'), 'unificamail-vault')
    await userEvent.type(screen.getByLabelText('Access Key ID'), 'ak_123')

    // Probing an empty remote switches passphrase field to new-vault creation with confirmation.
    await userEvent.click(screen.getByRole('button', { name: 'Testar conexão' }))
    expect(await screen.findByText('Conexão bem-sucedida. Ainda não existe um cofre remoto.')).toBeInTheDocument()
    const newPassInput = await screen.findByLabelText('Definir frase secreta de sincronização')
    const confirmInput = screen.getByLabelText('Confirmar frase secreta')
    const saveBtn = screen.getByRole('button', { name: 'Salvar' })

    await userEvent.type(newPassInput, 'brand-new-pass')
    await userEvent.type(confirmInput, 'wrong-confirm')
    expect(screen.getByText('As duas frases secretas não coincidem.')).toBeInTheDocument()
    expect(saveBtn).toBeDisabled()

    await userEvent.clear(confirmInput)
    await userEvent.type(confirmInput, 'brand-new-pass')
    expect(saveBtn).toBeEnabled()
  })
})
