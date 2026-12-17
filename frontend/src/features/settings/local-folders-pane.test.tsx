import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { toast } from '@/components/ui/toast'
import { testClient } from '@/features/accounts/test-fixtures'
import type { Account, Folder } from '@/generated/accounts'
import { LocalFoldersPane } from './local-folders-pane'

vi.mock('@/components/ui/toast', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn(), close: vi.fn() } }))

const localAccount: Account = {
  id: 'local', revision: 1, displayName: 'Local Folders', color: null, senderName: null, useProviderIcon: false,
  syncWindow: null, emailAddress: '', providerId: null, mailboxSourceId: 'local',
  authentication: { kind: 'local' }, route: { kind: 'inherit' }, routeRevision: 1, defaultRouteRevision: null,
  connectionStatus: 'unverified', createdAt: '2026-10-16T00:00:00Z', updatedAt: '2026-10-16T00:00:00Z', backend: 'local',
}

const trash: Folder = {
  id: 'local-trash', accountId: 'local', parentId: null, name: 'Trash', role: 'trash', origin: 'local',
  selectable: true, countsKnown: true, unreadCount: 0, totalCount: 0, archivedCount: 0, archivedUnreadCount: 0,
}

const archive: Folder = {
  id: 'local-1', accountId: 'local', parentId: null, name: 'Documentos', role: 'other', origin: 'local',
  selectable: true, countsKnown: true, unreadCount: 0, totalCount: 0, archivedCount: 0, archivedUnreadCount: 0,
}

function setup(folders: Folder[]) {
  const client = testClient([localAccount])
  client.listFolders.mockImplementation(async (accountId) => folders.filter((row) => row.accountId === accountId))
  render(<LocalFoldersPane client={client} />)
  return { client, folders }
}

describe('local folders settings', () => {
  it('invites creating the first folder and lists it afterwards', async () => {
    const { client, folders } = setup([trash])
    expect(await screen.findByText('Nenhuma pasta local ainda. Uma nova pasta aparece em Pastas locais na barra lateral.')).toBeInTheDocument()
    client.createLocalFolder.mockImplementation(async (name, parentId = null) => {
      const created: Folder = { ...archive, id: 'local-2', name: name.trim(), parentId }
      folders.push(created)
      return created
    })
    await userEvent.click(screen.getByRole('button', { name: 'Nova pasta' }))
    const dialog = await screen.findByRole('dialog', { name: 'Nova pasta local' })
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nome da pasta' }), 'Recibos')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Nova pasta' }))
    await waitFor(() => expect(client.createLocalFolder).toHaveBeenCalledWith('Recibos'))
    expect(await screen.findByText('Recibos')).toBeInTheDocument()
  })

  it('renames a folder in place', async () => {
    const { client } = setup([trash, archive])
    await userEvent.click(await screen.findByRole('button', { name: 'Renomear “Documentos”' }))
    const dialog = await screen.findByRole('dialog', { name: 'Renomear pasta' })
    const input = within(dialog).getByRole('textbox', { name: 'Nome da pasta' })
    expect(input).toHaveValue('Documentos')
    await userEvent.clear(input)
    await userEvent.type(input, 'Projetos')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.renameLocalFolder).toHaveBeenCalledWith('local-1', 'Projetos'))
  })

  it('deleting offers moving mail to Trash by default or deleting permanently', async () => {
    const { client } = setup([trash, archive])
    const row = (await screen.findByText('Documentos')).closest('li') as HTMLElement
    await userEvent.click(within(row).getByRole('button', { name: 'Excluir “Documentos”' }))
    const dialog = await screen.findByRole('dialog', { name: 'Excluir “Documentos”?' })
    expect(within(dialog).getByText('Mover mensagens para a Lixeira primeiro e depois excluir a pasta')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Excluir pasta' }))
    await waitFor(() => expect(client.deleteLocalFolder).toHaveBeenCalledWith('local-1'))

    // Reopen and choose permanent deletion.
    await userEvent.click(within(row).getByRole('button', { name: 'Excluir “Documentos”' }))
    const dialog2 = await screen.findByRole('dialog', { name: 'Excluir “Documentos”?' })
    await userEvent.click(within(dialog2).getByText('Excluir permanentemente a pasta e todas as mensagens dentro dela'))
    await userEvent.click(within(dialog2).getByRole('button', { name: 'Excluir para sempre' }))
    await waitFor(() => expect(client.deleteFolder).toHaveBeenCalledWith('local-1', 'permanent'))
  })

  it('creates nested subfolders and empties local Trash offline', async () => {
    const { client } = setup([{ ...trash, totalCount: 3 }, archive])
    const row = (await screen.findByText('Documentos')).closest('li') as HTMLElement
    await userEvent.click(within(row).getByRole('button', { name: 'Nova subpasta em “Documentos”' }))
    const dialog = await screen.findByRole('dialog', { name: 'Nova pasta local' })
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nome da pasta' }), '2026')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Nova pasta' }))
    await waitFor(() => expect(client.createLocalFolder).toHaveBeenCalledWith('2026', 'local-1'))

    const trashRow = (await screen.findByText('Lixeira')).closest('li') as HTMLElement
    await userEvent.click(within(trashRow).getByRole('button', { name: 'Esvaziar “Lixeira”' }))
    const emptyDialog = await screen.findByRole('dialog', { name: 'Esvaziar “Lixeira”?' })
    await userEvent.click(within(emptyDialog).getByRole('button', { name: 'Esvaziar agora' }))
    await waitFor(() => expect(client.emptyFolder).toHaveBeenCalledWith('local-trash'))
  })

  it('imports and exports through the host dialogs', async () => {
    const { client } = setup([trash, archive])
    client.importLocalMessages.mockResolvedValue({ batchId: 'batch', folderId: 'local-1', imported: 2, duplicates: 0, failed: 0 })
    await userEvent.click(await screen.findByRole('button', { name: 'Importar para “Documentos”' }))
    await waitFor(() => expect(client.importLocalMessages).toHaveBeenCalledWith('local-1'))
    await userEvent.click(screen.getByRole('button', { name: 'Exportar “Documentos”' }))
    await waitFor(() => expect(client.exportLocalFolder).toHaveBeenCalledWith('local-1'))
  })

  it('says a skipped message is already in the local folders', async () => {
    const { client } = setup([trash, archive])
    client.importLocalMessages.mockResolvedValue({ batchId: 'batch', folderId: 'local-1', imported: 0, duplicates: 1, failed: 0 })
    await userEvent.click(await screen.findByRole('button', { name: 'Importar para “Documentos”' }))
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('1 mensagem já está nas suas pastas locais', undefined))
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('leaves the structural Trash alone', async () => {
    setup([trash, archive])
    const row = (await screen.findByText('Lixeira')).closest('li') as HTMLElement
    expect(within(row).getByText('Pasta do sistema')).toBeInTheDocument()
    expect(within(row).queryByRole('button', { name: /Excluir “/ })).not.toBeInTheDocument()
    expect(within(row).queryByRole('button', { name: /Renomear “/ })).not.toBeInTheDocument()
  })
})
