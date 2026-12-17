import { describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { act, render, screen, waitFor, within } from '@/test/render'
import { testClient } from '@/features/accounts/test-fixtures'
import type { AiConnectionState, AiModelRef, AiState, TranslationKeyState, TranslationSettings } from '@/generated/accounts'
import { i18n } from '@/i18n'
import { UnificaMailClientError } from '@/lib/unificamail-client'
import { DEFAULT_TRANSLATION } from './settings-queries'
import type { SettingsSection } from './settings-dialog'
import { TranslationPane } from './translation-pane'

async function setup(
  translation: Partial<TranslationSettings> = {},
  keys: TranslationKeyState[] = [],
  onNavigate?: (section: SettingsSection) => void,
) {
  const client = testClient()
  await client.updateSettings({ translation: { ...DEFAULT_TRANSLATION, ...translation } })
  client.updateSettings.mockClear()
  client.translationKeys.mockResolvedValue(keys)
  render(<TranslationPane client={client} onNavigate={onNavigate} />)
  const saved = () => client.updateSettings.mock.calls.at(-1)?.[0].translation
  return { client, saved }
}

const failure = (code: 'translationKeyRejected' | 'translationNetwork') => new UnificaMailClientError({ code, message: 'x', field: null })
const choose = async (trigger: string | RegExp, option: string) => {
  await userEvent.click(await screen.findByRole('combobox', { name: trigger }))
  await userEvent.click(await screen.findByRole('option', { name: option }))
}

describe('translation settings: service and key', () => {
  it('chooses a service, and only then asks for its key', async () => {
    const { saved } = await setup({ provider: null })
    expect(await screen.findByRole('combobox', { name: /^(?:Serviços|Serviço)$/ })).toHaveTextContent('Não traduzir')
    expect(screen.queryByLabelText('Chave')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Testar' })).not.toBeInTheDocument()
    await choose('Serviço', 'DeepL')
    await waitFor(() => expect(saved()).toEqual(expect.objectContaining({ provider: 'deepl', consentedProvider: null })))
    expect(await screen.findByLabelText('Chave')).toBeInTheDocument()
  })

  it('starts on Microsoft Translate with no key, region or key test, only the test button', async () => {
    await setup()
    expect(await screen.findByRole('combobox', { name: /^(?:Serviços|Serviço)$/ })).toHaveTextContent('Microsoft Translate')
    expect(screen.getByText('Não requer cadastro nem chave.')).toBeInTheDocument()
    expect(screen.queryByText(/Geralmente precisa de proxy na China continental/)).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Chave')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Região')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Testar' })).toBeEnabled()
  })

  it('tests a keyless service without any saved key', async () => {
    const { client } = await setup({ provider: 'googleFree' })
    expect(await screen.findByText(/Geralmente precisa de proxy na China continental/)).toBeInTheDocument()
    client.testTranslation.mockResolvedValue({ translated: 'Olá' })
    await userEvent.click(await screen.findByRole('button', { name: 'Testar' }))
    expect(await screen.findByText('Funciona: Olá')).toBeInTheDocument()
  })

  it('groups the services: no setup first, then own key, then off', async () => {
    await setup()
    await userEvent.click(await screen.findByRole('combobox', { name: /^(?:Serviços|Serviço)$/ }))
    const listbox = await screen.findByRole('listbox')
    const labels = within(listbox).getAllByRole('group').map((group) => group.textContent)
    expect(labels).toEqual([
      expect.stringMatching(/^Sem configuração necessáriaMicrosoft TranslateGoogle Tradutor$/),
      expect.stringMatching(/^Usar sua própria chaveDeepLMicrosoft TranslatorGoogle Cloud Translation$/),
      expect.stringMatching(/^Usar um provedor de AIModelo de AI$/),
      'Não traduzir',
    ])
  })

  it('switching from a keyless to a keyed service shows the key row', async () => {
    const { saved } = await setup()
    await choose('Serviço', 'Microsoft Translator')
    await waitFor(() => expect(saved()).toEqual(expect.objectContaining({ provider: 'microsoft', consentedProvider: null })))
    expect(await screen.findByLabelText('Chave')).toBeInTheDocument()
    expect(screen.getByLabelText('Região')).toBeInTheDocument()
  })

  it('keeps consent as it was when the service changes', async () => {
    const { saved } = await setup({ provider: 'deepl', consentedProvider: 'deepl' })
    await choose('Serviço', 'Google Cloud Translation')
    await waitFor(() => expect(saved()).toEqual(expect.objectContaining({ provider: 'google', consentedProvider: 'deepl' })))
  })

  it('saves, replaces and removes the key without ever showing it again', async () => {
    const { client } = await setup({ provider: 'deepl' })
    client.setTranslationKey.mockResolvedValue([{ provider: 'deepl', configured: true }])
    const input = await screen.findByLabelText('Chave')
    expect(input).toHaveAttribute('type', 'password')
    expect(input).toHaveAttribute('autocomplete', 'off')
    expect(input).toHaveAttribute('spellcheck', 'false')
    expect(screen.getByRole('button', { name: 'Testar' })).toBeDisabled()
    await userEvent.type(input, 'secret-key-1')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(client.setTranslationKey).toHaveBeenCalledExactlyOnceWith('deepl', 'secret-key-1')
    expect(await screen.findByText(/^(?:Salvo|Salva)$/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Chave')).not.toBeInTheDocument()
    expect(screen.queryByDisplayValue('secret-key-1')).not.toBeInTheDocument()
    expect(document.body.innerHTML).not.toContain('secret-key-1')
    expect(screen.getByRole('button', { name: 'Testar' })).toBeEnabled()

    await userEvent.click(screen.getByRole('button', { name: 'Substituir' }))
    const again = await screen.findByLabelText('Chave')
    expect(again).toHaveValue('')
    await userEvent.type(again, 'secret-key-2')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(client.setTranslationKey).toHaveBeenLastCalledWith('deepl', 'secret-key-2')
    await screen.findByText(/^(?:Salvo|Salva)$/)
    expect(document.body.innerHTML).not.toContain('secret-key-2')

    client.removeTranslationKey.mockResolvedValue([{ provider: 'deepl', configured: false }])
    await userEvent.click(screen.getByRole('button', { name: 'Remover' }))
    expect(client.removeTranslationKey).toHaveBeenCalledExactlyOnceWith('deepl')
    expect(await screen.findByLabelText('Chave')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Testar' })).toBeDisabled()
  })

  it('shows a failed save in place and keeps nothing in the field', async () => {
    const { client } = await setup({ provider: 'deepl' })
    client.setTranslationKey.mockRejectedValue(failure('translationKeyRejected'))
    await userEvent.type(await screen.findByLabelText('Chave'), 'wrong-key')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('não aceitou esta chave')
    expect(screen.getByLabelText('Chave')).toHaveValue('')
    expect(screen.queryByText(/^(?:Salvo|Salva)$/)).not.toBeInTheDocument()
  })
})

describe('translation settings: region, test and network', () => {
  it('saves a valid region on leaving the field and flags an invalid one', async () => {
    const { client, saved } = await setup({ provider: 'microsoft' })
    const region = await screen.findByLabelText('Região')
    expect(region).toHaveAttribute('placeholder', 'eastasia')
    await userEvent.type(region, 'East Asia')
    await userEvent.tab()
    expect(await screen.findByRole('alert')).toHaveTextContent('letras minúsculas, números e hifens')
    expect(client.updateSettings).not.toHaveBeenCalled()
    await userEvent.clear(region)
    await userEvent.type(region, 'eastasia')
    await userEvent.tab()
    await waitFor(() => expect(saved()).toEqual(expect.objectContaining({ microsoftRegion: 'eastasia' })))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('has no region for the other services', async () => {
    await setup({ provider: 'deepl' })
    await screen.findByLabelText('Chave')
    expect(screen.queryByLabelText('Região')).not.toBeInTheDocument()
  })

  it('tests the saved key and shows the sample or the reason', async () => {
    const { client } = await setup({ provider: 'deepl' }, [{ provider: 'deepl', configured: true }])
    client.testTranslation.mockRejectedValueOnce(failure('translationNetwork'))
    client.testTranslation.mockResolvedValueOnce({ translated: 'Olá, este é um teste.' })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Testar' })).toBeEnabled())
    await userEvent.click(screen.getByRole('button', { name: 'Testar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível alcançar o serviço de tradução')
    await userEvent.click(screen.getByRole('button', { name: 'Testar' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Funciona: Olá, este é um teste.')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

const PROXY: TranslationSettings['route'] = { kind: 'proxy', proxyKind: 'socks5', host: 'proxy.example.com', port: 1080, username: '' }

describe('translation settings: the advanced group', () => {
  it('is folded by default with the current route summary and links to Network settings', async () => {
    const onNavigate = vi.fn()
    await setup({}, [], onNavigate)
    const toggle = await screen.findByRole('button', { name: /^Avançado/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveTextContent('Seguir o padrão do aplicativo (Padrão)')
    expect(screen.queryByRole('button', { name: 'Alterar nas configurações de Rede…' })).not.toBeInTheDocument()
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(await screen.findByRole('button', { name: 'Alterar nas configurações de Rede…' }))
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith('network')
  })

  it('shows the configured proxy summary while folded and reads cleanly in English', async () => {
    await setup({ route: PROXY })
    const toggle = await screen.findByRole('button', { name: /^Avançado/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveTextContent('SOCKS5 · proxy.example.com:1080')
    toggle.focus()
    await userEvent.keyboard('{Enter}')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await userEvent.keyboard(' ')
    await waitFor(() => expect(toggle).toHaveAttribute('aria-expanded', 'false'))

    await i18n.changeLanguage('en')
    const enToggle = await screen.findByRole('button', { name: /^Advanced/ })
    expect(enToggle).toHaveTextContent('SOCKS5 · proxy.example.com:1080')
  })
})

describe('translation settings: translating and foreign-language mail', () => {
  it('picks the target language by its own name and toggles the switches', async () => {
    const { saved } = await setup()
    expect(await screen.findByRole('combobox', { name: 'Traduzir para' })).toHaveTextContent('Igual ao idioma do aplicativo')
    await choose('Traduzir para', '日本語')
    await waitFor(() => expect(saved()).toEqual(expect.objectContaining({ targetLanguage: 'ja' })))
    const quotes = screen.getByRole('switch', { name: 'Traduzir mensagens citadas anteriores' })
    expect(quotes).not.toBeChecked()
    await userEvent.click(quotes)
    await waitFor(() => expect(saved()).toEqual(expect.objectContaining({ includeQuotes: true })))
    await userEvent.click(screen.getByRole('switch', { name: 'Oferecer tradução' }))
    await waitFor(() => expect(saved()).toEqual(expect.objectContaining({ suggest: false })))
  })

  it('picks comparison layout and style and updates the live preview', async () => {
    const { saved } = await setup()
    expect(await screen.findByRole('combobox', { name: 'Layout de comparação' })).toHaveTextContent(/(?:Bilíngue lado a lado|Bilíngue em linha)/)
    expect(screen.getByRole('combobox', { name: 'Estilo da tradução na comparação' })).toHaveTextContent(/(?:Linha lateral de destaque|Linha de destaque à esquerda)/)
    expect(screen.getByTestId('translation-style-preview')).toHaveAttribute('data-style', 'quote')

    await choose('Layout de comparação', 'Empilhado')
    await waitFor(() => expect(saved()).toEqual(expect.objectContaining({ comparisonLayout: 'stacked' })))

    await choose('Estilo da tradução na comparação', 'Sublinhado tracejado suave')
    await waitFor(() => expect(saved()).toEqual(expect.objectContaining({ comparisonStyle: 'dashed' })))
    await waitFor(() => expect(screen.getByTestId('translation-style-preview')).toHaveAttribute('data-style', 'dashed'))
  })

  it('edits the two language lists so a language is never in both', async () => {
    const { saved } = await setup({ neverSuggest: ['ja'] })
    const never = await screen.findByRole('combobox', { name: /Não oferecer para/ })
    const always = screen.getByRole('combobox', { name: /Sempre traduzir/ })
    expect(screen.getByText('japonês')).toBeInTheDocument()
    // Japanese is already taken by the other list, so it is not offered here.
    await userEvent.click(always)
    expect(screen.queryByRole('option', { name: 'japonês' })).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole('option', { name: 'inglês' }))
    await waitFor(() => expect(saved()).toEqual(expect.objectContaining({ alwaysTranslate: ['en'], neverSuggest: ['ja'] })))
    await userEvent.click(screen.getByRole('button', { name: 'Remover japonês' }))
    await waitFor(() => expect(saved()).toEqual(expect.objectContaining({ neverSuggest: [], alwaysTranslate: ['en'] })))
    await userEvent.click(never)
    await userEvent.click(await screen.findByRole('option', { name: 'japonês' }))
    await waitFor(() => expect(saved()).toEqual(expect.objectContaining({ neverSuggest: ['ja'], alwaysTranslate: ['en'] })))
    // Adding a language that sits in the other list moves it.
    await userEvent.click(screen.getByRole('button', { name: 'Remover inglês' }))
    await waitFor(() => expect(saved()).toEqual(expect.objectContaining({ alwaysTranslate: [] })))
  })
})

describe('translation settings: saved translations', () => {
  it('counts what is saved and refreshes after clearing', async () => {
    const { client } = await setup()
    client.translationCacheStats.mockResolvedValueOnce({ count: 12, bytes: Math.round(0.3 * 1024 * 1024) })
    client.translationCacheStats.mockResolvedValue({ count: 0, bytes: 0 })
    expect(await screen.findByText('12 mensagens, cerca de 0.3 MB')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Limpar' }))
    expect(client.clearTranslations).toHaveBeenCalledOnce()
    expect(await screen.findByText('Nenhuma tradução salva')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Limpar' })).toBeDisabled()
  })

  it('says so when clearing fails', async () => {
    const { client } = await setup()
    client.translationCacheStats.mockResolvedValue({ count: 2, bytes: 5000 })
    client.clearTranslations.mockRejectedValueOnce(new Error('x'))
    expect(await screen.findByText('2 mensagens, cerca de menos de 0,1 MB')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Limpar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível')
  })
})

describe('translation settings page', () => {
  it('shows a read failure with a retry', async () => {
    const client = testClient()
    client.getSettings.mockRejectedValueOnce(new Error('x'))
    render(<TranslationPane client={client} />)
    expect(await screen.findByText('Não é possível carregar as configurações')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
  })

  it('reads in plain English', async () => {
    await i18n.changeLanguage('en')
    const { client } = await setup({ provider: 'deepl' }, [{ provider: 'deepl', configured: true }])
    client.translationCacheStats.mockResolvedValue({ count: 1, bytes: 300_000 })
    expect(await screen.findByRole('combobox', { name: 'Service' })).toHaveTextContent('DeepL')
    expect(screen.getByText('Message text is sent to the service you choose.')).toBeInTheDocument()
    expect(await screen.findByText('Saved')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Offer to translate' })).toBeChecked()
    expect(await screen.findByText('1 message, about 0.3 MB')).toBeInTheDocument()
    await act(async () => undefined)
    expect(within(document.body).getByRole('combobox', { name: 'Translate into' })).toHaveTextContent('Same as the app language')
  })
})

describe('keyless services in English', () => {
  it('reads in plain English, with the groups and the service note', async () => {
    await i18n.changeLanguage('en')
    await setup({ provider: 'googleFree' })
    const select = await screen.findByRole('combobox', { name: 'Service' })
    expect(select).toHaveTextContent('Google Translate')
    expect(screen.getByText('No sign-up or key needed. Usually needs a proxy in mainland China.')).toBeInTheDocument()
    await userEvent.click(select)
    const listbox = await screen.findByRole('listbox')
    expect(within(listbox).getByText('No setup needed')).toBeInTheDocument()
    expect(within(listbox).getByText('Use your own key')).toBeInTheDocument()
    expect(within(listbox).getByRole('option', { name: "Don't translate" })).toBeInTheDocument()
  })
})

const conn = (over: Partial<AiConnectionState> = {}): AiConnectionState => ({
  id: 'c1', providerId: 'openai', name: 'OpenAI', protocol: 'openaiCompatible', baseUrl: 'https://api.openai.com/v1', useProxy: false, hasKey: true, ...over,
})
const ref = (modelId: string, name: string, connectionId = 'c1'): AiModelRef => ({ connectionId, modelId, name, contextLength: null, outputLength: null })
const MODELS = [
  { id: 'big', name: 'Big Model', contextLength: null, outputLength: null, toolCall: null, source: 'provider' as const },
  { id: 'small', name: 'Small Model', contextLength: null, outputLength: null, toolCall: null, source: 'provider' as const },
]

async function setupAi(ai: Partial<AiState> = {}, onNavigate?: (section: SettingsSection) => void) {
  const client = testClient()
  await client.updateSettings({ translation: { ...DEFAULT_TRANSLATION, provider: 'ai' } })
  client.updateSettings.mockClear()
  let state: AiState = { connections: [], defaultModel: null, translationModel: null, route: { kind: 'direct' }, proxyPasswordSet: false, ...ai }
  client.aiState.mockImplementation(async () => state)
  client.aiListModels.mockResolvedValue(MODELS)
  client.aiSetTranslationModel.mockImplementation(async (model) => { state = { ...state, translationModel: model }; return state })
  render(<TranslationPane client={client} onNavigate={onNavigate} />)
  return client
}

describe('translation settings: AI model', () => {
  it('offers the AI model as a service and picks it', async () => {
    const { saved } = await setup()
    await choose('Serviço', 'Modelo de AI')
    await waitFor(() => expect(saved()).toEqual(expect.objectContaining({ provider: 'ai' })))
  })

  it('follows the default model, and saves a specific one for translation', async () => {
    const client = await setupAi({ connections: [conn()], defaultModel: ref('big', 'Big Model') })
    client.aiListModels.mockImplementation(async (_id, source) => source === 'provider' ? MODELS : [{ ...MODELS[1], source: 'catalog' }])
    const picker = await screen.findByRole('combobox', { name: /^(?:Modelo|Modelos)$/ })
    expect(picker).toHaveTextContent('Igual ao padrão (Big Model)')
    expect(screen.queryByRole('button', { name: /^(?:Abrir configurações de IA|Abrir configurações de AI)$/ })).not.toBeInTheDocument()
    await userEvent.click(picker)
    await userEvent.click(await screen.findByRole('tab', { name: 'Predefinições' }))
    await userEvent.click(await screen.findByText('Small Model'))
    await waitFor(() => expect(client.aiSetTranslationModel).toHaveBeenCalledExactlyOnceWith(
      { connectionId: 'c1', modelId: 'small', name: 'Small Model', contextLength: null, outputLength: null }))
    await waitFor(() => expect(screen.getByRole('combobox', { name: /^(?:Modelo|Modelos)$/ })).toHaveTextContent('Small Model'))

    await userEvent.click(screen.getByRole('combobox', { name: /^(?:Modelo|Modelos)$/ }))
    await userEvent.click(await screen.findByText('Igual ao padrão (Big Model)'))
    await waitFor(() => expect(client.aiSetTranslationModel).toHaveBeenLastCalledWith(null))
    await waitFor(() => expect(screen.getByRole('combobox', { name: /^(?:Modelo|Modelos)$/ })).toHaveTextContent('Igual ao padrão (Big Model)'))
  })

  it('accepts a typed model id', async () => {
    const client = await setupAi({ connections: [conn()], defaultModel: ref('big', 'Big Model') })
    await userEvent.click(await screen.findByRole('combobox', { name: /^(?:Modelo|Modelos)$/ }))
    await userEvent.type(await screen.findByPlaceholderText('Pesquise ou digite um ID de modelo'), 'my-model')
    await userEvent.click(await screen.findByText('Usar “my-model”'))
    await waitFor(() => expect(client.aiSetTranslationModel).toHaveBeenCalledWith(expect.objectContaining({ connectionId: 'c1', modelId: 'my-model' })))
  })

  it('without a provider says so and opens the AI settings', async () => {
    const onNavigate = vi.fn()
    await setupAi({}, onNavigate)
    expect(await screen.findByText('Adicione um provedor e escolha um modelo nas configurações de AI')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: /^(?:Modelo|Modelos)$/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Testar' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^(?:Abrir configurações de IA|Abrir configurações de AI)$/ }))
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith('ai')
  })

  it('with providers but no model still asks for one', async () => {
    await setupAi({ connections: [conn()] })
    expect(await screen.findByText('Adicione um provedor e escolha um modelo nas configurações de AI')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: /^(?:Modelo|Modelos)$/ })).toHaveTextContent(/(?:Igual ao padrão|Seguir o modelo padrão)/)
    expect(screen.getByRole('button', { name: /^(?:Abrir configurações de IA|Abrir configurações de AI)$/ })).toBeInTheDocument()
  })

  it('hides the key, region and proxy rows but keeps the rest', async () => {
    await setupAi({ connections: [conn()], defaultModel: ref('big', 'Big Model') })
    await screen.findByRole('combobox', { name: /^(?:Modelo|Modelos)$/ })
    expect(screen.queryByLabelText('Chave')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Região')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Avançado/ })).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Traduzir para' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: /^(?:Tradução|Traduzir)$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Testar' })).toBeEnabled()
  })
})
