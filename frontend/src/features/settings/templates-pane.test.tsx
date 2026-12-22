import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import type { Account, Template, TemplatesState } from '@/generated/accounts'
import { SettingsDialog } from './settings-dialog'

const weekly: Template = {
  id: '11111111-1111-4111-8111-111111111111', name: 'Relatório semanal', subject: 'Progresso da semana', to: [], cc: [], bcc: [], bodyHtml: '<p>Concluído esta semana:</p>', bodyText: 'Concluído esta semana:',
  images: [], attachments: [], variables: [], createdAt: 't', updatedAt: 't',
}

function renderCompose(state: TemplatesState, accounts: Account[] = [exampleAccount()]) {
  const client = testClient(accounts)
  let current = state
  client.listTemplates.mockImplementation(async () => current)
  client.setDefaultTemplate.mockImplementation(async ({ kind, templateId }) => {
    current = { ...current, defaults: [...current.defaults.filter((item) => item.kind !== kind), ...(templateId ? [{ kind, templateId }] : [])] }
    return current
  })
  client.setAccountDefaultTemplate.mockImplementation(async (request) => {
    current = { ...current, accountDefaults: [...current.accountDefaults, request] }
    return current
  })
  render(<SettingsDialog client={client} target={{ section: 'compose' }} onClose={vi.fn()} />)
  return { client, dialog: screen.getByRole('dialog', { name: /^(?:Configurações|Configurar)$/ }) }
}

describe('templates settings', () => {
  it('invites creating the first template', async () => {
    const { client, dialog } = renderCompose({ templates: [], defaults: [], accountDefaults: [] })
    expect(await within(dialog).findByText(/Nenhum modelo ainda/)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Novo modelo' }))
    const editor = await screen.findByRole('dialog', { name: 'Novo modelo' })
    expect(within(editor).getByText('Usado apenas para novos e-mails. Respostas e encaminhamentos mantêm o assunto original.')).toBeInTheDocument()
    await userEvent.click(within(editor).getByRole('button', { name: 'Salvar' }))
    expect(within(editor).getByText('Digite um nome para o modelo.')).toBeInTheDocument()
    await userEvent.type(within(editor).getByRole('textbox', { name: 'Nome' }), 'Relatório semanal')
    await userEvent.type(within(editor).getByRole('textbox', { name: /^(?:Assunto|assunto)$/ }), ' Progresso da semana ')
    await userEvent.click(within(editor).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.saveTemplate).toHaveBeenCalledWith(expect.objectContaining({ id: null, name: 'Relatório semanal', subject: 'Progresso da semana' })))
  })

  it('lists templates with their defaults and sets one per kind via list action or direct dropdowns', async () => {
    const { client, dialog } = renderCompose({ templates: [weekly], defaults: [{ kind: 'new', templateId: weekly.id }], accountDefaults: [] })
    const list = await within(dialog).findByRole('list', { name: 'Modelos' })
    const row = (await within(list).findByText('Relatório semanal')).closest('li') as HTMLElement
    expect(row).toHaveTextContent('Padrão para Novo e-mail')
    expect(row).toHaveTextContent('Assunto: Progresso da semana · Concluído esta semana:')
    // Always-visible global default template dropdowns reflect and update defaults.
    expect(within(dialog).getByRole('combobox', { name: 'Novo e-mail' })).toHaveTextContent('Relatório semanal')
    expect(within(dialog).getByRole('combobox', { name: 'Encaminhar' })).toHaveTextContent('Sem modelo')
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Encaminhar' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Relatório semanal' }))
    await waitFor(() => expect(client.setDefaultTemplate).toHaveBeenCalledWith({ kind: 'forward', templateId: weekly.id }))

    await userEvent.click(within(row).getByRole('button', { name: /^(?:Definir como padrão|Tornar padrão)$/ }))
    await userEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Responder e responder a todos' }))
    await waitFor(() => expect(client.setDefaultTemplate).toHaveBeenCalledWith({ kind: 'reply', templateId: weekly.id }))
    await waitFor(() => expect(row).toHaveTextContent('Padrão para Novo e-mail, Responder, Encaminhar'))
    // One mailbox: the defaults above say everything.
    expect(within(dialog).queryByText('Modelos por caixa de correio')).not.toBeInTheDocument()
  })

  it('edits and previews preset To, Cc, and Bcc recipients on a template with contact suggestions', async () => {
    const autoCc: Template = {
      ...weekly,
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Cc automático Sr. Silva',
      cc: [{ name: 'Sr. Silva', address: 'xie@corp.test' }],
      bcc: [{ name: null, address: 'audit@corp.test' }],
    }
    const { client, dialog } = renderCompose({ templates: [autoCc], defaults: [], accountDefaults: [] })
    client.suggestContacts.mockResolvedValue([{ name: 'Sra. Souza', address: 'wang@corp.test', isSaved: true }])
    const list = await within(dialog).findByRole('list', { name: 'Modelos' })
    const row = (await within(list).findByText('Cc automático Sr. Silva')).closest('li') as HTMLElement
    expect(row).toHaveTextContent('Cc: Sr. Silva · Cco: audit@corp.test')

    await userEvent.click(within(dialog).getByRole('button', { name: 'Novo modelo' }))
    const editor = await screen.findByRole('dialog', { name: 'Novo modelo' })
    await userEvent.type(within(editor).getByRole('textbox', { name: 'Nome' }), 'Cc automático')
    await userEvent.click(within(editor).getByRole('button', { name: 'Destinatários predefinidos (Para / Cc / Cco)' }))
    const ccInput = within(editor).getByRole('combobox', { name: 'Cc' })
    await userEvent.type(ccInput, 'wang')
    expect(await within(editor).findByRole('option')).toBeInTheDocument()
    // Pressing Escape dismisses only the suggestion listbox, keeping the modal TemplateDialog open.
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(within(editor).queryByRole('option')).not.toBeInTheDocument())
    expect(screen.getByRole('dialog', { name: 'Novo modelo' })).toBeInTheDocument()
    await userEvent.clear(ccInput)
    await userEvent.type(ccInput, 'wang')
    const option = await within(editor).findByRole('option')
    await userEvent.click(option)
    const bccInput = within(editor).getByRole('combobox', { name: 'Cco' })
    await userEvent.type(bccInput, 'audit@corp.test')
    await userEvent.click(within(editor).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.saveTemplate).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Cc automático',
      to: [],
      cc: [{ name: 'Sra. Souza', address: 'wang@corp.test' }],
      bcc: [{ name: null, address: 'audit@corp.test' }],
    })))
  })

  it('lets each mailbox choose its own template per kind', async () => {
    const work = exampleAccount()
    const home = exampleAccount({ id: '33333333-3333-4333-8333-333333333333', displayName: 'Pessoal', emailAddress: 'me@example.org' })
    const { client, dialog } = renderCompose({ templates: [weekly], defaults: [{ kind: 'reply', templateId: weekly.id }], accountDefaults: [] }, [work, home])
    expect(await within(dialog).findByText('Modelos por caixa de correio')).toBeInTheDocument()
    await userEvent.click(within(dialog).getAllByRole('button', { name: /^(?:Configurações|Configurar)$/ })[0])
    const editor = await screen.findByRole('dialog', { name: /^Modelos para / })
    expect(within(editor).getByRole('combobox', { name: 'Responder' })).toHaveTextContent('Usar padrão (Relatório semanal)')
    expect(within(editor).getByRole('combobox', { name: 'Responder a todos' })).toHaveTextContent('Igual a responder (Relatório semanal)')
    await userEvent.click(within(editor).getByRole('combobox', { name: 'Encaminhar' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Relatório semanal' }))
    await waitFor(() => expect(client.setAccountDefaultTemplate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'forward', selection: { mode: 'specific', templateId: weekly.id } })))
  })
})
