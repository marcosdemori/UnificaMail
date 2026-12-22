import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Folder, IdentitySuggestion, SenderIdentity } from '@/generated/accounts'
import { UnificaMailClientError } from '@/lib/unificamail-client'
import { exampleAccount, testClient } from './test-fixtures'
import { SenderAddresses } from './sender-addresses'

const account = exampleAccount({ senderName: 'Lin Wei' })
const primary: SenderIdentity = {
  id: null, accountId: account.id, address: account.emailAddress, senderName: 'Lin Wei', replyTo: null,
  signature: { mode: 'followAccount' }, smtp: null, sentFolder: null, template: [], bcc: [], isWildcard: false, hidden: false, isPrimary: true, isDefault: true,
}
const sales: SenderIdentity = {
  ...primary, id: 'alias-1', address: 'sales@example.com', senderName: null, replyTo: 'team@example.com', isPrimary: false, isDefault: false,
}

function setup(identities: SenderIdentity[] = [primary, sales], suggestions: IdentitySuggestion[] | Error = []) {
  const client = testClient([account])
  client.listIdentities.mockResolvedValue(identities)
  if (suggestions instanceof Error) client.listIdentitySuggestions.mockRejectedValue(suggestions)
  else client.listIdentitySuggestions.mockResolvedValue(suggestions)
  render(<SenderAddresses client={client} account={account} />)
  return client
}

describe('sending addresses', () => {
  it('lists the main address first, then aliases with what replies use', async () => {
    setup()
    const list = await screen.findByRole('list')
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(2))
    const [first, second] = within(list).getAllByRole('listitem')
    expect(first).toHaveTextContent('work@example.comPadrãoLin Wei · Endereço principal')
    expect(second).toHaveTextContent('sales@example.comLin Wei · Respostas para team@example.com')
    // The main address belongs to the account.
    expect(within(first).queryByRole('button', { name: /Excluir / })).not.toBeInTheDocument()
  })

  it('adds an alias with its options and reports a refused address beside the field', async () => {
    const client = setup([primary])
    client.saveIdentity.mockRejectedValueOnce(new UnificaMailClientError({ code: 'validation', message: 'x', field: 'address' }))
    client.saveIdentity.mockResolvedValueOnce([primary, sales])
    await userEvent.click(await screen.findByRole('button', { name: 'Adicionar alias' }))
    const dialog = await screen.findByRole('dialog', { name: 'Adicionar alias' })
    await userEvent.type(within(dialog).getByLabelText('Endereço de e-mail'), 'sales@other.example')
    expect(within(dialog).getByText(/Este não é o domínio da conta/)).toBeInTheDocument()
    await userEvent.type(within(dialog).getByLabelText('Endereço de resposta (Reply-To)'), 'team@example.com')
    await userEvent.click(within(dialog).getByRole('switch'))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(await within(dialog).findByText('Este endereço não é válido ou já foi adicionado')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Adicionar alias' })).not.toBeInTheDocument())
    expect(client.saveIdentity).toHaveBeenLastCalledWith({
      accountId: account.id, id: undefined, address: 'sales@other.example', senderName: undefined, replyTo: 'team@example.com',
      bcc: [], signature: { mode: 'followAccount' }, template: [
        { kind: 'new', selection: { mode: 'followDefault' } },
        { kind: 'reply', selection: { mode: 'followDefault' } },
        { kind: 'replyAll', selection: { mode: 'followDefault' } },
        { kind: 'forward', selection: { mode: 'followDefault' } },
      ], hidden: true,
    })
  })

  it('sets a template for the address per kind of mail', async () => {
    const client = setup([primary])
    const weekly = { id: 'tpl-1', name: 'Relatório semanal', subject: '', to: [], cc: [], bcc: [], bodyHtml: '<p>Weekly</p>', bodyText: 'Weekly', images: [], attachments: [], variables: [], createdAt: 't', updatedAt: 't' }
    client.listTemplates.mockResolvedValue({ templates: [weekly], defaults: [], accountDefaults: [] })
    await userEvent.click(await screen.findByRole('button', { name: 'Adicionar alias' }))
    const dialog = await screen.findByRole('dialog', { name: 'Adicionar alias' })
    await userEvent.type(within(dialog).getByLabelText('Endereço de e-mail'), 'sales@example.com')
    expect(within(dialog).getByLabelText('Novo e-mail')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByLabelText('Novo e-mail'))
    await userEvent.click(await screen.findByRole('option', { name: 'Relatório semanal' }))
    await userEvent.click(within(dialog).getByLabelText('Responder a todos'))
    await userEvent.click(await screen.findByRole('option', { name: 'Sem modelo' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.saveIdentity).toHaveBeenLastCalledWith(expect.objectContaining({
      address: 'sales@example.com',
      template: [
        { kind: 'new', selection: { mode: 'specific', templateId: 'tpl-1' } },
        { kind: 'reply', selection: { mode: 'followDefault' } },
        { kind: 'replyAll', selection: { mode: 'none' } },
        { kind: 'forward', selection: { mode: 'followDefault' } },
      ],
    })))
  })

  it('edits and clears the primary delivery fields without changing the account profile', async () => {
    const user = userEvent.setup()
    const client = setup([{ ...primary, bcc: ['a@example.com'], replyTo: 'team@example.com' }])
    client.saveIdentityPrimary.mockResolvedValue([primary])
    await user.click(await screen.findByRole('button', { name: 'Editar work@example.com' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Editar endereço principal' }))
    expect(dialog.queryByLabelText('Endereço de e-mail')).not.toBeInTheDocument()
    expect(dialog.getByRole('combobox', { name: 'Cópia de enviados' })).toBeVisible()
    expect(dialog.queryByRole('switch')).not.toBeInTheDocument()
    expect(dialog.getByLabelText('Endereço de resposta (Reply-To)')).toHaveValue('team@example.com')
    expect(dialog.getByLabelText('Cco automático')).toHaveValue('a@example.com')
    await user.clear(dialog.getByLabelText('Endereço de resposta (Reply-To)'))
    await user.clear(dialog.getByLabelText('Cco automático'))
    await user.click(dialog.getByRole('button', { name: 'Salvar' }))
    expect(client.saveIdentityPrimary).toHaveBeenCalledWith({ accountId: account.id, replyTo: null, bcc: [] })
    expect(client.saveIdentity).not.toHaveBeenCalled()
  })

  it.each([
    { label: 'Endereço de resposta (Reply-To)', value: 'new@x', patch: { replyTo: 'new@x' } },
    { label: 'Cco automático', value: 'new@x', patch: { bcc: ['new@x'] } },
  ])('patches only the primary field edited ($label)', async ({ label, value, patch }) => {
    const user = userEvent.setup()
    const client = setup([{ ...primary, bcc: ['original@x'], replyTo: 'replies@x', sentFolder: 'unavailable-folder' }])
    client.saveIdentityPrimary.mockResolvedValue([primary])
    await user.click(await screen.findByRole('button', { name: 'Editar work@example.com' }))
    const dialog = within(await screen.findByRole('dialog'))
    const input = dialog.getByLabelText(label)
    await user.clear(input)
    await user.type(input, value)
    await user.click(dialog.getByRole('button', { name: 'Salvar' }))
    expect(client.saveIdentityPrimary).toHaveBeenCalledWith({ accountId: account.id, ...patch })
  })

  it.each([primary, sales])('sets and clears the sent folder for $address', async (identity) => {
    const user = userEvent.setup()
    const initial = { ...identity, sentFolder: 'old' }
    const client = setup(identity.isPrimary ? [initial] : [primary, initial])
    const folder: Folder = {
      id: 'archive', accountId: account.id, parentId: null, name: 'Filed', role: 'archive',
      selectable: true, countsKnown: false, totalCount: 0, unreadCount: 0, archivedCount: 0, origin: 'remote', archivedUnreadCount: 0,
    }
    client.listFolders.mockResolvedValue([
      folder, { ...folder, id: 'other', accountId: 'another-account', name: 'Private' },
      { ...folder, id: 'trash', role: 'trash' }, { ...folder, id: 'junk', role: 'junk' },
      { ...folder, id: 'container', selectable: false },
    ])
    const save = identity.isPrimary ? client.saveIdentityPrimary : client.saveIdentity
    save.mockResolvedValue(identity.isPrimary ? [{ ...initial, sentFolder: folder.id }] : [primary, { ...initial, sentFolder: folder.id }])
    for (const [option, expected] of [['Arquivar · Filed', 'archive'], ['Padrão', null]]) {
      await user.click(await screen.findByRole('button', { name: `Editar ${identity.address}` }))
      const dialog = within(await screen.findByRole('dialog'))
      await user.click(dialog.getByRole('combobox', { name: 'Cópia de enviados' }))
      expect((await screen.findAllByRole('option')).map((node) => node.textContent)).toEqual(['Padrão', 'Arquivar · Filed'])
      await user.click(screen.getByRole('option', { name: option! }))
      const warning = dialog.queryByText('Alguns provedores também mantêm uma cópia em Enviados.')
      if (expected) expect(warning).toBeVisible()
      else expect(warning).not.toBeInTheDocument()
      await user.click(dialog.getByRole('button', { name: 'Salvar' }))
      await waitFor(() => expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ sentFolder: expected })))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    }
    expect(client.listFolders).toHaveBeenCalledWith(account.id)
  })

  it('validates wildcard aliases and up to five distinct Bcc recipients at their fields', async () => {
    const user = userEvent.setup()
    const wildcard = { ...sales, address: '*@example.com', isWildcard: true, bcc: ['a@x', 'B@x'] }
    const client = setup([primary])
    client.saveIdentity.mockResolvedValue([primary, wildcard])
    await user.click(await screen.findByRole('button', { name: 'Adicionar alias' }))
    const dialog = within(await screen.findByRole('dialog'))
    const address = dialog.getByLabelText('Endereço de e-mail')
    const bcc = dialog.getByLabelText('Cco automático')
    const save = dialog.getByRole('button', { name: 'Salvar' })
    await user.type(address, 'a*b@@example.com')
    expect(dialog.queryByText(/Você pode enviar de qualquer endereço em/)).not.toBeInTheDocument()
    await user.click(save)
    expect(address).toHaveAttribute('aria-invalid', 'true')
    await user.clear(address)
    await user.type(address, '*@example.com')
    expect(dialog.getByText('Você pode enviar de qualquer endereço em example.com.')).toBeVisible()
    for (const invalid of ['bad', 'a@x,b@x,c@x,d@x,e@x,f@x']) {
      await user.clear(bcc)
      await user.type(bcc, invalid)
      await user.click(save)
      expect(bcc).toHaveAttribute('aria-invalid', 'true')
      expect(client.saveIdentity).not.toHaveBeenCalled()
    }
    await user.clear(bcc)
    await user.type(bcc, 'a@x, B@x; A@X')
    await user.click(save)
    expect(client.saveIdentity).toHaveBeenCalledWith(expect.objectContaining({ address: '*@example.com', bcc: ['a@x', 'B@x'] }))
    const row = (await screen.findByText('Qualquer endereço')).closest('li')!
    expect(row).toHaveTextContent('Cco automático (2)')
    expect(within(row).queryByRole('button', { name: 'Tornar padrão' })).not.toBeInTheDocument()
  })

  it('prefills suggestions for this account and dismisses them only on request', async () => {
    const user = userEvent.setup()
    const suggestion = { accountId: account.id, address: 'hello@example.com', count: 4, lastSentAt: '2026-12-02T00:00:00Z' }
    const client = setup([primary], [suggestion, { ...suggestion, accountId: 'other', address: 'other@example.com' }])
    client.dismissIdentitySuggestion.mockRejectedValueOnce(new Error()).mockResolvedValueOnce([])
    expect(await screen.findByText('Mensagens enviadas: 4')).toBeVisible()
    expect(screen.queryByText('other@example.com')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Adicionar' }))
    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByLabelText('Endereço de e-mail')).toHaveValue(suggestion.address)
    await user.click(dialog.getByRole('button', { name: 'Cancelar' }))
    expect(client.saveIdentity).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Dispensar' }))
    expect(await screen.findByText('Não foi possível dispensar o endereço')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Adicionar alias' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Dispensar' }))
    expect(client.dismissIdentitySuggestion).toHaveBeenLastCalledWith(account.id, suggestion.address)
    await waitFor(() => expect(screen.queryByText('Endereços que você já usou para enviar')).not.toBeInTheDocument())
  })

  it('keeps the identity list usable when suggestions cannot load', async () => {
    const client = setup([primary, sales], new Error())
    expect(await screen.findByText(sales.address)).toBeVisible()
    expect(client.listIdentitySuggestions).toHaveBeenCalled()
    expect(screen.queryByText('Endereços que você já usou para enviar')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Adicionar alias' })).toBeEnabled()
  })

  it('makes an alias the default and removes one after confirming', async () => {
    const client = setup()
    client.setDefaultIdentity.mockResolvedValue([{ ...primary, isDefault: false }, { ...sales, isDefault: true }])
    client.deleteIdentity.mockResolvedValue([primary])
    const list = await screen.findByRole('list')
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(2))
    const alias = within(list).getAllByRole('listitem')[1]
    await userEvent.click(within(alias).getByRole('button', { name: 'Tornar padrão' }))
    expect(client.setDefaultIdentity).toHaveBeenCalledWith({ accountId: account.id, identityId: 'alias-1' })

    await userEvent.click(within(alias).getByRole('button', { name: 'Excluir sales@example.com' }))
    const confirm = await screen.findByRole('alertdialog')
    await userEvent.click(within(confirm).getByRole('button', { name: 'Excluir' }))
    expect(client.deleteIdentity).toHaveBeenCalledWith('alias-1')
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(1))
  })
})
