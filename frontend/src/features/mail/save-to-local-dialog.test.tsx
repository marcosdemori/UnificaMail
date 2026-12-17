import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { testClient } from '@/features/accounts/test-fixtures'
import type { Folder } from '@/generated/accounts'
import { SaveToLocalDialog } from './save-to-local-dialog'

const folder = (overrides: Partial<Folder> = {}): Folder => ({
  id: 'local-1', accountId: 'local', parentId: null, name: 'Perfil', role: 'other', origin: 'local',
  selectable: true, countsKnown: true, unreadCount: 0, totalCount: 0, archivedCount: 0, archivedUnreadCount: 0, ...overrides,
})

function setup(folders: Folder[]) {
  const client = testClient()
  const onSaved = vi.fn()
  const onFoldersChanged = vi.fn()
  render(
    <SaveToLocalDialog
      request={{ emailIds: ['a', 'b'] }}
      folders={folders}
      client={client}
      onClose={vi.fn()}
      onSaved={onSaved}
      onFoldersChanged={onFoldersChanged}
    />,
  )
  return { client, onSaved, dialog: screen.getByRole('dialog', { name: 'Salvar em pasta local' }) }
}

describe('save to local dialog', () => {
  it('copies into the picked folder, keeping the originals by default', async () => {
    const { client, onSaved, dialog } = setup([folder()])
    await userEvent.click(within(dialog).getByRole('button', { name: 'Perfil' }))
    await waitFor(() => expect(client.saveEmailsToLocal).toHaveBeenCalledWith(['a', 'b'], 'local-1', false))
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ copiedIds: ['local-copy', 'local-copy'] }))
  })

  it('can delete the originals after saving', async () => {
    const { client, dialog } = setup([folder()])
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /Excluir do local original após salvar/ }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Perfil' }))
    await waitFor(() => expect(client.saveEmailsToLocal).toHaveBeenCalledWith(['a', 'b'], 'local-1', true))
  })

  it('makes a first folder without leaving the dialog', async () => {
    const { client, dialog } = setup([])
    expect(within(dialog).getByText('Nenhuma pasta local ainda. Crie uma primeiro.')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Nova pasta' }))
    const create = await screen.findByRole('dialog', { name: 'Nova pasta local' })
    await userEvent.type(within(create).getByRole('textbox', { name: 'Nome da pasta' }), 'Recibos')
    await userEvent.click(within(create).getByRole('button', { name: 'Nova pasta' }))
    await waitFor(() => expect(client.createLocalFolder).toHaveBeenCalledWith('Recibos'))
  })
})
