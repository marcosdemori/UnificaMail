import { act, fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createMockClient } from '@/lib/mock-client'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import { expandAccount } from '@/test/sidebar'
import { searchFor } from '@/test/search'
import { withTitleBar } from '@/test/title-bar'
import { LifecycleProvider } from '@/features/lifecycle/lifecycle-provider'
import { createPreviewLifecycleClient } from '@/features/lifecycle/lifecycle-client'
import { emailQuery } from './format'
import { Workbench } from './workbench'
import { invokeAppMenuCommand } from '@/features/app-menu/commands'

async function renderWorkbench() {
  render(withTitleBar(<Workbench client={createMockClient()} />))
  const list = await screen.findByRole('list', { name: 'Lista de mensagens' })
  return { list }
}

describe('workbench', () => {
  it('handles desktop menu forwarding after readiness and blocks it while a modal is open', async () => {
    const client = createMockClient()
    const lifecycle = createPreviewLifecycleClient('macos', client)
    const subscribe = vi.spyOn(lifecycle, 'onDesktopAction')
    const setReady = vi.spyOn(lifecycle, 'setDesktopReady')
    render(<LifecycleProvider client={lifecycle}>{withTitleBar(<Workbench client={client} />)}</LifecycleProvider>)
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    await waitFor(() => expect(setReady).toHaveBeenCalledWith(true))
    const dispatch = subscribe.mock.calls[0][0]

    act(() => dispatch('settings'))
    const settings = await screen.findByRole('dialog', { name: /^Configurações$/ })
    act(() => dispatch({ menuCommand: 'accounts' }))
    expect(settings).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Contas de e-mail', hidden: true })).not.toBeInTheDocument()

    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(settings).not.toBeInTheDocument())
    act(() => dispatch({ menuCommand: 'accounts' }))
    expect(await screen.findByRole('dialog', { name: 'Contas de e-mail' })).toBeInTheDocument()
  })

  it('dispatches message commands to picked mail and disables commands with no target', async () => {
    const client = createMockClient()
    const setFlags = vi.spyOn(client, 'setFlags')
    render(withTitleBar(<Workbench client={client} />))
    const list = await screen.findByRole('list', { name: 'Lista de mensagens' })
    expect(invokeAppMenuCommand('reply')).toBe(false)
    expect(invokeAppMenuCommand('delete')).toBe(false)

    await userEvent.click(screen.getByRole('button', { name: 'Selecionar' }))
    expect(invokeAppMenuCommand('toggleStar')).toBe(false)
    const row = within(list).getAllByRole('listitem')[0]
    await userEvent.click(row)
    expect(invokeAppMenuCommand('reply')).toBe(false)
    await act(async () => { expect(invokeAppMenuCommand('toggleStar')).toBe(true) })
    expect(setFlags).toHaveBeenCalledWith([expect.any(String)], 'starred', expect.any(Boolean))
  })

  it('refreshes every account from beside the sidebar toggle, including with the sidebar folded', async () => {
    const accounts = [exampleAccount(), exampleAccount({ id: 'account-b', mailboxSourceId: 'source-b' })]
    const client = testClient(accounts)
    render(withTitleBar(<Workbench client={client} />))
    await screen.findByRole('navigation', { name: 'Navegação de caixas de correio' })
    const toggle = screen.getByRole('button', { name: 'Recolher barra lateral' })
    const picker = await screen.findByRole('button', { name: 'Trocar perfil, Todas as contas' })
    const refresh = screen.getByRole('button', { name: 'Sincronizar todas as contas agora' })
    expect(within(toggle.parentElement!).getAllByRole('button')).toEqual([toggle, picker, refresh])

    await userEvent.click(toggle)
    expect(screen.getByRole('button', { name: 'Expandir barra lateral' })).toBeInTheDocument()
    await userEvent.click(refresh)
    await userEvent.click(refresh)
    await waitFor(() => expect(client.refreshSync.mock.calls).toEqual(accounts.map((account) => [account.id])))
    expect(refresh).toHaveAccessibleName('Sincronizando todas as contas')
    expect(refresh).toHaveAttribute('aria-disabled', 'true')
  })

  it('uses the saved sidebar order while a new draft still resolves its original default account', async () => {
    const opened: string[] = []
    const client = createMockClient({ onOpenComposer: (draft) => { opened.push(draft.accountId) } })
    const accounts = await client.listAccounts()
    const reverse = [...accounts].reverse()
    await client.updateSettings({ layout: { accountOrder: reverse.map((account) => account.id) } })
    render(withTitleBar(<Workbench client={client} />))
    const sidebar = within(await screen.findByRole('navigation', { name: 'Navegação de caixas de correio' }))
    await sidebar.findByRole('button', { name: accounts[0].displayName })
    const accountButtons = sidebar.getAllByRole('button').filter((button) => accounts.some((account) => button.title === account.emailAddress))
    expect(accountButtons.map((button) => button.title)).toEqual(reverse.map((account) => account.emailAddress))
    await userEvent.click(sidebar.getByRole('button', { name: /^Escrever$/ }))
    await waitFor(() => expect(opened).toEqual([accounts[0].id]))
  })

  it('opens on the unified inbox across accounts and shows the selected message', async () => {
    const { list } = await renderWorkbench()
    expect(screen.getByRole('heading', { name: 'Caixa de entrada' })).toBeInTheDocument()
    const header = screen.getByRole('heading', { name: 'Caixa de entrada' }).parentElement!
    expect(within(header).getByText('Todas as contas')).toBeInTheDocument()
    const rows = within(list).getAllByRole('listitem')
    // A view that spans accounts names each message's mailbox, after the sender.
    expect(within(list).getAllByText('Trabalho').length).toBeGreaterThan(0)
    expect(within(list).getAllByText('Pessoal').length).toBeGreaterThan(0)
    expect(within(list).queryByText('lin.wei@example.com')).not.toBeInTheDocument()

    const roadmap = rows.find((row) => within(row).queryByText('Revisão do roteiro de produto do 3º trimestre'))!
    await userEvent.click(roadmap)
    expect(roadmap).toHaveAttribute('aria-current', 'true')
    expect(await screen.findByRole('heading', { level: 2, name: 'Revisão do roteiro de produto do 3º trimestre' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: /^Anexos$/ })).toHaveTextContent('rascunho-roteiro-3t.pdf')
  })

  it('uses the saved swipe actions in an account folder and the Starred list', async () => {
    const client = createMockClient()
    const { settings } = await client.getSettings()
    await client.updateSettings({ mail: { ...settings.mail, swipeLeft: 'star', swipeRight: 'none' } })
    const setFlag = vi.spyOn(client, 'setFlag')
    render(withTitleBar(<Workbench client={client} />))
    await expandAccount('Pessoal')
    await userEvent.click(screen.getByRole('button', { name: 'Viagens' }))
    const subject = 'Seu itinerário: Pequim — Xangai, 2 de novembro'
    const row = (await screen.findByText(subject)).closest<HTMLElement>('[role="listitem"]')!
    expect(row).not.toHaveAttribute('data-swipe-right')
    fireEvent(window, new CustomEvent('unificamail:trackpad-phase', { detail: { phase: 'begin' } }))
    fireEvent.wheel(row, { deltaX: 160, cancelable: true })
    expect(row).toHaveAttribute('data-swipe-armed')
    expect(setFlag).not.toHaveBeenCalled()
    fireEvent(window, new CustomEvent('unificamail:trackpad-phase', { detail: { phase: 'end' } }))
    const id = row.getAttribute('data-swipe-id')
    await waitFor(() => expect(setFlag).toHaveBeenCalledWith(id, 'starred', true))

    await userEvent.click(screen.getByRole('button', { name: 'Com estrela' }))
    await screen.findByRole('heading', { name: 'Com estrela' })
    const starred = (await screen.findByText(subject)).closest<HTMLElement>('[role="listitem"]')!
    await waitFor(() => expect(starred).toHaveAttribute('data-swipe-left', 'mail:unstar'))
    fireEvent.wheel(starred, { deltaX: 160, cancelable: true })
    const unstar = await within(starred).findByRole('button', { name: 'Remover estrela' })
    await waitFor(() => expect(unstar).not.toHaveAttribute('inert'))
    expect(setFlag).toHaveBeenCalledTimes(1)
    await userEvent.click(unstar)
    await waitFor(() => expect(setFlag).toHaveBeenCalledWith(id, 'starred', false))
  })

  it('keeps permanent deletion behind the Trash confirmation when swiping', async () => {
    const client = createMockClient()
    const { settings } = await client.getSettings()
    await client.updateSettings({ mail: { ...settings.mail, swipeRight: 'delete' } })
    const [message] = (await client.listEmails(emailQuery({ folderRole: 'inbox', limit: 1 }))).items
    const trash = (await client.listFolders(message.accountId)).find((folder) => folder.role === 'trash')!
    await client.moveEmails([message.id], trash.id)
    const remove = vi.spyOn(client, 'deleteEmails')
    render(withTitleBar(<Workbench client={client} />))
    await userEvent.click(await screen.findByRole('button', { name: 'Mais' }))
    await userEvent.click(screen.getByRole('button', { name: 'Lixeira' }))
    await screen.findByRole('heading', { name: 'Lixeira' })
    const row = (await screen.findByText(message.subject)).closest<HTMLElement>('[role="listitem"]')!
    expect(row).not.toHaveAttribute('data-swipe-left') // local archive is inbox-only
    fireEvent(window, new CustomEvent('unificamail:trackpad-phase', { detail: { phase: 'begin' } }))
    fireEvent.wheel(row, { deltaX: -160, cancelable: true })
    fireEvent(window, new CustomEvent('unificamail:trackpad-phase', { detail: { phase: 'end' } }))
    const confirmation = await screen.findByRole('alertdialog')
    expect(remove).not.toHaveBeenCalled()
    await userEvent.click(within(confirmation).getByRole('button', { name: 'Cancelar' }))
    expect(remove).not.toHaveBeenCalled()
  })

  it('narrows to one folder, filters unread and searches', async () => {
    await renderWorkbench()
    const rows = () => within(screen.getByRole('list', { name: 'Lista de mensagens' })).getAllByRole('listitem')
    const sentRow = screen.getByRole('button', { name: /^Enviados$/ }).closest('li')!
    await userEvent.click(within(sentRow).getByRole('button', { name: 'Expandir Enviados por conta' }))
    await userEvent.click(within(sentRow).getByRole('button', { name: 'Trabalho' }))
    expect(screen.getByRole('heading', { name: /^Enviados$/ })).toBeInTheDocument()
    await waitFor(() => expect(rows()).toHaveLength(8)) // three server copies (two replies in the mock thread), four older replies for the Now page chart, plus the mock's local-only copy

    await userEvent.click(screen.getByRole('button', { name: 'Caixa de entrada' }))
    await userEvent.click(screen.getByRole('tab', { name: 'Não lidas' }))
    await waitFor(() => {
      for (const row of rows()) expect(within(row).getByLabelText('Não lidas')).toBeInTheDocument()
    })

    await searchFor('palavra-chave inexistente')
    expect(await screen.findByText('Nenhuma mensagem correspondente')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Lista de mensagens' })).not.toBeInTheDocument()
  })

  it('collects unread mail from both accounts, including rule folders and server archives', async () => {
    const client = createMockClient()
    const [archive] = (await client.listEmails(emailQuery({ folderRole: 'archive' }))).items
    await client.setFlag(archive.id, 'read', false)
    const [local, snoozed] = (await client.listEmails(emailQuery({ folderRole: 'inbox', unread: true }))).items
    await client.archiveEmails([local.id])
    await client.snoozeEmails([snoozed.id], new Date(Date.now() + 3600_000).toISOString())
    render(withTitleBar(<Workbench client={client} />))
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    await userEvent.click(screen.getByRole('button', { name: 'Não lidas' }))
    const list = within(screen.getByRole('list', { name: 'Lista de mensagens' }))
    expect(await list.findByText('Observações sobre a renovação do contrato')).toBeInTheDocument()
    expect(list.getByText(/Seu itinerário/)).toBeInTheDocument()
    expect(list.getByText(archive.subject)).toBeInTheDocument()
    expect(list.queryByText(/Parabéns! Você ganhou/)).not.toBeInTheDocument()
    expect(list.queryByText(local.subject)).not.toBeInTheDocument()
    expect(list.queryByText(snoozed.subject)).not.toBeInTheDocument()
  })

  it.each([
    ['inbox unread tab', 'tab'],
    ['sidebar unread view', 'button'],
  ] as const)('keeps mail opened from %s listed once read, until the view changes', async (_label, role) => {
    const enter = () => userEvent.click(screen.getByRole(role, { name: 'Não lidas' }))
    const client = createMockClient()
    let writtenBack: Parameters<typeof client.onFlagWriteBack>[0] | undefined
    client.onFlagWriteBack = (listener) => { writtenBack = listener; return () => undefined }
    const listEmails = vi.spyOn(client, 'listEmails')
    render(withTitleBar(<Workbench client={client} />))
    const rows = () => within(screen.getByRole('list', { name: 'Lista de mensagens' })).getAllByRole('listitem')
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    await enter()
    await waitFor(() => {
      for (const row of rows()) expect(within(row).getByLabelText('Não lidas')).toBeInTheDocument()
    })
    const unreadCount = rows().length
    const first = rows()[0]
    const messageButton = first.querySelector('[data-email-id]')!
    const messageId = messageButton.getAttribute('data-email-id')!
    await userEvent.click(first)
    await waitFor(() => expect(within(rows()[0]).queryByLabelText('Não lidas')).not.toBeInTheDocument())

    // The write-back refetches the list; the opened message stays, now read.
    act(() => writtenBack?.({ localOnlyStars: 0 } as Parameters<NonNullable<typeof writtenBack>>[0]))
    await waitFor(() => expect(listEmails).toHaveBeenLastCalledWith(expect.objectContaining({ unread: true, keepIds: expect.any(Array) })))
    expect(rows()).toHaveLength(unreadCount)
    expect(rows()[0].querySelector('[data-email-id]')).toHaveAttribute('data-email-id', messageId)
    expect(rows()[0]).toHaveAttribute('aria-current', 'true')

    // Leaving the view lets it go.
    await userEvent.click(role === 'tab' ? screen.getByRole('tab', { name: 'Todas' }) : within(screen.getByRole('navigation', { name: 'Navegação de caixas de correio' })).getAllByRole('button', { name: 'Caixa de entrada' })[0])
    await enter()
    await waitFor(() => expect(rows()).toHaveLength(unreadCount - 1))
  })

  it('opens general settings from the sidebar', async () => {
    await renderWorkbench()
    await userEvent.click(screen.getByRole('button', { name: /^Configurações$/ }))
    expect(await screen.findByRole('dialog', { name: /^Configurações$/ })).toBeInTheDocument()
    expect(await screen.findByRole('combobox', { name: 'Idioma' })).toBeInTheDocument()
  })

  it('opens the account manager from the sidebar and lists accounts beside the form', async () => {
    await renderWorkbench()
    await userEvent.click(screen.getByRole('button', { name: 'Contas' }))
    const dialog = await screen.findByRole('dialog', { name: 'Contas de e-mail' })
    expect(await within(dialog).findByLabelText('Nome da conta')).toBeInTheDocument()
    expect(within(dialog).getAllByRole('button', { name: 'Adicionar conta' }).length).toBeGreaterThan(0)
  })

  it('opens the embedded add-account flow on the method step when there are no accounts', async () => {
    render(withTitleBar(<Workbench client={testClient()} />))
    await userEvent.click(await screen.findByRole('button', { name: 'Começar' }))
    expect(screen.queryByLabelText('Endereço de e-mail')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: /IMAP\/SMTP/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))
    expect(screen.getByLabelText('Endereço de e-mail')).toHaveValue('')
  })

  it('lets users change a remembered close choice before adding an account', async () => {
    const client = testClient()
    const current = await client.getSettings()
    await client.updateSettings({ general: { ...current.settings.general, closeBehavior: 'background' } })
    const lifecycle = createPreviewLifecycleClient('macos', client)
    render(<LifecycleProvider client={lifecycle}>{withTitleBar(<Workbench client={client} />)}</LifecycleProvider>)

    await screen.findByRole('button', { name: 'Começar' })
    await userEvent.click(screen.getByRole('button', { name: /^Configurações$/ }))
    const dialog = await screen.findByRole('dialog', { name: /^Configurações$/ })
    const select = await within(dialog).findByRole('combobox', { name: 'Ao fechar a janela principal' })
    expect(select).toHaveTextContent('Fechar janela e manter em execução')
    expect(within(dialog).getByRole('switch', { name: 'Mostrar o UnificaMail na barra de menus' })).toBeChecked()
    await userEvent.click(select)
    await userEvent.click(await screen.findByRole('option', { name: 'Perguntar sempre' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({ general: { ...current.settings.general, closeBehavior: 'ask' } }))
  })
})
