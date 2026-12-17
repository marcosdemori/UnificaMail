import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import type { Account, Template, TemplatesState } from '@/generated/accounts'
import { SettingsDialog } from './settings-dialog'

const weekly: Template = {
  id: '11111111-1111-4111-8111-111111111111', name: 'Relatório semanal', subject: 'Progresso da semana', bodyHtml: '<p>Concluído esta semana:</p>', bodyText: 'Concluído esta semana:',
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

  it('lists templates with their defaults and sets one per kind', async () => {
    const { client, dialog } = renderCompose({ templates: [weekly], defaults: [{ kind: 'new', templateId: weekly.id }], accountDefaults: [] })
    const row = (await within(dialog).findByText('Relatório semanal')).closest('li') as HTMLElement
    expect(row).toHaveTextContent('Padrão para Novo e-mail')
    expect(row).toHaveTextContent('Assunto: Progresso da semana · Concluído esta semana:')
    await userEvent.click(within(row).getByRole('button', { name: /^(?:Definir como padrão|Tornar padrão)$/ }))
    await userEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Responder e responder a todos' }))
    await waitFor(() => expect(client.setDefaultTemplate).toHaveBeenCalledWith({ kind: 'reply', templateId: weekly.id }))
    await waitFor(() => expect(row).toHaveTextContent('Padrão para Novo e-mail, Responder'))
    // One mailbox: the defaults above say everything.
    expect(within(dialog).queryByText('Modelos por caixa de correio')).not.toBeInTheDocument()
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
