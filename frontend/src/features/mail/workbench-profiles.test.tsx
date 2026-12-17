import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@/test/render'
import { withTitleBar } from '@/test/title-bar'
import { searchFor } from '@/test/search'
import { exampleAccount, exampleEwsAccount, testClient } from '@/features/accounts/test-fixtures'
import type { Folder, MailProfile } from '@/generated/accounts'
import { Workbench } from './workbench'

const work = exampleAccount({ id: 'work', displayName: 'Company', emailAddress: 'work@example.com' })
const team = exampleAccount({ id: 'team', displayName: 'Operations', emailAddress: 'team@example.com' })
const personal = exampleAccount({ id: 'personal', displayName: 'Personal Mail', emailAddress: 'personal@example.com' })
const accounts = [work, team, personal]
const workProfile: MailProfile = { id: 'work-profile', name: 'Work', color: '#1d4ed8', accountIds: [work.id, team.id], defaultSenderAccountId: team.id }
const personalProfile: MailProfile = { id: 'personal-profile', name: 'Home', color: '#0d9488', accountIds: [personal.id], defaultSenderAccountId: null }
const inbox = (accountId: string): Folder => ({
  id: `inbox-${accountId}`, accountId, parentId: null, name: 'INBOX', role: 'inbox', selectable: true,
  countsKnown: true, unreadCount: 3, totalCount: 3, archivedCount: 0, origin: 'remote', archivedUnreadCount: 0,
})

function fixture() {
  const client = testClient(accounts)
  client.listFolders.mockResolvedValue(accounts.map(({ id }) => inbox(id)))
  return client
}

describe('Workbench Profiles', () => {
  it('restricts the server archive and its search to eligible remote accounts (Exchange and IMAP) in the profile while keeping the Archived heading fixed', async () => {
    const client = testClient([exampleEwsAccount(work), team, personal])
    client.listFolders.mockImplementation(async (id) => [
      inbox(id),
      {
        ...inbox(id),
        id: `archive-${id}`,
        // `work` (EWS) and `personal` (IMAP) have server archive folders; `team` does not.
        role: id === team.id ? 'other' : 'archive',
        name: id === team.id ? 'Misc' : 'Stored',
      },
    ])
    await client.updateSettings({ profiles: { profiles: [workProfile, { ...personalProfile, accountIds: [team.id] }], activeProfileId: workProfile.id } })
    render(withTitleBar(<Workbench client={client} />))
    // Active profile appears as the scope subtitle under the view heading.
    const inboxHeading = await screen.findByRole('heading', { name: 'Caixa de entrada' })
    expect(within(inboxHeading.parentElement!).getByText('Work')).toBeInTheDocument()

    await userEvent.click(await screen.findByRole('button', { name: 'Mais' }))
    await userEvent.click(screen.getByRole('button', { name: /^Arquivar$/ }))
    expect(await screen.findByRole('tab', { name: 'Local' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('heading', { name: /^Arquivados$/ })).toBeInTheDocument()
    expect(client.listEmails).toHaveBeenLastCalledWith(expect.objectContaining({ accountIds: ['team', 'work'], folderRole: 'inbox', archive: 'only' }))
    await userEvent.click(screen.getByRole('tab', { name: 'Servidor' }))
    expect(screen.getByRole('heading', { name: /^Arquivados$/ })).toBeInTheDocument()
    expect(client.listEmails).toHaveBeenLastCalledWith(expect.objectContaining({ accountIds: ['work'], folderRole: 'archive', archive: null }))
    await userEvent.click(screen.getByRole('tab', { name: 'Não lidas' }))
    await searchFor('receipt')
    await waitFor(() => expect(client.listEmails).toHaveBeenLastCalledWith(expect.objectContaining({ accountIds: ['work'], folderRole: 'archive', unread: true, text: 'receipt', archive: 'include' })))
    await userEvent.click(screen.getByRole('tab', { name: 'Local' }))
    expect(client.listEmails).toHaveBeenLastCalledWith(expect.objectContaining({ folderRole: 'inbox', unread: true, text: 'receipt', archive: 'only' }))

    // Switching to All Accounts includes both EWS (`work`) and IMAP (`personal`) server archive folders.
    fireEvent.click(screen.getByRole('button', { name: 'Trocar perfil, Work' }))
    fireEvent.click(await screen.findByRole('menuitemradio', { name: 'Todas as contas' }))
    await screen.findByRole('button', { name: 'Trocar perfil, Todas as contas' })
    if (!screen.queryByRole('button', { name: /^Arquivar$/ })) {
      await userEvent.click(screen.getByRole('button', { name: 'Mais' }))
    }
    await userEvent.click(screen.getByRole('button', { name: /^Arquivar$/ }))
    expect(within(screen.getByRole('heading', { name: /^Arquivados$/ }).parentElement!).getByText('Todas as contas')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Servidor' }))
    expect(screen.getByRole('heading', { name: /^Arquivados$/ })).toBeInTheDocument()
    await waitFor(() => expect(client.listEmails).toHaveBeenLastCalledWith(expect.objectContaining({ accountIds: ['personal', 'work'], folderRole: 'archive' })))

    // Switching to a profile whose accounts have no server archive hides the Server tab.
    fireEvent.click(screen.getByRole('button', { name: 'Trocar perfil, Todas as contas' }))
    fireEvent.click(await screen.findByRole('menuitemradio', { name: 'Home' }))
    await screen.findByRole('button', { name: 'Trocar perfil, Home' })
    await userEvent.click(screen.getByRole('button', { name: /^Arquivar$/ }))
    expect(screen.queryByRole('tab', { name: 'Servidor' })).not.toBeInTheDocument()
    expect(client.listEmails).toHaveBeenLastCalledWith(expect.objectContaining({ accountIds: ['team'], archive: 'only' }))
  })

  it('creates a profile, scopes inbox and search, then restores the selection when the workbench remounts', async () => {
    const user = userEvent.setup()
    const client = fixture()
    const view = render(withTitleBar(<Workbench client={client} />))
    const picker = await screen.findByRole('button', { name: 'Trocar perfil, Todas as contas' })
    const header = screen.getByRole('banner')
    const leading = header.querySelector('[data-slot="title-bar-leading"]')!
    expect(leading).toContainElement(picker)
    expect(within(screen.getByRole('navigation', { name: 'Navegação de caixas de correio' })).queryByRole('button', { name: /Trocar perfil/ })).not.toBeInTheDocument()
    const buttonsInLeading: HTMLElement[] = [...leading.querySelectorAll('button')]
    const pickerIndex = buttonsInLeading.indexOf(picker)
    const refreshIndex = buttonsInLeading.indexOf(within(header).getByRole('button', { name: 'Sincronizar todas as contas agora' }))
    expect(pickerIndex).toBeGreaterThan(-1)
    expect(refreshIndex).toBeGreaterThan(pickerIndex)
    fireEvent.click(picker)
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Novo perfil…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Novo perfil' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Nome' }), 'Work')
    await user.click(within(dialog).getByRole('checkbox', { name: /Company/ }))
    await user.click(within(dialog).getByRole('checkbox', { name: /Operations/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Criar' }))
    await screen.findByRole('button', { name: 'Trocar perfil, Work' })
    await waitFor(() => expect(client.listEmails).toHaveBeenLastCalledWith(expect.objectContaining({ accountIds: ['team', 'work'], folderRole: 'inbox' })))
    expect(screen.queryByText('Personal Mail')).not.toBeInTheDocument()

    await searchFor('receipt')
    await waitFor(() => expect(client.listEmails).toHaveBeenCalledWith(expect.objectContaining({ accountIds: ['team', 'work'], text: 'receipt' })))

    view.unmount()
    client.listEmails.mockClear()
    render(withTitleBar(<Workbench client={client} />))
    await screen.findByRole('button', { name: 'Trocar perfil, Work' })
    await waitFor(() => expect(client.listEmails).toHaveBeenCalled())
    expect(client.listEmails.mock.calls.every(([query]) => query.accountIds?.join(',') === 'team,work')).toBe(true)
  })

  it('returns to Manage Profiles after creating so a second profile can be added', async () => {
    const user = userEvent.setup()
    const client = fixture()
    render(withTitleBar(<Workbench client={client} />))
    const picker = await screen.findByRole('button', { name: 'Trocar perfil, Todas as contas' })
    const header = screen.getByRole('banner')
    const leading = header.querySelector('[data-slot="title-bar-leading"]')!
    expect(leading).toContainElement(picker)
    expect(within(screen.getByRole('navigation', { name: 'Navegação de caixas de correio' })).queryByRole('button', { name: /Trocar perfil/ })).not.toBeInTheDocument()
    const buttonsInLeading: HTMLElement[] = [...leading.querySelectorAll('button')]
    const pickerIndex = buttonsInLeading.indexOf(picker)
    const refreshIndex = buttonsInLeading.indexOf(within(header).getByRole('button', { name: 'Sincronizar todas as contas agora' }))
    expect(pickerIndex).toBeGreaterThan(-1)
    expect(refreshIndex).toBeGreaterThan(pickerIndex)
    fireEvent.click(picker)
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Gerenciar perfis…' }))
    for (const [name, account] of [['Work', 'Company'], ['Home', 'Personal Mail']]) {
      await user.click(await screen.findByRole('button', { name: 'Novo perfil…' }))
      const editor = await screen.findByRole('dialog', { name: 'Novo perfil' })
      await user.type(within(editor).getByRole('textbox', { name: 'Nome' }), name)
      await user.click(within(editor).getByRole('checkbox', { name: new RegExp(account) }))
      await user.click(within(editor).getByRole('button', { name: 'Criar' }))
      expect(await screen.findByRole('button', { name: 'Editar ' + name })).toHaveAccessibleDescription(expect.stringContaining(account))
    }
    expect((await client.getSettings()).settings.profiles.profiles.map(({ name }) => name)).toEqual(['Work', 'Home'])
  })

  it('keeps the active inbox and fixed slots when another profile is renamed and moved', async () => {
    const user = userEvent.setup()
    const client = fixture()
    const slots = [personalProfile.id, null, workProfile.id]
    await client.updateSettings({ profiles: { profiles: [personalProfile, workProfile], activeProfileId: personalProfile.id, shortcutSlots: slots } })
    render(withTitleBar(<Workbench client={client} />))
    fireEvent.click(await screen.findByRole('button', { name: 'Trocar perfil, Home' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Gerenciar perfis…' }))
    await user.click(await screen.findByRole('button', { name: 'Editar Work' }))
    const editor = within(await screen.findByRole('dialog', { name: 'Editar perfil' }))
    const name = editor.getByRole('textbox', { name: 'Nome' })
    await user.clear(name)
    await user.type(name, 'Office')
    await user.click(editor.getByRole('button', { name: 'Salvar' }))
    await screen.findByRole('button', { name: 'Editar Office' })
    const moveFirstUp = screen.getByRole('button', { name: 'Mover Home para cima' })
    expect(moveFirstUp).toHaveAttribute('aria-disabled', 'true')
    client.updateSettings.mockClear()
    fireEvent.click(moveFirstUp)
    expect(client.updateSettings).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Mover Office para cima' }))
    await waitFor(async () => expect((await client.getSettings()).settings.profiles).toEqual({
      profiles: [{ ...workProfile, name: 'Office' }, personalProfile], activeProfileId: personalProfile.id, shortcutSlots: slots,
    }))
  })

  it('can save edits when an untouched profile has only a removed mailbox', async () => {
    const user = userEvent.setup()
    const client = fixture()
    const stale = { ...workProfile, accountIds: ['deleted'], defaultSenderAccountId: 'deleted' }
    await client.updateSettings({ profiles: { profiles: [stale, personalProfile], activeProfileId: personalProfile.id } })
    client.updateSettings.mockClear()
    render(withTitleBar(<Workbench client={client} />))
    fireEvent.click(await screen.findByRole('button', { name: 'Trocar perfil, Home' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Gerenciar perfis…' }))

    for (const [oldName, newName] of [['Home', 'Personal'], ['Work', 'Office']]) {
      await user.click(await screen.findByRole('button', { name: 'Editar ' + oldName }))
      const editor = within(await screen.findByRole('dialog', { name: 'Editar perfil' }))
      const name = editor.getByRole('textbox', { name: 'Nome' })
      await user.clear(name)
      await user.type(name, newName)
      await user.click(editor.getByRole('button', { name: 'Salvar' }))
      await screen.findByRole('button', { name: 'Editar ' + newName })
    }

    const prunedWork = { ...stale, accountIds: [], defaultSenderAccountId: null }
    const renamedPersonal = { ...personalProfile, name: 'Personal' }
    expect(client.updateSettings).toHaveBeenNthCalledWith(1, { profiles: { profiles: [prunedWork, renamedPersonal] } })
    expect(client.updateSettings).toHaveBeenNthCalledWith(2, {
      profiles: { profiles: [{ ...prunedWork, name: 'Office' }, renamedPersonal] },
    })
    expect((await client.getSettings()).settings.profiles.activeProfileId).toBe(personalProfile.id)
  })

  it('keeps profile members safe while the account tree is still loading', async () => {
    const client = fixture()
    await client.updateSettings({ profiles: { profiles: [workProfile, personalProfile], activeProfileId: personalProfile.id } })
    client.updateSettings.mockClear()
    let resolveFolders: (folders: Folder[]) => void = () => undefined
    client.listFolders.mockReturnValueOnce(new Promise((resolve) => { resolveFolders = resolve }))
    render(withTitleBar(<Workbench client={client} />))
    fireEvent.click(await screen.findByRole('button', { name: 'Trocar perfil, Home' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Gerenciar perfis…' }))

    const edit = await screen.findByRole('button', { name: 'Editar Work' })
    expect(edit).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(edit)
    expect(screen.queryByRole('dialog', { name: 'Editar perfil' })).not.toBeInTheDocument()
    expect(client.updateSettings).not.toHaveBeenCalled()

    act(() => resolveFolders([inbox(work.id)]))
    await waitFor(() => expect(edit).toHaveAttribute('aria-disabled', 'false'))
    fireEvent.click(edit)
    const editor = within(await screen.findByRole('dialog', { name: 'Editar perfil' }))
    expect(editor.getByRole('checkbox', { name: /Company/ })).toBeChecked()
    expect(editor.getByRole('checkbox', { name: /Operations/ })).toBeChecked()
  })

  it('limits All Unread to the current profile, including an empty profile', async () => {
    const client = fixture()
    await client.updateSettings({ profiles: { profiles: [workProfile, { ...personalProfile, accountIds: [] }], activeProfileId: workProfile.id } })
    render(withTitleBar(<Workbench client={client} />))
    await screen.findByRole('button', { name: 'Trocar perfil, Work' })
    await userEvent.click(screen.getByRole('button', { name: 'Não lidas' }))
    await waitFor(() => expect(client.listEmails).toHaveBeenLastCalledWith(expect.objectContaining({ unread: true, accountIds: ['team', 'work'] })))
    fireEvent.click(screen.getByRole('button', { name: 'Trocar perfil, Work' }))
    fireEvent.click(await screen.findByRole('menuitemradio', { name: 'Home' }))
    await waitFor(() => expect(client.listEmails).toHaveBeenLastCalledWith(expect.objectContaining({ unread: true, accountIds: [] })))
  })

  it('sends the profile scope with unified mark-all and picks the profile sender', async () => {
    const user = userEvent.setup()
    const client = fixture()
    await client.updateSettings({ profiles: { profiles: [workProfile, personalProfile], activeProfileId: workProfile.id } })
    client.markScopeRead.mockResolvedValue({ changedCount: 2 })
    render(withTitleBar(<Workbench client={client} />))
    await screen.findByRole('button', { name: 'Trocar perfil, Work' })
    const nav = screen.getByRole('navigation', { name: 'Navegação de caixas de correio' })
    fireEvent.contextMenu(within(nav).getByText('Caixa de entrada'), { clientX: 20, clientY: 40 })
    await user.click(await screen.findByRole('menuitem', { name: /^Marcar todas como lidas$/ }))
    const confirm = await screen.findByRole('alertdialog')
    await user.click(within(confirm).getByRole('button', { name: /^Marcar todas como lidas$/ }))
    await waitFor(() => expect(client.markScopeRead).toHaveBeenCalledWith({ kind: 'unifiedRole', role: 'inbox' }, ['team', 'work']))

    await user.click(within(nav).getByRole('button', { name: /Escrever/ }))
    await waitFor(() => expect(client.createDraft).toHaveBeenCalledWith(expect.objectContaining({ accountId: team.id })))
  })

  it('requires a sender choice when the global default is outside the profile', async () => {
    const user = userEvent.setup()
    const client = fixture()
    const profile = { ...workProfile, defaultSenderAccountId: null }
    const { settings } = await client.getSettings()
    await client.updateSettings({
      profiles: { profiles: [profile], activeProfileId: profile.id },
      compose: { ...settings.compose, defaultAccountId: personal.id },
    })
    render(withTitleBar(<Workbench client={client} />))
    await screen.findByRole('button', { name: 'Trocar perfil, Work' })
    await user.click(screen.getByRole('button', { name: /Escrever/ }))
    const picker = await screen.findByRole('dialog', { name: /^(?:Escolher conta de envio|Escolher remetente)$/ })
    expect(client.createDraft).not.toHaveBeenCalled()
    const otherAccounts = within(picker).getByText('Outras contas').closest('details')
    expect(otherAccounts).not.toHaveAttribute('open')
    expect(otherAccounts).toHaveTextContent(personal.emailAddress)
    await user.click(within(picker).getByRole('button', { name: work.emailAddress }))
    await waitFor(() => expect(client.createDraft).toHaveBeenCalledWith(expect.objectContaining({ accountId: work.id })))
  })

  it('switches to All Accounts before opening a notification from another profile', async () => {
    const client = fixture()
    await client.updateSettings({ profiles: { profiles: [workProfile, personalProfile], activeProfileId: workProfile.id } })
    render(withTitleBar(<Workbench client={client} />))
    await screen.findByRole('button', { name: 'Trocar perfil, Work' })
    const listener = client.onNotificationOpen.mock.calls.at(-1)![0]
    act(() => listener({ accountId: personal.id, emailId: null }))
    await screen.findByRole('button', { name: 'Trocar perfil, Todas as contas' })
    await waitFor(() => expect(client.listEmails).toHaveBeenLastCalledWith(expect.objectContaining({ accountIds: null, folderId: 'inbox-personal' })))
  })

  it('keeps an empty saved profile empty', async () => {
    const client = fixture()
    const empty = { ...workProfile, accountIds: [], defaultSenderAccountId: null }
    await client.updateSettings({ profiles: { profiles: [empty], activeProfileId: empty.id } })
    render(withTitleBar(<Workbench client={client} />))
    expect(await screen.findByText('Este perfil não tem contas.')).toBeInTheDocument()
    expect(client.listEmails).toHaveBeenCalledWith(expect.objectContaining({ accountIds: [] }))
    expect(client.listEmails.mock.calls.every(([query]) => query.accountIds?.length === 0)).toBe(true)
  })

  it('alternates data-profile-swap on the sidebar mailbox list without animating initial mount', async () => {
    const client = fixture()
    await client.updateSettings({ profiles: { profiles: [workProfile, personalProfile], activeProfileId: null } })
    render(withTitleBar(<Workbench client={client} />))
    const nav = await screen.findByRole('navigation', { name: 'Navegação de caixas de correio' })
    const initialList = nav.querySelector('[data-sidebar="menu"]:has([title="work@example.com"])')
    expect(initialList).not.toBeNull()
    expect(initialList).not.toHaveAttribute('data-profile-swap')

    fireEvent.click(await screen.findByRole('button', { name: 'Trocar perfil, Todas as contas' }))
    fireEvent.click(await screen.findByRole('menuitemradio', { name: 'Work' }))
    await waitFor(() => expect(nav.querySelector('[data-profile-swap="a"]')).not.toBeNull())

    fireEvent.click(await screen.findByRole('button', { name: 'Trocar perfil, Work' }))
    fireEvent.click(await screen.findByRole('menuitemradio', { name: 'Home' }))
    await waitFor(() => expect(nav.querySelector('[data-profile-swap="b"]')).not.toBeNull())
  })
})
