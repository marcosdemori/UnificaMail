import { StrictMode } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import type { Folder, FolderTransferProgress } from '@/generated/accounts'
import { TooltipProvider } from '@/components/ui/tooltip'
import { UnificaMailClientError } from '@/lib/unificamail-client'
import { MailSidebar } from './mail-sidebar'
import { FolderTransferDialog } from './folder-transfer-dialog'

const imapAccount = exampleAccount({
  id: 'acc-imap',
  displayName: '工作邮箱',
  emailAddress: 'alice@example.com',
})

const remoteFolder: Folder = {
  id: 'folder-remote',
  accountId: imapAccount.id,
  parentId: null,
  name: 'Archive',
  role: 'archive',
  origin: 'remote',
  selectable: true,
  countsKnown: true,
  unreadCount: 0,
  totalCount: 3,
  archivedCount: 0,
  archivedUnreadCount: 0,
}

const virtualMirrorFolder: Folder = {
  id: 'folder-starred',
  accountId: imapAccount.id,
  parentId: null,
  name: 'Starred',
  role: 'other',
  origin: 'remote',
  selectable: true,
  countsKnown: false,
  unreadCount: 0,
  totalCount: 0,
  archivedCount: 0,
  archivedUnreadCount: 0,
  onDemandSync: true,
  virtualSummary: true,
}

const pausedFolder: Folder = {
  id: 'folder-paused',
  accountId: imapAccount.id,
  parentId: null,
  name: 'OldMail',
  role: 'other',
  origin: 'remote',
  selectable: true,
  countsKnown: true,
  unreadCount: 0,
  totalCount: 5,
  archivedCount: 0,
  archivedUnreadCount: 0,
  onDemandSync: false,
  syncPaused: true,
}

describe('folder transfer dialog and sidebar menu', () => {
  it('shows export and backup actions on normal and paused remote folders, hides them on virtual mirrors', async () => {
    const client = testClient([imapAccount])
    render(
      <TooltipProvider>
        <MailSidebar
          accounts={[imapAccount]}
          folders={[remoteFolder, virtualMirrorFolder, pausedFolder]}
          loading={false}
          syncStates={{}}
          mailbox={{ kind: 'unified', role: 'inbox' }}
          onSelect={vi.fn()}
          onOpenAccounts={vi.fn()}
          onOpenSettings={vi.fn()}
          onCompose={vi.fn()}
          draftCount={0}
          outboxCount={0}
          onRefresh={vi.fn().mockResolvedValue(undefined)}
          client={client}
          onFoldersChanged={vi.fn()}
        />
      </TooltipProvider>,
    )

    await userEvent.click(screen.getByRole('button', { name: '工作邮箱' }))

    const archiveButton = await screen.findByRole('button', { name: 'Archive' })
    fireEvent.contextMenu(archiveButton)
    expect(await screen.findByRole('menuitem', { name: 'Exportar como mbox…' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Fazer backup em pasta local…' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')

    const pausedButton = await screen.findByRole('button', { name: /OldMail/ })
    fireEvent.contextMenu(pausedButton)
    expect(await screen.findByRole('menuitem', { name: 'Exportar como mbox…' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Fazer backup em pasta local…' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')

    const starredButton = await screen.findByRole('button', { name: 'Starred' })
    fireEvent.contextMenu(starredButton)
    expect(await screen.findByRole('menuitem', { name: 'Abrir' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Exportar como mbox…' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Fazer backup em pasta local…' })).not.toBeInTheDocument()
  })

  it('tracks live export progress, supports cancellation, and cleans up gracefully', async () => {
    const client = testClient([imapAccount])
    let emit: ((event: FolderTransferProgress) => void) | undefined
    vi.mocked(client.onFolderTransfer).mockImplementation((listener) => {
      emit = listener
      return () => { emit = undefined }
    })
    let resolveExport!: (value: Awaited<ReturnType<typeof client.exportFolderMbox>>) => void
    vi.mocked(client.exportFolderMbox).mockImplementation(
      () => new Promise((resolve) => { resolveExport = resolve }),
    )
    const onClose = vi.fn()

    render(
      <FolderTransferDialog
        client={client}
        request={{ kind: 'export', folder: remoteFolder }}
        onClose={onClose}
      />,
    )

    const jobId = await waitFor(() => {
      expect(client.exportFolderMbox).toHaveBeenCalledTimes(1)
      return vi.mocked(client.exportFolderMbox).mock.calls[0][1] as string
    })

    emit?.({
      jobId,
      folderId: remoteFolder.id,
      kind: 'export',
      phase: 'downloading',
      done: 1,
      total: 3,
      skipped: 0,
      bytes: 1024,
    })

    expect(await screen.findByText('1 / 3 mensagens')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(client.cancelFolderTransfer).toHaveBeenCalledWith(jobId)

    resolveExport({
      status: 'cancelled',
      filename: 'Archive.mbox',
      totalCount: 3,
      exportedCount: 1,
      skippedCount: 0,
      bytesWritten: 1024,
    })

    expect(await screen.findByText('Exportação cancelada. Os arquivos temporários incompletos foram removidos.')).toBeInTheDocument()
    const footer = screen.getByRole('dialog').querySelector('[data-slot="dialog-footer"]') as HTMLElement
    await userEvent.click(within(footer).getByRole('button', { name: 'Fechar' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('shows created local folder name after backup and lets user open it', async () => {
    const client = testClient([imapAccount])
    const backedUpFolder: Folder = {
      id: 'local-backup-2',
      accountId: 'local',
      parentId: null,
      name: 'Archive (2)',
      role: 'other',
      origin: 'local',
      selectable: true,
      countsKnown: true,
      unreadCount: 0,
      totalCount: 2,
      archivedCount: 0,
      archivedUnreadCount: 0,
    }
    vi.mocked(client.backupFolderToLocal).mockResolvedValue({
      status: 'complete',
      targetFolder: backedUpFolder,
      totalCount: 3,
      backedUpCount: 2,
      skippedCount: 1,
      failureReasons: [{ code: 'tooLarge', count: 1 }],
    })
    const onFoldersChanged = vi.fn()
    const onOpenFolder = vi.fn()
    const onClose = vi.fn()

    render(
      <FolderTransferDialog
        client={client}
        request={{ kind: 'backup', folder: remoteFolder }}
        onClose={onClose}
        onFoldersChanged={onFoldersChanged}
        onOpenFolder={onOpenFolder}
      />,
    )

    expect(await screen.findByText('Backup de 2 mensagens feito na pasta local “Archive (2)”')).toBeInTheDocument()
    expect(screen.getByText('1 ignoradas: grande demais: 1')).toBeInTheDocument()
    expect(onFoldersChanged).toHaveBeenCalled()

    const dialog = screen.getByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Abrir pasta de backup' }))
    expect(onClose).toHaveBeenCalled()
    expect(onOpenFolder).toHaveBeenCalledWith(backedUpFolder)
  })

  it('shows ErrorNotice on failure and allows retry', async () => {
    const client = testClient([imapAccount])
    vi.mocked(client.exportFolderMbox)
      .mockRejectedValueOnce(new UnificaMailClientError({ code: 'network', message: 'Network down', field: null }))
      .mockResolvedValueOnce({
        status: 'saved',
        filename: 'Archive.mbox',
        totalCount: 3,
        exportedCount: 3,
        skippedCount: 0,
        bytesWritten: 2048,
      })

    render(
      <FolderTransferDialog
        client={client}
        request={{ kind: 'export', folder: remoteFolder }}
        onClose={vi.fn()}
      />,
    )

    expect(await screen.findByText('Falha ao exportar a pasta')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByText(/3 mensagens exportadas/)).toBeInTheDocument()
    expect(client.exportFolderMbox).toHaveBeenCalledTimes(2)
  })

  it('survives StrictMode remounts and unstable onFoldersChanged callbacks', async () => {
    const client = testClient([imapAccount])
    let emit: ((event: FolderTransferProgress) => void) | undefined
    vi.mocked(client.onFolderTransfer).mockImplementation((listener) => {
      emit = listener
      return () => { emit = undefined }
    })
    let resolveBackup!: (value: Awaited<ReturnType<typeof client.backupFolderToLocal>>) => void
    vi.mocked(client.backupFolderToLocal).mockImplementation(
      () => new Promise((resolve) => { resolveBackup = resolve }),
    )
    const backedUpFolder: Folder = {
      id: 'local-backup-strict',
      accountId: 'local',
      parentId: null,
      name: 'Archive',
      role: 'other',
      origin: 'local',
      selectable: true,
      countsKnown: true,
      unreadCount: 0,
      totalCount: 3,
      archivedCount: 0,
      archivedUnreadCount: 0,
    }
    const onFoldersChangedFirst = vi.fn()
    const onFoldersChangedSecond = vi.fn()
    const onClose = vi.fn()

    const { rerender } = render(
      <StrictMode>
        <FolderTransferDialog
          client={client}
          request={{ kind: 'backup', folder: remoteFolder }}
          onClose={onClose}
          onFoldersChanged={onFoldersChangedFirst}
        />
      </StrictMode>,
    )

    const jobId = await waitFor(() => {
      expect(client.backupFolderToLocal).toHaveBeenCalledTimes(1)
      return vi.mocked(client.backupFolderToLocal).mock.calls[0][1] as string
    })

    // Simulate parent re-render with a fresh unstable callback reference.
    rerender(
      <StrictMode>
        <FolderTransferDialog
          client={client}
          request={{ kind: 'backup', folder: remoteFolder }}
          onClose={onClose}
          onFoldersChanged={onFoldersChangedSecond}
        />
      </StrictMode>,
    )

    emit?.({
      jobId,
      folderId: remoteFolder.id,
      kind: 'backup',
      phase: 'writing',
      done: 2,
      total: 3,
      skipped: 0,
      bytes: 0,
    })
    expect(await screen.findByText('2 / 3 mensagens')).toBeInTheDocument()

    resolveBackup({
      status: 'complete',
      targetFolder: backedUpFolder,
      totalCount: 3,
      backedUpCount: 3,
      skippedCount: 0,
      failureReasons: [],
    })

    expect(await screen.findByText('Backup de 3 mensagens feito na pasta local “Archive”')).toBeInTheDocument()
    expect(client.backupFolderToLocal).toHaveBeenCalledTimes(1)
    expect(onFoldersChangedFirst).not.toHaveBeenCalled()
    expect(onFoldersChangedSecond).toHaveBeenCalledTimes(1)

    const footer = screen.getByRole('dialog').querySelector('[data-slot="dialog-footer"]') as HTMLElement
    await userEvent.click(within(footer).getByRole('button', { name: 'Fechar' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
