import { describe, expect, it } from 'vitest'
import userEvent from '@testing-library/user-event'
import { render, screen, waitFor } from '@/test/render'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import type { AiConsent, AiModel, AiState, AssistantSettings } from '@/generated/accounts'
import { AiPane } from './ai-pane'
import { DEFAULT_ASSISTANT } from './settings-queries'

const MODELS: AiModel[] = [{ id: 'big', name: 'Big Model', contextLength: 200000, outputLength: 8000, toolCall: true, source: 'provider' }]
const CONNECTION = { id: 'c1', providerId: 'openai', name: 'OpenAI', protocol: 'openaiCompatible' as const, baseUrl: 'https://api.openai.com/v1', useProxy: false, hasKey: true }
const CONSENT: AiConsent = { connectionId: 'c1', baseUrl: 'https://api.openai.com/v1' }
const DEFAULT_MODEL = { connectionId: 'c1', modelId: 'big', name: 'Big Model', contextLength: null, outputLength: null }

/** The settings pane as the host serves it: saved changes come back, and consent changes bump the revision. */
async function setup({ assistant = {}, consent = null, chat = true }: { assistant?: Partial<AssistantSettings>; consent?: AiConsent | null; chat?: boolean } = {}) {
  const work = exampleAccount({ displayName: 'Trabalho', emailAddress: 'work@example.com' })
  const home = exampleAccount({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', displayName: 'Pessoal', emailAddress: 'home@example.com' })
  const client = testClient([work, home])
  const ai: AiState = { connections: [CONNECTION], defaultModel: DEFAULT_MODEL, translationModel: null, route: { kind: 'direct' }, proxyPasswordSet: false }
  client.aiState.mockResolvedValue(ai)
  client.aiCatalog.mockResolvedValue({ providers: [], updatedAt: null, stale: false, refreshError: null })
  client.aiListModels.mockResolvedValue(MODELS)
  const read = client.getSettings.getMockImplementation()!
  let current = consent
  let bumps = 0
  client.getSettings.mockImplementation(async () => {
    const snapshot = await read()
    return { ...snapshot, revision: snapshot.revision + bumps, settings: { ...snapshot.settings, assistant: { ...snapshot.settings.assistant, consented: current } } }
  })
  client.assistantRevokeConsent.mockImplementation(async () => { current = null; bumps += 1 })
  // Seed the client's own store, then forget the seeding write.
  await client.updateSettings({ assistant: { ...DEFAULT_ASSISTANT, ...assistant } })
  client.updateSettings.mockClear()
  render(<AiPane client={client} assistantChat={chat} />)
  return { client, work, home }
}

const lastAssistantPatch = (client: Awaited<ReturnType<typeof setup>>['client']) => {
  const calls = client.updateSettings.mock.calls
  return calls[calls.length - 1][0].assistant
}

describe('AI settings: assistant', () => {
  it('shows the split assistant groups after the model and connection groups', async () => {
    await setup()
    await screen.findByRole('switch', { name: 'Ativar o assistente' })
    const headings = [...document.querySelectorAll('legend')].map((legend) => legend.textContent)
    expect(headings).toEqual(['Provedores', 'Modelos e raciocínio', 'Assistente', 'Resumos de e-mail', 'Chat e permissões'])
  })

  it('leaves out the rows only the chat uses when the pane is not given the chat', async () => {
    await setup({ chat: false })
    await screen.findByRole('switch', { name: 'Ativar o assistente' })
    const headings = [...document.querySelectorAll('legend')].map((legend) => legend.textContent)
    expect(headings).toEqual(['Provedores', 'Modelos e raciocínio', 'Assistente', 'Resumos de e-mail'])
    expect(screen.getByRole('combobox', { name: 'Modelo de chat' })).toBeInTheDocument()
    expect(await screen.findByRole('checkbox', { name: 'Trabalho' })).toBeInTheDocument()
    for (const name of ['Organizar e-mails', 'Rascunhos feitos por AI', 'Enviar e-mails']) expect(screen.queryByRole('combobox', { name })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Instruções personalizadas' })).not.toBeInTheDocument()
  })

  it('turns the assistant on and off, and disables everything else while off', async () => {
    const { client } = await setup()
    const enabled = await screen.findByRole('switch', { name: 'Ativar o assistente' })
    expect(enabled).toBeChecked()
    expect(screen.getByRole('combobox', { name: 'Modelo de chat' })).toBeEnabled()
    await userEvent.click(enabled)
    await waitFor(() => expect(lastAssistantPatch(client)).toMatchObject({ enabled: false }))
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Modelo de chat' })).toBeDisabled())
    expect(screen.getByRole('combobox', { name: 'Organizar e-mails' })).toBeDisabled()
    expect(screen.getByRole('combobox', { name: 'Rascunhos feitos por AI' })).toBeDisabled()
    expect(screen.getByRole('combobox', { name: 'Enviar e-mails' })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'Trabalho' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('textbox', { name: 'Instruções personalizadas' })).toBeDisabled()
    expect(screen.getByRole('switch', { name: 'Ativar o assistente' })).toBeEnabled()
  })

  it('follows the default model, or saves a preset for a connection', async () => {
    const { client } = await setup()
    client.aiListModels.mockImplementation(async (_id, source) => source === 'catalog' ? [{ ...MODELS[0], id: 'preset', name: 'Preset', source: 'catalog' }] : MODELS)
    const picker = await screen.findByRole('combobox', { name: 'Modelo de chat' })
    expect(picker).toHaveTextContent('Seguir o modelo padrão (Big Model)')
    await userEvent.click(picker)
    await userEvent.click(await screen.findByRole('tab', { name: 'Predefinições' }))
    await userEvent.click(await screen.findByRole('option', { name: /Preset/ }))
    await waitFor(() => expect(lastAssistantPatch(client)).toMatchObject({ model: expect.objectContaining({ connectionId: 'c1', modelId: 'preset' }) }))
    await userEvent.click(screen.getByRole('combobox', { name: 'Modelo de chat' }))
    await userEvent.click(await screen.findByText('Seguir o modelo padrão (Big Model)', { selector: '[cmdk-item]' }))
    await waitFor(() => expect(lastAssistantPatch(client)).toMatchObject({ model: null }))
  })

  it('allows configuring a separate summary & writing model independently from chat', async () => {
    const { client } = await setup()
    client.aiListModels.mockResolvedValue([
      ...MODELS,
      { id: 'fast', name: 'Fast Summary', contextLength: 128000, outputLength: 4000, toolCall: true, source: 'local' },
    ])
    const picker = await screen.findByRole('combobox', { name: 'Modelo de resumos e escrita' })
    expect(picker).toHaveTextContent('Seguir modelo do chat (Big Model)')
    await userEvent.click(picker)
    await userEvent.click(await screen.findByRole('option', { name: /Fast Summary/ }))
    await waitFor(() => expect(lastAssistantPatch(client)).toMatchObject({
      summaryModel: expect.objectContaining({ connectionId: 'c1', modelId: 'fast' }),
    }))
  })

  it.each([
    ['Organizar e-mails', 'Perguntar sempre', { organize: 'ask' }],
    ['Rascunhos feitos por AI', 'Perguntar sempre', { aiDrafts: 'ask' }],
    ['Enviar e-mails', 'Enviar imediatamente', { send: 'direct' }],
  ])('saves the %s choice', async (label, option, patch) => {
    const { client } = await setup()
    await userEvent.click(await screen.findByRole('combobox', { name: label }))
    await userEvent.click(await screen.findByRole('option', { name: option }))
    await waitFor(() => expect(lastAssistantPatch(client)).toMatchObject(patch))
  })

  it('warns under "Enviar imediatamente" only while it is chosen', async () => {
    await setup({ assistant: {} })
    expect(await screen.findByRole('combobox', { name: 'Enviar e-mails' })).toHaveTextContent('Confirmar sempre')
    expect(screen.queryByText('A AI pode enviar e-mails sem perguntar.')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('combobox', { name: 'Enviar e-mails' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Enviar imediatamente' }))
    expect(await screen.findByText('A AI pode enviar e-mails sem perguntar.')).toBeInTheDocument()
  })

  it('lists every mailbox and saves unticked ones as excluded', async () => {
    const { client, home } = await setup()
    const work = await screen.findByRole('checkbox', { name: 'Trabalho' })
    expect(work).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Pessoal' })).toBeChecked()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Pessoal' }))
    await waitFor(() => expect(lastAssistantPatch(client)).toMatchObject({ excludedAccounts: [home.id] }))
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Pessoal' })).not.toBeChecked())
    await userEvent.click(screen.getByRole('checkbox', { name: 'Pessoal' }))
    await waitFor(() => expect(lastAssistantPatch(client)).toMatchObject({ excludedAccounts: [] }))
  })

  it('says consent is missing without a button, and shows the agreed service with a way to revoke it', async () => {
    const { client } = await setup()
    expect(await screen.findByText('Ainda não autorizado')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^(?:Desfazer|Revogar)$/ })).not.toBeInTheDocument()
    expect(client.assistantGrantConsent).not.toHaveBeenCalled()
  })

  it('revokes the consent through the assistant command, never a settings write', async () => {
    const { client } = await setup({ consent: CONSENT })
    expect(await screen.findByText('Autorizado a enviar para OpenAI')).toBeInTheDocument()
    client.updateSettings.mockClear()
    await userEvent.click(screen.getByRole('button', { name: /^(?:Desfazer|Revogar)$/ }))
    expect(client.assistantRevokeConsent).toHaveBeenCalledTimes(1)
    expect(client.updateSettings).not.toHaveBeenCalled()
    expect(await screen.findByText('Ainda não autorizado')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^(?:Desfazer|Revogar)$/ })).not.toBeInTheDocument()
  })

  it('saves the instructions when the field loses focus, and counts only near the limit', async () => {
    const { client } = await setup()
    const field = await screen.findByRole('textbox', { name: 'Instruções personalizadas' })
    await userEvent.click(field)
    await userEvent.type(field, 'Chame-me de professor')
    expect(client.updateSettings).not.toHaveBeenCalled()
    expect(screen.queryByText(/\/ 2000/)).not.toBeInTheDocument()
    await userEvent.tab()
    await waitFor(() => expect(lastAssistantPatch(client)).toMatchObject({ instructions: 'Chame-me de professor' }))
    expect(field).toHaveAttribute('maxlength', '2000')
  })

  it('shows the counter within 200 characters of the limit', async () => {
    await setup({ assistant: { instructions: 'x'.repeat(1850) } })
    expect(await screen.findByText('1850 / 2000')).toBeInTheDocument()
  })

  it('saves "Salvar histórico de chat" and leaves what is saved alone when it is turned off', async () => {
    const { client } = await setup()
    const toggle = await screen.findByRole('switch', { name: 'Salvar histórico de chat' })
    expect(toggle).toBeChecked()
    expect(screen.getByText('Mantido neste computador e exibido em Histórico.')).toBeInTheDocument()
    await userEvent.click(toggle)
    await waitFor(() => expect(lastAssistantPatch(client)).toMatchObject({ saveHistory: false }))
    expect(client.assistantClearConversations).not.toHaveBeenCalled()
    expect(client.assistantDeleteConversation).not.toHaveBeenCalled()
  })

  it('clears all conversations through the client, after a question in the row', async () => {
    const { client } = await setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Limpar todos os chats' }))
    expect(screen.getByText(/^(?:Limpar todas as conversas\?|Limpar todos os chats\?)$/)).toBeInTheDocument()
    expect(client.assistantClearConversations).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByRole('button', { name: 'Limpar todos os chats' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Limpar todos os chats' }))
    await userEvent.click(screen.getByRole('button', { name: /^(?:Excluir|Confirmar|Limpar)$/ }))
    await waitFor(() => expect(client.assistantClearConversations).toHaveBeenCalledTimes(1))
    expect(await screen.findByText('Limpo')).toBeInTheDocument()
  })

  it('leaves the history rows out when the pane is not given the chat', async () => {
    await setup({ chat: false })
    await screen.findByRole('switch', { name: 'Ativar o assistente' })
    expect(screen.queryByRole('switch', { name: 'Salvar histórico de chat' })).not.toBeInTheDocument()
  })

  it('saves the automatic summary switch, removes always-summarized senders and clears kept summaries', async () => {
    const { client } = await setup({ chat: false, assistant: { summary: { ...DEFAULT_ASSISTANT.summary, senders: ['news@apple.com', 'boss@work.example'] } } })
    const auto = await screen.findByRole('switch', { name: 'Resumir e-mails ao abri-los' })
    expect(auto).not.toBeChecked()
    await userEvent.click(auto)
    await waitFor(() => expect(lastAssistantPatch(client)).toMatchObject({ summary: { auto: true } }))
    expect(screen.getByRole('list', { name: 'Sempre resumir estes remetentes' })).toHaveTextContent('news@apple.com')
    await userEvent.click(screen.getByRole('button', { name: 'Remover news@apple.com' }))
    await waitFor(() => expect(lastAssistantPatch(client)).toMatchObject({ summary: { senders: ['boss@work.example'] } }))
    client.assistantClearEmailSummaries.mockResolvedValue(3)
    await userEvent.click(screen.getByRole('button', { name: 'Limpar resumos' }))
    expect(await screen.findByRole('status')).toHaveTextContent('3 resumos limpos')
  })
})
