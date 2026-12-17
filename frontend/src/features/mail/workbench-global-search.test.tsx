import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createMockClient } from '@/lib/mock-client'
import { withTitleBar } from '@/test/title-bar'
import { emailQuery } from './format'
import { loadMailTree } from './mail-tree'
import { Workbench } from './workbench'

async function renderWorkbench(client = createMockClient()) {
  render(withTitleBar(<Workbench client={client} />))
  await screen.findByRole('list', { name: 'Lista de mensagens' })
  return client
}

async function openPalette() {
  await userEvent.click(screen.getByRole('button', { name: 'Buscar mensagens' }))
  const input = await screen.findByRole('combobox')
  return { input, palette: screen.getByRole('dialog') }
}

describe('global cross-folder mail search', () => {
  it('finds messages in custom folders, sent, server archive and local folders from Inbox while excluding Junk and Trash', async () => {
    const client = createMockClient()
    const localFolder = await client.createLocalFolder('Material offline')
    const inboxPage = await client.listEmails(emailQuery({
      folderRole: 'inbox', text: 'interrupção', limit: 10, archive: 'include', snooze: 'include',
    }))
    const localSavedTarget = inboxPage.items[0]!
    await client.saveEmailsToLocal([localSavedTarget.id], localFolder.id, false)

    // Move an inbox message to Trash so Trash exclusion is exercised too.
    const bookClubPage = await client.listEmails(emailQuery({
      folderRole: 'inbox', text: 'Votação', limit: 10, archive: 'include', snooze: 'include',
    }))
    const trashTarget = bookClubPage.items[0]!
    const trashFolder = (await client.listFolders(trashTarget.accountId)).find((f) => f.role === 'trash')!
    await client.moveEmails([trashTarget.id], trashFolder.id)

    await renderWorkbench(client)

    // Searching in Inbox does not find a message filed in a custom folder ("clients/east").
    const { input, palette } = await openPalette()
    await userEvent.type(input, 'renovação')
    expect(within(palette).getByRole('option', { name: 'Buscar em Caixa de entrada por “renovação”' })).toBeInTheDocument()
    const allOption = within(palette).getByRole('option', { name: 'Buscar em Todos os e-mails por “renovação”' })
    expect(allOption).toBeInTheDocument()
    await userEvent.click(allOption)

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByRole('heading', { level: 1, name: /^Todos os e-mails$/ })).toBeInTheDocument()
    const list = await screen.findByRole('list', { name: 'Lista de mensagens' })
    expect(list).toHaveTextContent('Observações sobre a renovação do contrato')
    const trigger = screen.getByRole('button', { name: 'Buscar mensagens' })
    expect(trigger).toHaveTextContent(/Todos os e-mails/)
    expect(trigger).toHaveTextContent('renovação')

    // Clearing search returns smoothly to the underlying Inbox heading.
    await userEvent.click(screen.getByRole('button', { name: 'Limpar busca' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Caixa de entrada' })).toBeInTheDocument()

    // Toggle the scope pill to Todos os e-mails to verify Sent, Server Archive, Local Folders, and Junk/Trash exclusion.
    const second = await openPalette()
    const scopeGroup = within(second.palette).getByRole('group', { name: 'Escopo da busca' })
    await userEvent.click(within(scopeGroup).getByRole('button', { name: /^Todos os e-mails$/ }))
    expect(within(scopeGroup).getByRole('button', { name: /^Todos os e-mails$/ })).toHaveAttribute('aria-pressed', 'true')

    // Server archive message.
    await userEvent.type(second.input, 'exame')
    expect(await within(second.palette).findByRole('option', { name: /Aviso de agendamento do\s*exame\s*médico anual.*Notificações/ })).toBeInTheDocument()

    // Sent message (including local-only sent copy).
    await userEvent.clear(second.input)
    await userEvent.type(second.input, 'sexta')
    const sentPreview = await within(second.palette).findByRole('option', { name: /Agenda da revisão de\s*sexta\s*-feira/ })
    expect(sentPreview).toHaveTextContent(/Enviados/)

    // Local folder copy shows the local folder badge alongside the inbox copy.
    await userEvent.clear(second.input)
    await userEvent.type(second.input, 'interrupção')
    await waitFor(() => {
      const options = within(second.palette).getAllByRole('option', { name: /interrupção.*Notificações/ })
      expect(options.some((node) => node.textContent?.includes('Material offline'))).toBe(true)
    })

    // Junk message is excluded from All mail.
    await userEvent.clear(second.input)
    await userEvent.type(second.input, 'iPhone')
    expect(await within(second.palette).findByText('Nenhuma mensagem, caixa de correio ou comando encontrado')).toBeInTheDocument()

    // Trash message is excluded from All mail.
    await userEvent.clear(second.input)
    await userEvent.type(second.input, 'Votação')
    expect(await within(second.palette).findByText('Nenhuma mensagem, caixa de correio ou comando encontrado')).toBeInTheDocument()
  })

  it('switches live preview when arrowing onto the alternate scope option and keeps preview items stable on further ArrowDown', async () => {
    await renderWorkbench()
    const { input, palette } = await openPalette()

    // "renovação do contrato" only exists in a custom folder, not in Inbox.
    await userEvent.type(input, 'renovação')
    expect(await within(palette).findByText('Nenhuma mensagem, caixa de correio ou comando encontrado')).toBeInTheDocument()

    // ArrowDown highlights "Buscar em Todos os e-mails por “renovação”" and switches live preview to All mail.
    await userEvent.keyboard('{ArrowDown}')
    expect(within(palette).getByRole('option', { selected: true })).toHaveAccessibleName('Buscar em Todos os e-mails por “renovação”')
    const previewRow = await within(palette).findByRole('option', { name: /Observações sobre a\s*renovação\s*do contrato/ })
    expect(previewRow).toBeInTheDocument()
    expect(previewRow).toHaveTextContent('Leste')

    // Pressing ArrowDown once more moves onto the previewed email without snapping back to Inbox.
    await userEvent.keyboard('{ArrowDown}')
    expect(within(palette).getByRole('option', { selected: true })).toHaveAccessibleName(/Observações sobre a\s*renovação\s*do contrato/)
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByRole('heading', { level: 2, name: 'Observações sobre a renovação do contrato' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: /^Todos os e-mails$/ })).toBeInTheDocument()
  })

  it('remembers preferred scope across palette reopens while keeping Junk/Trash defaulted to current folder and hiding Empty Trash in global search', async () => {
    const client = createMockClient()
    const { accounts, folders } = await loadMailTree(client)
    const personal = accounts.find((account) => account.displayName === 'Pessoal')!
    const personalTrash = folders.find((f) => f.accountId === personal.id && f.role === 'trash')!
    const trashEmail = (await client.listEmails(emailQuery({
      accountIds: [personalTrash.accountId], folderRole: 'inbox', text: 'Votação', limit: 10, archive: 'include', snooze: 'include',
    }))).items[0]!
    await client.moveEmails([trashEmail.id], personalTrash.id)

    await renderWorkbench(client)

    // Save "Todos os e-mails" as preferred scope via the scope toggle pill.
    const first = await openPalette()
    const group = within(first.palette).getByRole('group', { name: 'Escopo da busca' })
    await userEvent.click(within(group).getByRole('button', { name: /^Todos os e-mails$/ }))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    // Title-bar inactive placeholder reflects the remembered scope in Inbox.
    expect(screen.getByRole('button', { name: 'Buscar mensagens' })).toHaveTextContent('Buscar em Todos os e-mails')

    // Reopening the palette in Inbox defaults to All mail.
    const reopened = await openPalette()
    const reopenedGroup = within(reopened.palette).getByRole('group', { name: 'Escopo da busca' })
    expect(within(reopenedGroup).getByRole('button', { name: /^Todos os e-mails$/ })).toHaveAttribute('aria-pressed', 'true')

    // Jump to the account's Trash folder.
    await userEvent.type(reopened.input, 'Pessoal Lixeira')
    await userEvent.click(await within(reopened.palette).findByRole('option', { name: 'Pessoal · Lixeira' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByRole('heading', { level: 1, name: 'Lixeira' })).toBeInTheDocument()

    // Inside Trash, Empty Trash is shown, and search defaults to Trash even though All mail is saved as preference.
    expect(screen.getByRole('button', { name: 'Esvaziar Lixeira' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Buscar mensagens' })).toHaveTextContent('Buscar em Pessoal · Lixeira')
    const inTrash = await openPalette()
    const trashGroup = within(inTrash.palette).getByRole('group', { name: 'Escopo da busca' })
    expect(within(trashGroup).getByRole('button', { name: 'Pessoal · Lixeira' })).toHaveAttribute('aria-pressed', 'true')

    // Applying a search in All mail while standing on Trash hides the Empty Trash button.
    await userEvent.type(inTrash.input, 'renovação')
    await userEvent.click(within(inTrash.palette).getByRole('option', { name: 'Buscar em Todos os e-mails por “renovação”' }))
    expect(await screen.findByRole('heading', { level: 1, name: /^Todos os e-mails$/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Esvaziar Lixeira' })).not.toBeInTheDocument()
  })

  it('supports keyboard Enter on the scope toggle pill without submitting the active command item', async () => {
    await renderWorkbench()
    const { palette } = await openPalette()
    const scopeGroup = within(palette).getByRole('group', { name: 'Escopo da busca' })
    const allButton = within(scopeGroup).getByRole('button', { name: /^Todos os e-mails$/ })
    allButton.focus()
    await userEvent.keyboard('{Enter}')
    // Dialog remains open and scope switches to All mail.
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(allButton).toHaveAttribute('aria-pressed', 'true')
  })

  it('allows opening a sender contact view from a Global Search result and shows scope switch for date-only searches', async () => {
    await renderWorkbench()
    const { palette } = await openPalette()

    // Apply a date-only search ("Últimos 7 dias") in Inbox: non-empty list still offers one-click expansion to All mail.
    await userEvent.click(within(palette).getByRole('option', { name: 'Últimos 7 dias' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await userEvent.click(await screen.findByRole('button', { name: 'Buscar em Todos os e-mails' }))
    expect(await screen.findByRole('heading', { level: 1, name: /^Todos os e-mails$/ })).toBeInTheDocument()

    // Right-click a custom-folder result ("Viagens", hoursAgo: 2) in All mail and open its sender's contact view.
    const list = await screen.findByRole('list', { name: 'Lista de mensagens' })
    const row = within(list).getByRole('button', { name: /Air China/ })
    await userEvent.pointer({ keys: '[MouseRight]', target: row })
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Mostrar e-mails deste contato' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Air China' })).toBeInTheDocument()
  })

  it('offers one-click scope expansion from empty results and scope narrowing from the search hint bar', async () => {
    await renderWorkbench()
    const { input } = await openPalette()
    await userEvent.type(input, 'renovação do contrato{Enter}')

    // Inbox has no matches; the empty state offers one-click expansion to All mail.
    expect(await screen.findByText('Nenhuma mensagem correspondente')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Buscar em Todos os e-mails' }))

    expect(await screen.findByRole('heading', { level: 1, name: /^Todos os e-mails$/ })).toBeInTheDocument()
    const list = await screen.findByRole('list', { name: 'Lista de mensagens' })
    expect(list).toHaveTextContent('Observações sobre a renovação do contrato')

    // The search hint bar offers narrowing back to Inbox.
    await userEvent.click(screen.getByRole('button', { name: 'Buscar apenas em Caixa de entrada' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Caixa de entrada' })).toBeInTheDocument()
    expect(await screen.findByText('Nenhuma mensagem correspondente')).toBeInTheDocument()

    // Switching to another sidebar view while an All mail search is active narrows to that view while preserving the query.
    await userEvent.click(screen.getByRole('button', { name: 'Buscar em Todos os e-mails' }))
    expect(await screen.findByRole('heading', { level: 1, name: /^Todos os e-mails$/ })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Navegação de caixas de correio' })
    await userEvent.click(within(nav).getByRole('button', { name: /^Enviados$/ }))
    expect(await screen.findByRole('heading', { level: 1, name: /^Enviados$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Buscar mensagens' })).toHaveTextContent('renovação')
    expect(screen.getByRole('button', { name: 'Buscar mensagens' })).not.toHaveTextContent(/Todos os e-mails/)
  })
})
