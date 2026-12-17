import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createMockClient } from '@/lib/mock-client'
import { withTitleBar } from '@/test/title-bar'
import { Workbench } from './workbench'

async function renderWorkbench(navCollapsed = false) {
  const client = createMockClient()
  if (navCollapsed) await client.updateSettings({ layout: { navCollapsed: true } })
  const refreshSync = vi.spyOn(client, 'refreshSync')
  const createDraft = vi.spyOn(client, 'createDraft')
  const updateProfile = vi.spyOn(client, 'updateProfile')
  render(withTitleBar(<Workbench client={client} />))
  await screen.findByRole('list', { name: 'Lista de mensagens' })
  return {
    client,
    refreshSync,
    createDraft,
    updateProfile,
    nav: within(screen.getByRole('navigation', { name: 'Navegação de caixas de correio' })),
  }
}

describe('sidebar account context menu', () => {
  it('syncs, composes from account, copies address, changes color, and opens account settings from the expanded sidebar', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })

    const { client, refreshSync, createDraft, updateProfile, nav } = await renderWorkbench(false)
    const [work, personal] = await client.listAccounts()
    const row = nav.getByRole('button', { name: work.displayName })

    // 1. Sync now
    fireEvent.contextMenu(row)
    const menu = await screen.findByRole('menu', { name: `Menu da conta ${work.displayName}` })
    await user.click(within(menu).getByRole('menuitem', { name: 'Sincronizar agora' }))
    expect(refreshSync).toHaveBeenCalledWith(work.id)

    // 2. Compose from a specific (non-first) account
    const personalRow = nav.getByRole('button', { name: personal.displayName })
    fireEvent.contextMenu(personalRow)
    const personalMenu = await screen.findByRole('menu', { name: `Menu da conta ${personal.displayName}` })
    await user.click(within(personalMenu).getByRole('menuitem', { name: 'Nova mensagem desta conta' }))
    await waitFor(() => expect(createDraft).toHaveBeenCalledWith(expect.objectContaining({ accountId: personal.id })))

    // 3. Copy email address
    fireEvent.contextMenu(row)
    const copyMenu = await screen.findByRole('menu', { name: `Menu da conta ${work.displayName}` })
    await user.click(within(copyMenu).getByRole('menuitem', { name: 'Copiar endereço de e-mail' }))
    expect(writeText).toHaveBeenCalledWith(work.emailAddress)

    // 4. Change identification color via submenu
    fireEvent.contextMenu(row)
    const colorMenu = await screen.findByRole('menu', { name: `Menu da conta ${work.displayName}` })
    await user.click(within(colorMenu).getByRole('menuitem', { name: 'Cor de identificação' }))
    const redOption = await screen.findByRole('menuitemradio', { name: 'Vermelho' })
    fireEvent.click(redOption)
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({
      accountId: work.id,
      profile: {
        displayName: work.displayName,
        color: '#dc2626',
        senderName: work.senderName,
        useProviderIcon: work.useProviderIcon,
        syncWindow: work.syncWindow,
      },
    }))

    // 5. Open account settings pre-selected on the right-clicked account
    fireEvent.contextMenu(personalRow)
    const settingsMenu = await screen.findByRole('menu', { name: `Menu da conta ${personal.displayName}` })
    await user.click(within(settingsMenu).getByRole('menuitem', { name: 'Configurações da conta…' }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByLabelText('Nome da conta')).toHaveValue(personal.displayName)
  })

  it('opens the same account context menu from the collapsed icon rail without triggering the folder dropdown', async () => {
    const user = userEvent.setup()
    const { client, refreshSync, nav } = await renderWorkbench(true)
    const [work] = await client.listAccounts()

    const railButton = nav.getByRole('button', { name: new RegExp(`^${work.displayName}`) })
    fireEvent.contextMenu(railButton)
    const menu = await screen.findByRole('menu', { name: `Menu da conta ${work.displayName}` })
    expect(within(menu).getByRole('menuitem', { name: 'Sincronizar agora' })).toBeInTheDocument()
    expect(within(menu).getByRole('menuitem', { name: 'Nova mensagem desta conta' })).toBeInTheDocument()
    expect(within(menu).getByRole('menuitem', { name: 'Copiar endereço de e-mail' })).toBeInTheDocument()
    expect(within(menu).getByRole('menuitem', { name: 'Cor de identificação' })).toBeInTheDocument()
    expect(within(menu).getByRole('menuitem', { name: 'Configurações da conta…' })).toBeInTheDocument()

    await user.click(within(menu).getByRole('menuitem', { name: 'Sincronizar agora' }))
    expect(refreshSync).toHaveBeenCalledWith(work.id)
  })
})
