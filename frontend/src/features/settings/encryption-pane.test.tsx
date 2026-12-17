import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from '@/components/ui/toast'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import type { OpenPgpImportPreview, OpenPgpKeyInfo, OpenPgpState } from '@/generated/accounts'
import { UnificaMailClientError } from '@/lib/unificamail-client'
import { EncryptionPane } from './encryption-pane'
import { formatFingerprint, readKeyFile } from './openpgp-queries'

vi.mock('@/components/ui/toast', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn(), close: vi.fn() } }))

const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')

afterEach(() => {
  vi.clearAllMocks()
  if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
  else Reflect.deleteProperty(navigator, 'clipboard')
})

const FINGERPRINT = '018DD354939111B4580660804E3A522ECB5816EE'

function key(overrides: Partial<OpenPgpKeyInfo> = {}): OpenPgpKeyInfo {
  return {
    fingerprint: FINGERPRINT,
    keyId: FINGERPRINT.slice(24),
    version: 4,
    algorithm: 'RSA 3072',
    createdAt: '2026-12-08T00:00:00Z',
    expiresAt: '2028-12-07T00:00:00Z',
    status: 'valid',
    userIds: [{ value: 'Lin Chen <lin@example.com>', name: 'Lin Chen', email: 'lin@example.com', primary: true, revoked: false }],
    subkeys: [{
      fingerprint: 'B'.repeat(40), keyId: 'B'.repeat(16), algorithm: 'RSA 3072', createdAt: '2026-12-08T00:00:00Z',
      expiresAt: null, status: 'valid', canEncrypt: true, canSign: false, canAuthenticate: false,
    }],
    canEncrypt: true,
    canSign: true,
    hasSecret: false,
    importedAt: '2026-12-08T00:00:00Z',
    ...overrides,
  }
}

function setup(state: Partial<OpenPgpState> = {}) {
  const client = testClient([exampleAccount()])
  const initial: OpenPgpState = { keys: [], ownAddresses: ['lin@example.com'], senderKeys: [], ...state }
  client.openPgpState.mockResolvedValue(initial)
  render(<EncryptionPane client={client} />)
  return { client, initial }
}

/** One of the user's own keys: with a secret key, no subkeys. */
function ownKey(overrides: Partial<OpenPgpKeyInfo> = {}): OpenPgpKeyInfo {
  return key({ algorithm: 'EdDSA Ed25519', expiresAt: '2029-12-07T00:00:00Z', subkeys: [], hasSecret: true, ...overrides })
}

async function openKey() {
  await userEvent.click(await screen.findByRole('button', { name: /Lin Chen/ }))
}

const lockedPreview: OpenPgpImportPreview = {
  candidates: [{ key: key({ hasSecret: true, importedAt: null }), secretLocked: true, existing: 'none' }],
  skipped: 1,
}

describe('OpenPGP key manager', () => {
  it('starts empty with a row per own address', async () => {
    setup()
    expect(await screen.findByText('Nenhuma chave ainda.')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'lin@example.com' })).toHaveTextContent(/(?:Nenhum|Nenhuma)/)
  })

  it('previews pasted keys and imports them with the secret key password', async () => {
    const { client, initial } = setup()
    client.previewOpenPgpImport.mockResolvedValue(lockedPreview)
    client.importOpenPgpKeys.mockResolvedValue({
      outcomes: [{ fingerprint: FINGERPRINT, change: 'added', secretAdded: true }],
      state: { ...initial, keys: [key({ hasSecret: true })] },
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Importar chaves…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Importar chaves OpenPGP' })
    const continueButton = within(dialog).getByRole('button', { name: /^(?:Retomar|Continuar)$/ })
    expect(continueButton).toBeDisabled()
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Texto da chave' }), '-----BEGIN PGP PRIVATE KEY BLOCK-----')
    await userEvent.click(continueButton)
    expect(client.previewOpenPgpImport).toHaveBeenCalledWith({ kind: 'armored', text: '-----BEGIN PGP PRIVATE KEY BLOCK-----' })

    expect(await within(dialog).findByText('Lin Chen <lin@example.com>')).toBeInTheDocument()
    expect(within(dialog).getByText(formatFingerprint(FINGERPRINT))).toBeInTheDocument()
    expect(within(dialog).getByText('1 chave nestes dados não pode ser usada e foi ignorada.')).toBeInTheDocument()
    const importButton = within(dialog).getByRole('button', { name: 'Importar 1 chave' })
    expect(importButton).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText('Senha da chave secreta'), 'secret words')
    await userEvent.click(importButton)

    await waitFor(() => expect(client.importOpenPgpKeys).toHaveBeenCalledWith({
      source: { kind: 'armored', text: '-----BEGIN PGP PRIVATE KEY BLOCK-----' },
      fingerprints: [FINGERPRINT],
      passphrase: 'secret words',
    }))
    expect(toast.success).toHaveBeenCalledWith('1 chave importada')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByText('1 chave')).toBeInTheDocument()
  })

  it('keeps the dialog open and explains a wrong password', async () => {
    const { client } = setup()
    client.previewOpenPgpImport.mockResolvedValue(lockedPreview)
    client.importOpenPgpKeys.mockRejectedValue(new UnificaMailClientError({ code: 'openPgpWrongPassphrase', message: 'A senha não desbloqueia esta chave secreta.', field: null }))

    await userEvent.click(await screen.findByRole('button', { name: 'Importar chaves…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Importar chaves OpenPGP' })
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Texto da chave' }), 'x')
    await userEvent.click(within(dialog).getByRole('button', { name: /^(?:Retomar|Continuar)$/ }))
    await userEvent.type(await within(dialog).findByLabelText('Senha da chave secreta'), 'guess')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Importar 1 chave' }))

    const alert = await within(dialog).findByRole('alert')
    expect(alert).toHaveTextContent('Não foi possível importar as chaves')
    expect(alert).toHaveTextContent('A senha não desbloqueia esta chave secreta.')
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('shows why pasted text holds no keys', async () => {
    const { client } = setup()
    client.previewOpenPgpImport.mockRejectedValue(new UnificaMailClientError({ code: 'openPgpNoKeys', message: 'Nenhuma chave OpenPGP utilizável foi encontrada.', field: null }))
    await userEvent.click(await screen.findByRole('button', { name: 'Importar chaves…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Importar chaves OpenPGP' })
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Texto da chave' }), 'hello')
    await userEvent.click(within(dialog).getByRole('button', { name: /^(?:Retomar|Continuar)$/ }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Nenhuma chave OpenPGP utilizável foi encontrada.')
  })

  it('reads a picked key file as base64', async () => {
    const { client } = setup()
    client.previewOpenPgpImport.mockResolvedValue({ candidates: [{ key: key({ importedAt: null }), secretLocked: false, existing: 'none' }], skipped: 0 })
    await userEvent.click(await screen.findByRole('button', { name: 'Importar chaves…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Importar chaves OpenPGP' })
    const bytes = new Uint8Array([0x99, 0x01, 0x8d, 0x04, 0xff])
    await userEvent.upload(within(dialog).getByTestId('openpgp-key-file'), new File([bytes], 'lin.gpg'))
    await waitFor(() => expect(client.previewOpenPgpImport).toHaveBeenCalledWith({ kind: 'file', base64: 'mQGNBP8=' }))
    // A public key needs no password.
    expect(await within(dialog).findByRole('button', { name: 'Importar 1 chave' })).toBeEnabled()
    expect(within(dialog).queryByLabelText('Senha da chave secreta')).not.toBeInTheDocument()
  })

  it('copies a public key to share it', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    const { client } = setup({ keys: [key()] })
    client.exportOpenPgpPublicKey.mockResolvedValue('-----BEGIN PGP PUBLIC KEY BLOCK-----')
    await userEvent.click(await screen.findByRole('button', { name: 'Copiar chave pública' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('-----BEGIN PGP PUBLIC KEY BLOCK-----'))
    expect(client.exportOpenPgpPublicKey).toHaveBeenCalledWith(FINGERPRINT)
    expect(toast.success).toHaveBeenCalledWith('Chave pública copiada')
  })

  it('shows key details when a key is expanded', async () => {
    setup({ keys: [key()] })
    await userEvent.click(await screen.findByRole('button', { name: /Lin Chen/ }))
    const fingerprint = await screen.findByText(formatFingerprint(FINGERPRINT))
    expect(fingerprint).toBeInTheDocument()
    expect(fingerprint).toHaveClass('select-all')
    const details = fingerprint.closest('dl')
    expect(details).toHaveClass('select-text', '[&_dt]:select-none')
    expect(details).not.toHaveClass('[&_dd]:select-text')
    expect(screen.getAllByText('RSA 3072').length).toBeGreaterThan(0)
    expect(screen.getByText('Assinar · Criptografar')).toBeInTheDocument()
  })

  it('asks before deleting a secret key and confirms it explicitly', async () => {
    const secret = key({ hasSecret: true })
    const { client, initial } = setup({ keys: [secret], senderKeys: [{ address: 'lin@example.com', fingerprint: FINGERPRINT, encryptByDefault: false, signByDefault: false }] })
    client.deleteOpenPgpKey.mockResolvedValue(initial)
    expect(await screen.findByText('Chave secreta')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Excluir' }))
    const alert = await screen.findByRole('alertdialog', { name: 'Excluir esta chave e sua chave secreta?' })
    expect(alert).toHaveTextContent('Sem um backup da chave secreta, você não poderá mais ler e-mails criptografados para ela.')
    await userEvent.click(within(alert).getByRole('button', { name: 'Excluir chave e chave secreta' }))
    await waitFor(() => expect(client.deleteOpenPgpKey).toHaveBeenCalledWith({ fingerprint: FINGERPRINT, confirmSecret: true }))
  })

  it('chooses the personal key of an address', async () => {
    const secret = key({ hasSecret: true })
    const publicOnly = key({ fingerprint: 'C'.repeat(40), keyId: 'C'.repeat(16), userIds: [{ value: 'Bob <bob@example.com>', name: 'Bob', email: 'bob@example.com', primary: true, revoked: false }] })
    const { client, initial } = setup({ keys: [secret, publicOnly] })
    client.setOpenPgpSenderKey.mockResolvedValue({ ...initial, keys: [secret, publicOnly], senderKeys: [{ address: 'lin@example.com', fingerprint: FINGERPRINT, encryptByDefault: false, signByDefault: false }] })
    await userEvent.click(await screen.findByRole('combobox', { name: 'lin@example.com' }))
    // Only keys with a secret key are offered.
    expect(screen.queryByRole('option', { name: /Bob/ })).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole('option', { name: /Lin Chen/ }))
    await waitFor(() => expect(client.setOpenPgpSenderKey).toHaveBeenCalledWith({ address: 'lin@example.com', fingerprint: FINGERPRINT }))
  })
})

describe('key file reading', () => {
  it('base64-encodes bytes across chunk boundaries', async () => {
    const bytes = new Uint8Array(0x8000 * 2 + 3).map((_, index) => index % 251)
    const encoded = await readKeyFile(new Blob([bytes]))
    expect(Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0))).toEqual(bytes)
  })
})

describe('import dialog navigation', () => {
  it('keeps the pasted text when going back from the review', async () => {
    const { client } = setup()
    client.previewOpenPgpImport.mockResolvedValue(lockedPreview)
    await userEvent.click(await screen.findByRole('button', { name: 'Importar chaves…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Importar chaves OpenPGP' })
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Texto da chave' }), 'pasted block')
    await userEvent.click(within(dialog).getByRole('button', { name: /^(?:Retomar|Continuar)$/ }))
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Voltar' }))
    expect(within(dialog).getByRole('textbox', { name: 'Texto da chave' })).toHaveValue('pasted block')
  })

  it('lets the user select a candidate fingerprint without toggling its checkbox', async () => {
    const { client } = setup()
    client.previewOpenPgpImport.mockResolvedValue(lockedPreview)
    await userEvent.click(await screen.findByRole('button', { name: 'Importar chaves…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Importar chaves OpenPGP' })
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Texto da chave' }), 'pasted block')
    await userEvent.click(within(dialog).getByRole('button', { name: /^(?:Retomar|Continuar)$/ }))

    const checkbox = await within(dialog).findByRole('checkbox', { name: 'Lin Chen <lin@example.com>' })
    const fingerprint = within(dialog).getByText(formatFingerprint(FINGERPRINT))
    expect(checkbox).toBeChecked()
    expect(fingerprint).toHaveClass('select-all')

    await userEvent.click(fingerprint)
    expect(checkbox).toBeChecked()

    await userEvent.click(within(dialog).getByText('Lin Chen <lin@example.com>'))
    expect(checkbox).not.toBeChecked()
  })
})

describe('creating a key', () => {
  it('creates a key for an own address with the chosen settings', async () => {
    const { client, initial } = setup()
    client.generateOpenPgpKey.mockResolvedValue({ fingerprint: FINGERPRINT, state: { ...initial, keys: [ownKey()] } })
    await userEvent.click(await screen.findByRole('button', { name: 'Criar chave…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Criar uma chave OpenPGP' })
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nome' }), 'Lin Chen')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar chave' }))
    await waitFor(() => expect(client.generateOpenPgpKey).toHaveBeenCalledWith({
      address: 'lin@example.com', name: 'Lin Chen', algorithm: 'curve25519', expiresInDays: 1095,
    }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('keeps the dialog open with the reason when it fails', async () => {
    const { client } = setup()
    client.generateOpenPgpKey.mockRejectedValue(new UnificaMailClientError({ code: 'validation', message: 'x', field: 'name' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Criar chave…' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar chave' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Não foi possível criar a chave')
  })
})

describe('personal key defaults', () => {
  it('turns encryption and signing on for new messages from an address', async () => {
    const { client, initial } = setup({
      keys: [ownKey()],
      senderKeys: [{ address: 'lin@example.com', fingerprint: FINGERPRINT, encryptByDefault: false, signByDefault: false }],
    })
    client.setOpenPgpSenderDefaults.mockResolvedValue({ ...initial, keys: [ownKey()], senderKeys: [{ address: 'lin@example.com', fingerprint: FINGERPRINT, encryptByDefault: true, signByDefault: false }] })
    await userEvent.click(await screen.findByRole('switch', { name: 'Criptografar novas mensagens' }))
    await waitFor(() => expect(client.setOpenPgpSenderDefaults).toHaveBeenCalledWith({ address: 'lin@example.com', encryptByDefault: true, signByDefault: false }))
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Criptografar novas mensagens' })).toBeChecked())
  })

  it('shows no defaults for an address without a personal key', async () => {
    setup({ keys: [ownKey()] })
    await screen.findByRole('combobox', { name: 'lin@example.com' })
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  })
})

describe('managing an own key', () => {
  it('offers expiry, backup and revoke only for keys with a secret key', async () => {
    setup({ keys: [key()] })
    await openKey()
    expect(screen.queryByRole('button', { name: 'Fazer backup da chave secreta…' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Revogar…' })).not.toBeInTheDocument()
  })

  it('changes the expiry', async () => {
    const { client, initial } = setup({ keys: [ownKey()] })
    client.setOpenPgpExpiry.mockResolvedValue({ ...initial, keys: [ownKey()] })
    await openKey()
    await userEvent.click(screen.getByRole('button', { name: 'Alterar validade…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Alterar validade' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.setOpenPgpExpiry).toHaveBeenCalledWith({ fingerprint: FINGERPRINT, expiresInDays: 1095 }))
  })

  it('revokes with a reason after an explicit confirmation', async () => {
    const { client, initial } = setup({ keys: [ownKey()] })
    client.revokeOpenPgpKey.mockResolvedValue({ ...initial, keys: [ownKey({ status: 'revoked' })] })
    await openKey()
    await userEvent.click(screen.getByRole('button', { name: 'Revogar…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Revogar esta chave?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Revogar chave' }))
    await waitFor(() => expect(client.revokeOpenPgpKey).toHaveBeenCalledWith({ fingerprint: FINGERPRINT, reason: 'retired', confirm: true }))
  })

  it('backs up only with a long enough, repeated passphrase', async () => {
    const { client } = setup({ keys: [ownKey()] })
    await openKey()
    await userEvent.click(screen.getByRole('button', { name: 'Fazer backup da chave secreta…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Fazer backup da chave secreta' })
    const save = within(dialog).getByRole('button', { name: 'Salvar backup…' })
    await userEvent.type(within(dialog).getByLabelText('Senha para o backup'), 'short')
    expect(save).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText('Senha para o backup'), ' but now long')
    await userEvent.type(within(dialog).getByLabelText('Repita a senha'), 'different')
    expect(within(dialog).getByText('As senhas não coincidem.')).toBeInTheDocument()
    expect(save).toBeDisabled()
    await userEvent.clear(within(dialog).getByLabelText('Repita a senha'))
    await userEvent.type(within(dialog).getByLabelText('Repita a senha'), 'short but now long')
    await userEvent.click(save)
    await waitFor(() => expect(client.saveOpenPgpSecretKeyBackup).toHaveBeenCalledWith({ fingerprint: FINGERPRINT, passphrase: 'short but now long' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('keeps the backup dialog open when the save dialog is cancelled', async () => {
    const { client } = setup({ keys: [ownKey()] })
    client.saveOpenPgpSecretKeyBackup.mockResolvedValue({ status: 'cancelled' })
    await openKey()
    await userEvent.click(screen.getByRole('button', { name: 'Fazer backup da chave secreta…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Fazer backup da chave secreta' })
    await userEvent.type(within(dialog).getByLabelText('Senha para o backup'), 'long enough phrase')
    await userEvent.type(within(dialog).getByLabelText('Repita a senha'), 'long enough phrase')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar backup…' }))
    await waitFor(() => expect(client.saveOpenPgpSecretKeyBackup).toHaveBeenCalled())
    expect(screen.getByRole('dialog', { name: 'Fazer backup da chave secreta' })).toBeInTheDocument()
  })
})

describe('finding a key online', () => {
  it('previews a found key and imports it', async () => {
    const { client, initial } = setup()
    const found = key({ userIds: [{ value: 'Mei <mei@example.org>', name: 'Mei', email: 'mei@example.org', primary: true, revoked: false }] })
    client.lookupOpenPgpKey.mockResolvedValue({
      status: 'found', source: 'wkd', armored: '-----BEGIN PGP PUBLIC KEY BLOCK-----',
      preview: { candidates: [{ key: found, secretLocked: false, existing: 'none' }], skipped: 0 },
    })
    client.importOpenPgpKeys.mockResolvedValue({ outcomes: [{ fingerprint: FINGERPRINT, change: 'added', secretAdded: false }], state: { ...initial, keys: [found] } })
    await userEvent.click(await screen.findByRole('button', { name: 'Buscar chave online…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Buscar uma chave online' })
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Endereço de e-mail' }), 'mei@example.org')
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Buscar' })).toBeEnabled())
    await userEvent.click(within(dialog).getByRole('button', { name: 'Buscar' }))
    await waitFor(() => expect(client.lookupOpenPgpKey).toHaveBeenCalledWith({ accountId: exampleAccount().id, address: 'mei@example.org' }))
    expect(await within(dialog).findByText('Mei <mei@example.org>')).toBeInTheDocument()
    expect(within(dialog).getByText('Publicada pelo próprio domínio do endereço')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Importar' }))
    await waitFor(() => expect(client.importOpenPgpKeys).toHaveBeenCalledWith({
      source: { kind: 'armored', text: '-----BEGIN PGP PUBLIC KEY BLOCK-----' }, fingerprints: [FINGERPRINT], passphrase: null,
    }))
  })

  it('says when nothing was found', async () => {
    const { client } = setup()
    client.lookupOpenPgpKey.mockResolvedValue({ status: 'notFound' })
    await userEvent.click(await screen.findByRole('button', { name: 'Buscar chave online…' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Endereço de e-mail' }), 'nobody@example.org')
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Buscar' })).toBeEnabled())
    await userEvent.click(within(dialog).getByRole('button', { name: 'Buscar' }))
    expect(await within(dialog).findByText('Nenhuma chave foi encontrada para nobody@example.org.')).toBeInTheDocument()
    expect(client.importOpenPgpKeys).not.toHaveBeenCalled()
  })
})
