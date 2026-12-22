import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { toast } from '@/components/ui/toast'
import { testClient } from '@/features/accounts/test-fixtures'
import { OfflineStoragePane } from './offline-storage-pane'

vi.mock('@/components/ui/toast', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn(), close: vi.fn() } }))

describe('offline storage settings', () => {
  it('shows total and per-folder usage and clears all offline cache after confirmation', async () => {
    const client = testClient()
    client.getOfflineStorage.mockResolvedValue({
      totalBytes: 2_097_152,
      totalMessages: 12,
      folders: [
        { folderId: 'f1', accountId: 'a1', folderName: 'Archive', accountName: '工作邮箱', keepOffline: true, bytes: 1_048_576, messages: 8 },
        { folderId: 'f2', accountId: 'a1', folderName: 'Receipts', accountName: '工作邮箱', keepOffline: false, bytes: 524_288, messages: 4 },
      ],
    })
    client.clearAllOfflineCache.mockResolvedValue({ totalBytes: 0, totalMessages: 0, folders: [] })
    render(<OfflineStoragePane client={client} />)

    expect(await screen.findByText('Cache offline total')).toBeInTheDocument()
    expect(screen.getByText('2.0 MB')).toBeInTheDocument()
    expect(screen.getByText('12 mensagens')).toBeInTheDocument()
    expect(screen.getByText('工作邮箱 · Archive')).toBeInTheDocument()
    expect(screen.getByText('Mantida offline')).toBeInTheDocument()
    expect(screen.getByText('工作邮箱 · Receipts')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Limpar todo o cache offline' }))
    const dialog = await screen.findByRole('dialog', { name: 'Limpar todo o cache offline?' })
    expect(within(dialog).getByText(/somente ao abrir/)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Limpar tudo' }))
    await waitFor(() => expect(client.clearAllOfflineCache).toHaveBeenCalledTimes(1))
    expect(toast.success).toHaveBeenCalledWith('Todo o cache offline foi limpo')
    expect(await screen.findByText('Nada foi salvo offline ainda.')).toBeInTheDocument()
  })

  it('reports a clear failure inline', async () => {
    const client = testClient()
    client.getOfflineStorage.mockResolvedValue({
      totalBytes: 1024,
      totalMessages: 1,
      folders: [{ folderId: 'f1', accountId: 'a1', folderName: 'Archive', accountName: '', keepOffline: true, bytes: 1024, messages: 1 }],
    })
    client.clearAllOfflineCache.mockRejectedValue(new Error('disk busy'))
    render(<OfflineStoragePane client={client} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Limpar todo o cache offline' }))
    const dialog = await screen.findByRole('dialog', { name: 'Limpar todo o cache offline?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Limpar tudo' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Não foi possível limpar o cache offline')
  })
})
