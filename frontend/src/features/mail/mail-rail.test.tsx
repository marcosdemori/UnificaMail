import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createMockClient } from '@/lib/mock-client'
import { withTitleBar } from '@/test/title-bar'
import { Workbench } from './workbench'

/** The workbench with its sidebar folded to the rail, as saved from an earlier session. */
async function renderRail(client = createMockClient()) {
  await client.updateSettings({ layout: { navCollapsed: true } })
  render(withTitleBar(<Workbench client={client} />))
  await screen.findByRole('list', { name: 'Lista de mensagens' })
  await screen.findByRole('button', { name: 'Expandir barra lateral' })
  return within(screen.getByRole('navigation', { name: 'Navegação de caixas de correio' }))
}

/**
 * jsdom has no layout, so every pointer lands on (0, 0), which the list/reader
 * resize handle claims (it calls `preventDefault`, and the menu then stays
 * shut). A plain click carries no pointer position and opens the menu as a
 * real click on the icon would.
 */
const openMenu = (trigger: HTMLElement) => fireEvent.click(trigger)

describe('mail rail', () => {
  it('keeps the top views as icons, named with their unread number', async () => {
    const rail = await renderRail()
    const inbox = rail.getByRole('button', { name: /^Caixa de entrada · \d+ não lida\(s\)$/ })
    expect(inbox).toHaveAttribute('aria-current', 'page')
    expect(rail.getByRole('button', { name: /^Escrever/ })).toBeInTheDocument()
    for (const name of ['Não lidas', 'Com estrela', 'Enviados', 'Mais', 'Contas', 'Configurações']) expect(rail.getByRole('button', { name })).toBeInTheDocument()
    expect(rail.queryByText('Caixas de correio')).not.toBeInTheDocument()
    const names = rail.getAllByRole('button').map((button) => button.getAttribute('aria-label') ?? '')
    const composeIndex = names.findIndex((name) => name.startsWith('Escrever'))
    expect(composeIndex).toBe(0)
    expect(names[composeIndex + 1]).toBe('Agora')
    expect(screen.getByRole('banner')).toContainElement(screen.getByRole('button', { name: 'Trocar perfil, Todas as contas' }))
    await userEvent.click(rail.getByRole('button', { name: 'Agora' }))
    expect(rail.getByRole('button', { name: 'Agora' })).toHaveAttribute('aria-current', 'page')

    await userEvent.click(rail.getByRole('button', { name: 'Com estrela' }))
    expect(await screen.findByRole('heading', { name: 'Com estrela' })).toBeInTheDocument()
    expect(rail.getByRole('button', { name: 'Com estrela' })).toHaveAttribute('aria-current', 'page')
  })

  it('opens archive, junk and trash from the Mais menu', async () => {
    const rail = await renderRail()
    openMenu(rail.getByRole('button', { name: 'Mais' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Lixeira' }))
    expect(await screen.findByRole('heading', { name: 'Lixeira' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
    expect(rail.getByRole('button', { name: 'Mais' })).toHaveAttribute('data-active')
  })

  it('lists an account folders in a menu and marks the account of the open folder', async () => {
    const rail = await renderRail()
    openMenu(rail.getByRole('button', { name: /^Trabalho/ }))
    const menu = await screen.findByRole('menu')
    for (const name of [/^Caixa de entrada/, /^Enviados/, /^UnificaMail/, /^Leste/]) expect(within(menu).getByRole('menuitem', { name })).toBeInTheDocument()
    // The mock's server archive folder is also called Arquivados, like the account's local archived row.
    expect(within(menu).getAllByRole('menuitem', { name: /^Arquivados/ })).toHaveLength(2)
    await userEvent.click(within(menu).getByRole('menuitem', { name: /^UnificaMail/ }))
    expect(await screen.findByRole('heading', { name: 'UnificaMail' })).toBeInTheDocument()
    expect(rail.getByRole('button', { name: /^Trabalho/ })).toHaveAttribute('data-active')
  })

  it('ignores unread mail in trash, drafts, sent and junk for account dots and folder menu counts', async () => {
    const client = createMockClient()
    const baseListFolders = client.listFolders.bind(client)
    client.listFolders = async (...args) => (await baseListFolders(...args)).map((folder) => {
      if (folder.role === 'trash') return { ...folder, unreadCount: 9, countsKnown: false }
      if (folder.role === 'drafts') return { ...folder, unreadCount: 5, countsKnown: false }
      if (folder.role === 'sent') return { ...folder, unreadCount: 4, countsKnown: false }
      if (folder.role === 'junk') return { ...folder, unreadCount: 7, countsKnown: false }
      return { ...folder, unreadCount: 0, countsKnown: true }
    })

    const rail = await renderRail(client)
    const workButton = rail.getByRole('button', { name: 'Trabalho' })
    expect(workButton.querySelector('.bg-primary')).not.toBeInTheDocument()

    openMenu(workButton)
    const menu = await screen.findByRole('menu')
    for (const name of ['Rascunhos', 'Enviados', 'Lixeira', 'Spam']) {
      const item = within(menu).getByRole('menuitem', { name })
      expect(within(item).queryByText(/^\d+$/)).not.toBeInTheDocument()
      expect(within(item).queryByLabelText(/Há mensagens não lidas/)).not.toBeInTheDocument()
    }
  })

  it('rolls up inbox, archive and custom folder unread counts in rail tooltip and menu while keeping junk as a dot only', async () => {
    const client = createMockClient()
    const baseListFolders = client.listFolders.bind(client)
    client.listFolders = async (...args) => (await baseListFolders(...args)).map((folder) => {
      if (folder.role === 'inbox') return { ...folder, unreadCount: 2, countsKnown: true }
      if (folder.role === 'archive') return { ...folder, unreadCount: 3, countsKnown: true }
      if (folder.role === 'other') return { ...folder, unreadCount: folder.name === 'UnificaMail' ? 1 : 0, countsKnown: true }
      if (folder.role === 'junk') return { ...folder, unreadCount: 6, countsKnown: true }
      if (folder.role === 'trash' || folder.role === 'drafts' || folder.role === 'sent') return { ...folder, unreadCount: 5, countsKnown: true }
      return folder
    })

    const rail = await renderRail(client)
    const workButton = rail.getByRole('button', { name: 'Trabalho · 6 não lida(s)' })
    expect(workButton.querySelector('.bg-primary')).toBeInTheDocument()

    openMenu(workButton)
    const menu = await screen.findByRole('menu')
    expect(within(within(menu).getByRole('menuitem', { name: /^Caixa de entrada/ })).getByText('2')).toBeInTheDocument()
    expect(within(within(menu).getAllByRole('menuitem', { name: /^Arquivados/ }).at(-1)!).getByText('3')).toBeInTheDocument()
    expect(within(within(menu).getByRole('menuitem', { name: /^UnificaMail/ })).getByText('1')).toBeInTheDocument()

    const junkItem = within(menu).getByRole('menuitem', { name: /^Spam/ })
    expect(within(junkItem).queryByText(/^\d+$/)).not.toBeInTheDocument()
    expect(within(junkItem).getByLabelText(/Há mensagens não lidas/)).toBeInTheDocument()

    for (const name of ['Rascunhos', 'Enviados', 'Lixeira']) {
      expect(within(within(menu).getByRole('menuitem', { name })).queryByText(/^\d+$/)).not.toBeInTheDocument()
    }
  })
})
