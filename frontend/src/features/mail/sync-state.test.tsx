import { act, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { AccountSyncState, Folder } from '@/generated/accounts'
import { exampleAccount, exampleFolderSyncState, exampleSyncState, testClient } from '@/features/accounts/test-fixtures'
import { Workbench } from './workbench'
import { expandAccount } from '@/test/sidebar'

const account = exampleAccount()

function folder(id: string, overrides: Partial<Folder> = {}): Folder {
  return { id, accountId: account.id, parentId: null, name: id, role: 'other', selectable: true, countsKnown: true, unreadCount: 0, totalCount: 0, archivedCount: 0, origin: 'remote', archivedUnreadCount: 0, ...overrides }
}

function desktopLike(folders: Folder[] = [], states: AccountSyncState[] = []) {
  const client = testClient([account])
  let emit: (state: AccountSyncState) => void = () => undefined
  client.listFolders.mockResolvedValue(folders)
  client.listSyncStates.mockResolvedValue(states)
  client.listEmails.mockResolvedValue({ items: [], nextCursor: null, coverage: { headersComplete: false, bodiesComplete: false, indexedBodies: 0, syncedAfter: null, syncedBefore: null, windowCapped: false, historyReachedEnd: false } })
  client.onSyncState.mockImplementation((listener) => {
    emit = listener
    return () => undefined
  })
  return { client, emit: (state: AccountSyncState) => act(() => emit(state)) }
}

const failed: AccountSyncState = exampleSyncState({
  accountId: account.id,
  phase: 'failed',
  lastSyncedAt: null,
  failure: { code: 'authentication', message: 'O servidor recusou o login. Verifique o nome de usuário e a senha ou o código de autorização.', detail: 'login rejected: Invalid credentials', willRetry: false },
})

describe('folder sync in the workbench', () => {
  it('shows server folders under their system names', async () => {
    const { client } = desktopLike([folder('INBOX', { role: 'inbox' }), folder('Sent Messages', { role: 'sent' }), folder('Receipts')])
    render(<Workbench client={client} />)
    await expandAccount(account.displayName)
    const tree = within(screen.getByRole('button', { name: account.displayName }).closest('li')!)
    expect(tree.getByRole('button', { name: /^Enviados$/ })).toBeInTheDocument()
    expect(tree.getByRole('button', { name: 'Caixa de entrada' })).toBeInTheDocument()
    expect(tree.getByRole('button', { name: 'Receipts' })).toBeInTheDocument()
    expect(screen.queryByText('Sent Messages')).not.toBeInTheDocument()
  })

  it('says folders are syncing before the first listing arrives, then refetches when it does', async () => {
    const { client, emit } = desktopLike()
    render(<Workbench client={client} />)
    const hint = await screen.findByText('Sincronizando pastas…')
    expect(hint).toHaveAttribute('role', 'status')
    expect(hint.querySelector('svg')).toBeNull()

    client.listFolders.mockResolvedValue([folder('INBOX', { role: 'inbox', unreadCount: 2 })])
    emit(exampleSyncState({ folderRevision: 1, folders: [exampleFolderSyncState('INBOX')] }))
    expect(await screen.findByRole('button', { name: 'Caixa de entrada' })).toBeInTheDocument()
    expect(screen.queryByText('Sincronizando pastas…')).not.toBeInTheDocument()
  })

  it('explains a failed sync on the account row', async () => {
    const { client } = desktopLike([], [failed])
    render(<Workbench client={client} />)
    const action = await screen.findByRole('button', { name: /^Falha na sincronização: O servidor de e-mail recusou o login/ })
    expect(screen.getByText('Nenhuma pasta ainda')).toBeInTheDocument()
    await userEvent.hover(action)
    expect(await screen.findByText('login rejected: Invalid credentials', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.getByText('Tentará novamente após atualizar as configurações da conta.')).toBeInTheDocument()
  })

  it('explains a provider policy refusal without implying that editing credentials alone will fix it', async () => {
    const policyFailure: AccountSyncState = {
      ...failed,
      failure: { code: 'providerPolicy', message: 'PRIVATE_SYNTHETIC_SERVER_RESPONSE', detail: null, willRetry: false },
    }
    const { client } = desktopLike([], [policyFailure])
    render(<Workbench client={client} />)
    const action = await screen.findByRole('button', { name: /^Falha na sincronização: .*política de segurança do provedor/ })
    expect(screen.getByText('Nenhuma pasta ainda')).toBeInTheDocument()
    await userEvent.hover(action)
    expect(await screen.findByText('Após seguir as orientações do provedor, sincronize esta conta manualmente para tentar novamente.', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.queryByText('Tentará novamente após atualizar as configurações da conta.')).not.toBeInTheDocument()
    expect(screen.queryByText('PRIVATE_SYNTHETIC_SERVER_RESPONSE')).not.toBeInTheDocument()
    expect(client.refreshSync).not.toHaveBeenCalled()
  })

  it('tells the user inbox headers are syncing', async () => {
    const { client } = desktopLike([folder('INBOX', { role: 'inbox' })], [exampleSyncState({ phase: 'syncing', folders: [exampleFolderSyncState('INBOX', { phase: 'syncing' })] })])
    render(<Workbench client={client} />)
    expect(await screen.findByText('Sincronizando mensagens…')).toBeInTheDocument()
    await waitFor(() => expect(client.listEmails).toHaveBeenCalled())
  })

  it('shows unknown counts instead of a verified zero', async () => {
    const { client } = desktopLike([folder('INBOX', { role: 'inbox', countsKnown: false }), folder('Unknown', { countsKnown: false })])
    render(<Workbench client={client} />)
    await expandAccount(account.displayName)
    const count = screen.getByRole('button', { name: 'Unknown' }).closest('li')!.querySelector('[aria-label="A contagem de não lidas precisa ser atualizada"]')
    expect(count).toHaveTextContent('—')
    expect(count).not.toHaveTextContent('0')
  })
})
