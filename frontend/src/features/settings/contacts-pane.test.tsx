import { afterEach, describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider } from '@tanstack/react-query'
import { DEFAULT_NOTIFICATIONS } from '@/features/notifications/defaults'
import { render as baseRender, screen, waitFor, within } from '@/test/render'
import { testClient } from '@/features/accounts/test-fixtures'
import { Toaster } from '@/components/ui/toast'
import type { ContactAggregation, SenderRule, SenderRulesSnapshot } from '@/generated/accounts'
import { createQueryClient, contactKeys, mailKeys } from '@/lib/query-client'
import { ContactsPane } from './contacts-pane'

const rule = (address: string, name: string | null, overrides: Partial<ContactAggregation> = {}): ContactAggregation =>
  ({ address, name, messageCount: 5, latestReceivedAt: '2020-03-04T08:00:00.000Z', createdAt: '2026-10-01T00:00:00.000Z', ...overrides })

const senderRule = (address: string, name: string | null, overrides: Partial<SenderRule> = {}): SenderRule => ({
  address,
  name,
  isPriority: true,
  isBlocked: false,
  messageCount: 4,
  latestReceivedAt: '2020-03-04T08:00:00.000Z',
  updatedAt: '2026-10-02T00:00:00.000Z',
  ...overrides,
})

function setup(
  aggregations: ContactAggregation[],
  senderSnapshot: SenderRulesSnapshot = { rules: [], ownAddresses: ['me@example.com'] },
  onViewContact?: (person: { address: string; senderName?: string | null; name: string | null }) => void,
) {
  const client = testClient()
  let current = aggregations
  let currentRules = senderSnapshot.rules.map((item) => ({ ...item }))

  client.listContactAggregations.mockImplementation(async () => current)
  client.setContactAggregation.mockImplementation(async (address, aggregated, options) => {
    const key = address.trim().toLowerCase()
    const senderKey = options?.senderName?.trim().toLowerCase() ?? ''
    if (!aggregated) {
      const removed = current.filter((item) => item.address === key && (item.senderName?.trim().toLowerCase() ?? '') === senderKey)
      current = current.filter((item) => !(item.address === key && (item.senderName?.trim().toLowerCase() ?? '') === senderKey))
      return removed.map((item) => ({ address: item.address, ...(item.senderName ? { senderName: item.senderName } : {}), ...(item.customName ? { customName: item.customName } : {}) }))
    }
    if (!senderKey) {
      current = current.filter((item) => item.address !== key)
      current = [...current, rule(key, null, {
        customName: options?.customName?.trim() || undefined,
        displayName: options?.customName?.trim() || key,
        messageCount: 0,
        latestReceivedAt: null,
      })]
    }
    return []
  })
  client.renameContactAggregation.mockImplementation(async (address, customName, senderName) => {
    const key = address.trim().toLowerCase()
    const senderKey = senderName?.trim().toLowerCase() ?? ''
    const trimmed = customName?.trim() || undefined
    current = current.map((item) => {
      if (item.address !== key || (item.senderName?.trim().toLowerCase() ?? '') !== senderKey) return item
      const nextDisplay = trimmed ?? item.senderName ?? (item.multiSenderAddress ? item.address : item.name) ?? item.address
      return { ...item, customName: trimmed, displayName: nextDisplay }
    })
    return current.find((item) => item.address === key && (item.senderName?.trim().toLowerCase() ?? '') === senderKey)!
  })

  client.listSenderRules.mockImplementation(async () => ({
    rules: currentRules,
    ownAddresses: senderSnapshot.ownAddresses,
  }))
  client.setSenderRule.mockImplementation(async (address, isPriority, isBlocked, options) => {
    const key = address.trim().toLowerCase()
    const existing = currentRules.find((item) => item.address === key)
    const previous = {
      isPriority: existing?.isPriority ?? false,
      isBlocked: existing?.isBlocked ?? false,
      ...(existing?.categoryOverride ? { categoryOverride: existing.categoryOverride } : {}),
      showInMainList: Boolean(existing?.showInMainList),
    }
    const categoryOverride = options?.categoryOverride ?? null
    const showInMainList = Boolean(options?.showInMainList)
    if (!isPriority && !isBlocked && !categoryOverride && !showInMainList) {
      currentRules = currentRules.filter((item) => item.address !== key)
    } else if (existing) {
      existing.isPriority = isPriority
      existing.isBlocked = isBlocked
      existing.categoryOverride = categoryOverride ?? undefined
      existing.showInMainList = showInMainList
    } else {
      currentRules = [
        ...currentRules,
        senderRule(key, null, {
          isPriority,
          isBlocked,
          ...(categoryOverride ? { categoryOverride } : {}),
          showInMainList,
          messageCount: 0,
          latestReceivedAt: null,
        }),
      ]
    }
    return previous
  })

  const queryClient = createQueryClient()
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  baseRender(
    <QueryClientProvider client={queryClient}>
      <ContactsPane client={client} onViewContact={onViewContact} />
      <Toaster />
    </QueryClientProvider>,
  )
  return { client, invalidate }
}

afterEach(() => vi.restoreAllMocks())

describe('contacts settings page', () => {
  it('lists priority and blocked rules across tabs, supports manual input suggestions and validation, and opens contact mail', async () => {
    const onViewContact = vi.fn()
    const { client } = setup(
      [],
      {
        ownAddresses: ['me@example.com'],
        rules: [
          senderRule('vip@example.com', 'Alice', { isPriority: true, isBlocked: false, messageCount: 8 }),
          senderRule('spam@example.com', 'Spammer', { isPriority: false, isBlocked: true, messageCount: 2 }),
        ],
      },
      onViewContact,
    )
    client.suggestContacts.mockResolvedValue([
      { name: 'Carol', address: 'carol@example.com' },
    ])

    // Priority tab is selected initially with badge counts on tabs.
    expect(await screen.findByRole('tab', { name: 'Prioritários (1)' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Bloqueados (1)' })).toBeInTheDocument()
    expect(screen.getByText('Alice')).toBeInTheDocument()
    expect(screen.getByText('vip@example.com')).toBeInTheDocument()

    // Clicking "Mostrar e-mails deste contato" forwards contact to opener.
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar e-mails deste contato' }))
    expect(onViewContact).toHaveBeenCalledWith({ address: 'vip@example.com', name: 'Alice' })

    // Invalid / wildcard / malformed domain addresses show inline error without calling setSenderRule.
    const input = screen.getByPlaceholderText('Digite um endereço de e-mail exato…')
    for (const bad of ['*@example.com', 'a@.com', 'a@b..c']) {
      await userEvent.clear(input)
      await userEvent.type(input, bad)
      await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('curingas e domínios não são suportados')
    }
    expect(client.setSenderRule).not.toHaveBeenCalled()

    // Autocomplete suggestion adds priority sender immediately.
    await userEvent.clear(input)
    await userEvent.type(input, 'carol')
    const option = await screen.findByRole('button', { name: /carol@example\.com/ })
    await userEvent.pointer({ keys: '[MouseLeft>]', target: option })
    await waitFor(() => expect(client.setSenderRule).toHaveBeenCalledWith('carol@example.com', true, false))

    // Switching to Blocked tab blocks blocking own address and supports unblock.
    await userEvent.click(screen.getByRole('tab', { name: 'Bloqueados (1)' }))
    expect(await screen.findByText('Spammer')).toBeInTheDocument()
    await userEvent.clear(input)
    await userEvent.type(input, 'me@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Você não pode bloquear seu próprio endereço de e-mail')
    await userEvent.click(screen.getByRole('button', { name: 'Desbloquear Spammer' }))
    await waitFor(() => expect(client.setSenderRule).toHaveBeenCalledWith('spam@example.com', false, false))
  })

  it('lists each grouped contact with name, address and message count', async () => {
    setup([rule('wang@example.com', 'Fernanda Rocha', { messageCount: 12 }), rule('news@example.com', null, { messageCount: 3, latestReceivedAt: null })])
    await userEvent.click(await screen.findByRole('tab', { name: /Agrupados/ }))
    const group = await screen.findByRole('group', { name: /^(?:Agrupados|E-mails agrupados)$/ })
    expect(within(group).getByText(/aparecem como uma única linha/)).toBeInTheDocument()
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(within(items[0]).getByText('Fernanda Rocha')).toBeInTheDocument()
    expect(within(items[0]).getByText('wang@example.com')).toBeInTheDocument()
    expect(within(items[0]).getByText(/^12 mensagens · mais recente /)).toBeInTheDocument()
    expect(within(items[1]).getByText('news@example.com')).toBeInTheDocument()
    expect(within(items[1]).getByText('3 mensagens')).toBeInTheDocument()
  })

  it('stops grouping a contact and refreshes the page and the lists', async () => {
    const { client, invalidate } = setup([rule('wang@example.com', 'Fernanda Rocha'), rule('li@example.com', 'Leandro Reis')])
    await userEvent.click(await screen.findByRole('tab', { name: /Agrupados/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Parar de agrupar Fernanda Rocha' }))
    expect(client.setContactAggregation).toHaveBeenCalledWith('wang@example.com', false)
    await waitFor(() => expect(screen.queryByText('Fernanda Rocha')).not.toBeInTheDocument())
    expect(screen.getByText('Leandro Reis')).toBeInTheDocument()
    expect(invalidate).toHaveBeenCalledWith({ queryKey: contactKeys.aggregations() })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: mailKeys.emailLists() })
  })

  it('says so when stopping fails and keeps the contact', async () => {
    const { client } = setup([rule('wang@example.com', 'Fernanda Rocha')])
    client.setContactAggregation.mockRejectedValue(new Error('io'))
    await userEvent.click(await screen.findByRole('tab', { name: /Agrupados/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Parar de agrupar Fernanda Rocha' }))
    expect((await screen.findAllByText('Não foi possível parar de agrupar')).length).toBeGreaterThan(0)
    expect(screen.getByText('Fernanda Rocha')).toBeInTheDocument()
  })

  it('explains how to add contacts when there are none', async () => {
    setup([])
    await userEvent.click(await screen.findByRole('tab', { name: /^(?:Agrupados|E-mails agrupados)$/ }))
    expect(await screen.findByText('Nenhum contato agrupado ainda')).toBeInTheDocument()
    expect(screen.getByText(/Clique com o botão direito em uma mensagem para adicionar alguém/)).toBeInTheDocument()
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument()
  })

  it('shows a retryable error when the rules cannot be read while keeping muted senders available', async () => {
    const client = testClient()
    client.listContactAggregations.mockRejectedValueOnce(new Error('io')).mockResolvedValue([rule('wang@example.com', 'Fernanda Rocha')])
    baseRender(<QueryClientProvider client={createQueryClient()}><ContactsPane client={client} /></QueryClientProvider>)

    await userEvent.click(await screen.findByRole('tab', { name: /^(?:Silenciados|Notificações silenciadas)$/ }))
    expect(await screen.findByText('Nenhum remetente silenciado ainda')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('tab', { name: /^(?:Agrupados|E-mails agrupados)$/ }))
    expect(await screen.findByText('Não foi possível carregar os contatos agrupados')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByText('Fernanda Rocha')).toBeInTheDocument()
  })

  it('lists muted senders, resolves known contact names, and lets the user unmute or see save errors', async () => {
    const { client } = setup([rule('wang@example.com', 'Fernanda Rocha')])
    await client.updateSettings({
      notifications: {
        ...DEFAULT_NOTIFICATIONS,
        mutedSenders: ['wang@example.com', 'alerts@service.example'],
      },
    })
    client.updateSettings.mockClear()

    await userEvent.click(await screen.findByRole('tab', { name: /Silenciados/ }))
    expect(await screen.findByText('alerts@service.example')).toBeInTheDocument()
    const mutedSection = screen.getByRole('group', { name: /^(?:Silenciados|Notificações silenciadas)$/ })
    expect(within(mutedSection).getByText('Fernanda Rocha')).toBeInTheDocument()
    expect(within(mutedSection).getByText('wang@example.com')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Reativar notificações de Fernanda Rocha' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenCalledWith({
      notifications: expect.objectContaining({ mutedSenders: ['alerts@service.example'] }),
    }))
    await waitFor(() => expect(within(mutedSection).queryByText('wang@example.com')).not.toBeInTheDocument())

    client.updateSettings.mockRejectedValueOnce(new Error('disk full'))
    await userEvent.click(screen.getByRole('button', { name: 'Reativar notificações de alerts@service.example' }))
    expect(await within(mutedSection).findByRole('alert')).toHaveTextContent('Não foi possível salvar as configurações')
  })

  it('lists custom category rules in the Categories tab and allows resetting to automatic', async () => {
    const { client } = setup([], {
      rules: [
        senderRule('alerts@service.example', 'Service Alerts', {
          isPriority: false,
          categoryOverride: 'notifications',
          detectedCategory: 'notifications',
          showInMainList: true,
        }),
      ],
      ownAddresses: [],
    })
    await userEvent.click(await screen.findByRole('tab', { name: 'Categorias (1)' }))
    expect(await screen.findByText('Service Alerts')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Mostrar Service Alerts na lista principal' })).toBeChecked()

    await userEvent.click(screen.getByRole('button', { name: 'Redefinir Service Alerts para classificação automática' }))
    await waitFor(() => expect(client.setSenderRule).toHaveBeenCalledWith('alerts@service.example', false, false))
  })

  it('shows sub-sender scope, lets the user edit or clear custom names, and confirms multi-sender manual additions', async () => {
    const onViewContact = vi.fn()
    const { client } = setup([
      rule('notifications@github.com', 'dependabot[bot]', {
        senderName: 'dependabot[bot]',
        displayName: 'dependabot[bot]',
        multiSenderAddress: true,
        messageCount: 4,
      }),
      rule('notifications@github.com', 'Alice', {
        senderName: 'Alice',
        displayName: 'Alice',
        multiSenderAddress: true,
        messageCount: 2,
      }),
    ], undefined, onViewContact)

    await userEvent.click(await screen.findByRole('tab', { name: /Agrupados/ }))
    const items = await screen.findAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(within(items[0]).getByText('Apenas o remetente “dependabot[bot]” · notifications@github.com')).toBeInTheDocument()

    // Clicking "Mostrar e-mails deste contato" passes senderName for sub-sender rules.
    await userEvent.click(within(items[0]).getByRole('button', { name: 'Mostrar e-mails deste contato' }))
    expect(onViewContact).toHaveBeenCalledWith({
      address: 'notifications@github.com',
      senderName: 'dependabot[bot]',
      name: 'dependabot[bot]',
    })

    // Rename sub-sender rule and clear back to default.
    await userEvent.click(screen.getByRole('button', { name: 'Editar nome de exibição de dependabot[bot]' }))
    const dialog = await screen.findByRole('dialog', { name: 'Editar nome de exibição do grupo' })
    const nameInput = within(dialog).getByLabelText('Nome de exibição')
    await userEvent.type(nameInput, 'Robô de dependências')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(client.renameContactAggregation).toHaveBeenCalledWith('notifications@github.com', 'Robô de dependências', 'dependabot[bot]'),
    )
    expect(await screen.findByText('Robô de dependências')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Editar nome de exibição de Robô de dependências' }))
    const dialog2 = await screen.findByRole('dialog', { name: 'Editar nome de exibição do grupo' })
    const nameInput2 = within(dialog2).getByLabelText('Nome de exibição')
    await userEvent.clear(nameInput2)
    await userEvent.click(within(dialog2).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(client.renameContactAggregation).toHaveBeenLastCalledWith('notifications@github.com', null, 'dependabot[bot]'),
    )

    // Manually adding a multi-sender address prompts for confirmation and custom name.
    client.inspectContactAggregation.mockResolvedValueOnce({
      address: 'notifications@github.com',
      distinctSenderNames: ['Alice', 'dependabot[bot]'],
      distinctSenderCount: 2,
      isSharedAddress: true,
      existingSubRuleCount: 2,
      hasAddressRule: false,
    })
    const addInput = screen.getByPlaceholderText('Digite um endereço de e-mail exato…')
    await userEvent.type(addInput, 'notifications@github.com')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    const confirmDialog = await screen.findByRole('dialog', { name: 'Agrupar todos os e-mails deste endereço' })
    expect(within(confirmDialog).getByText(/Isso substituirá 2 regras existentes de remetente individual/)).toBeInTheDocument()
    await userEvent.type(within(confirmDialog).getByLabelText('Nome de exibição do grupo (opcional)'), 'GitHub completo')
    await userEvent.click(within(confirmDialog).getByRole('button', { name: 'Agrupar e-mails' }))
    await waitFor(() =>
      expect(client.setContactAggregation).toHaveBeenCalledWith('notifications@github.com', true, { customName: 'GitHub completo' }),
    )
  })
})
