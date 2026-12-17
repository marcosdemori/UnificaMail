import { act, fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMockClient } from '@/lib/mock-client'
import { testClient } from '@/features/accounts/test-fixtures'
import { withTitleBar } from '@/test/title-bar'
import { Workbench } from '@/features/mail/workbench'
import { NOW_AI_PROMPT_DISMISSED_KEY } from '@/features/now/now-page'
import { StartupGate } from '@/features/startup/startup-gate'
import { UpdaterProvider } from '@/features/updater/updater-provider'
import { ONBOARDING_COMPLETED_KEY } from './onboarding-storage'

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

function renderWorkbench(client = createMockClient({ seed: 'empty' })) {
  render(
    <UpdaterProvider client={client}>
      {withTitleBar(<Workbench client={client} />)}
    </UpdaterProvider>,
  )
  return { client }
}

async function addManualAccountInline(email = 'first@example.com', name = 'Principal') {
  await userEvent.click(await screen.findByRole('radio', { name: /IMAP\/SMTP/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))
  for (const [label, value] of Object.entries({
    'Endereço de e-mail': email,
    'Host de IMAP': 'imap.example.com',
    'Host de SMTP': 'smtp.example.com',
    'Nome de usuário de login de IMAP': email,
    'Nome de usuário de login de SMTP': email,
    'Senha de entrada e saída': 'synthetic-secret',
  })) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  }
  await userEvent.click(screen.getByRole('button', { name: 'Avançar' }))
  const nameInput = await screen.findByLabelText('Nome da conta')
  await userEvent.clear(nameInput)
  await userEvent.type(nameInput, name)
  // Live left-pane preview updates as the user types the display name.
  expect(screen.getAllByText(name).length).toBeGreaterThan(0)
  await userEvent.click(screen.getByRole('button', { name: /^(?:Concluído|Concluir)$/ }))
}

describe('Welcome Island onboarding', () => {
  it('keeps the loading logo on screen without flashing the main workbench while initial accounts load', async () => {
    let resolveAccounts!: (accounts: []) => void
    const client = testClient()
    client.listAccounts.mockReturnValueOnce(new Promise((resolve) => { resolveAccounts = resolve }))
    render(
      <UpdaterProvider client={client}>
        {withTitleBar(<StartupGate client={client} />)}
      </UpdaterProvider>,
    )

    await waitFor(() => expect(client.getStartupStatus).toHaveBeenCalled())
    await waitFor(() => expect(client.listAccounts).toHaveBeenCalledTimes(1))
    expect(screen.getByRole('status', { name: 'Inicializando dados locais' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Navegação de caixas de correio' })).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Lista de mensagens' })).not.toBeInTheDocument()

    await act(async () => { resolveAccounts([]) })
    expect(await screen.findByRole('heading', { level: 1, name: 'Boas-vindas ao UnificaMail' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Navegação de caixas de correio' })).not.toBeInTheDocument()
  })

  it('supports empty seed with Now as the default startup view', async () => {
    const client = createMockClient({ seed: 'empty' })
    expect(await client.listAccounts()).toEqual([])
    expect((await client.getSettings()).settings.general.startupView).toBe('now')
  })

  it('walks through welcome -> inline account setup -> AI setup with consent & optional translation -> Now page', async () => {
    const client = createMockClient({ seed: 'empty' })
    const grantConsent = vi.spyOn(client, 'assistantGrantConsent')
    renderWorkbench(client)

    // Act 1: Welcome prologue
    expect(await screen.findByRole('heading', { level: 1, name: 'Boas-vindas ao UnificaMail' })).toBeInTheDocument()
    expect(screen.getByText('Armazenamento local')).toBeInTheDocument()
    expect(screen.getByText('Protegido pelo cofre do sistema')).toBeInTheDocument()
    expect(screen.getByText('Nativo de IA e opcional')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Começar' }))

    // Act 2: Inline AddAccountFlow (no modal dialog, live preview updates)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await addManualAccountInline('hello@example.com', 'Trabalho principal')

    // Act 3: Automatically advances to AI step without opening AccountsDialog, showing live sync pill
    expect(await screen.findByRole('heading', { level: 2, name: 'Desbloqueie toda a bancada de IA do UnificaMail' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Contas de e-mail' })).not.toBeInTheDocument()
    expect(screen.getByText(/hello@example\.com conectada/)).toBeInTheDocument()

    // Connect a built-in AI provider (preset collapses name & URL, exposes API key upfront)
    await userEvent.click(await screen.findByRole('option', { name: /OpenAI/ }))
    expect(screen.queryByLabelText('Nome')).not.toBeInTheDocument()
    await userEvent.type(await screen.findByLabelText('Chave de API'), 'sk-onboarding')
    await userEvent.click(screen.getByRole('button', { name: /^(?:Conexão|Conectar)$/ }))

    // Model selection + inline consent + unchecked-by-default AI translation checkbox
    const translateCheckbox = await screen.findByRole('checkbox', { name: 'Também usar este modelo para tradução de e-mails' })
    expect(translateCheckbox).not.toBeChecked()
    await userEvent.click(translateCheckbox)
    expect(translateCheckbox).toBeChecked()

    await userEvent.click(screen.getByRole('button', { name: 'Ativar IA e entrar no UnificaMail' }))
    await waitFor(() => expect(grantConsent).toHaveBeenCalledOnce())

    // Curtain-call finale echoes the connected mailbox and AI assistant and waits for user entry
    expect(await screen.findByRole('heading', { level: 1, name: 'Tudo pronto' })).toBeInTheDocument()
    expect(screen.getByText('hello@example.com conectada')).toBeInTheDocument()
    expect(screen.getByText('Assistente OpenAI pronto')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clique em qualquer lugar para entrar no UnificaMail' })).toBeInTheDocument()
    expect(localStorage.getItem(ONBOARDING_COMPLETED_KEY)).toBe('1')

    // Pressing Enter glides smoothly into the workbench on Now page
    await userEvent.keyboard('{Enter}')
    expect(await screen.findByRole('navigation', { name: 'Navegação de caixas de correio' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: 'Tudo pronto' })).not.toBeInTheDocument()
    const latest = await client.getSettings()
    expect(latest.settings.translation.provider).toBe('ai')
    expect(latest.settings.translation.consentedProvider).toBe('ai')
  }, 15000)

  it('allows skipping AI, shows mail-only finale with click-anywhere entry, Now prompt & Cmd/Ctrl+J quick setup', async () => {
    const client = createMockClient({ seed: 'empty' })
    renderWorkbench(client)

    await userEvent.click(await screen.findByRole('button', { name: 'Começar' }))
    await addManualAccountInline('skip@example.com', 'Dia a dia')
    await screen.findByRole('heading', { level: 2, name: 'Desbloqueie toda a bancada de IA do UnificaMail' })
    await userEvent.click(screen.getByRole('button', { name: 'Configurar depois, ir para e-mails' }))

    // Mail-only curtain-call finale waits for clicking anywhere on screen
    const finaleHeading = await screen.findByRole('heading', { level: 1, name: 'Tudo pronto' })
    expect(screen.getByText('skip@example.com conectada')).toBeInTheDocument()
    expect(screen.queryByText(/AssistentePronto/)).not.toBeInTheDocument()
    await userEvent.click(finaleHeading)

    // Lands on Now page with gentle dismissible AI prompt strip
    expect(await screen.findByText('Conecte um modelo de IA para perguntar sobre seus e-mails e receber resumos aqui')).toBeInTheDocument()

    // Cmd/Ctrl+J opens the quick AI setup dialog even when no model is configured yet
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', code: 'KeyJ', ctrlKey: true, bubbles: true })) })
    const quickDialog = await screen.findByRole('dialog', { name: 'Adicionar provedor' })
    expect(quickDialog).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Adicionar provedor' })).not.toBeInTheDocument())

    // Command palette offers "Conectar IA" while unconfigured (not "Perguntar à IA")
    await userEvent.click(screen.getByRole('button', { name: /^(?:Pesquisar e-mails|Buscar e-mails|Buscar mensagens)$/ }))
    const palette = await screen.findByRole('dialog')
    expect(within(palette).getByRole('option', { name: 'Conectar IA' })).toBeInTheDocument()
    expect(within(palette).queryByRole('option', { name: 'Perguntar à IA' })).not.toBeInTheDocument()
    await userEvent.keyboard('{Escape}')

    // Dismissing the Now prompt hides it and persists across visits
    await userEvent.click(screen.getByRole('button', { name: /^(?:Não perguntar novamente|Dispensar)$/ }))
    expect(screen.queryByText('Conecte um modelo de IA para perguntar sobre seus e-mails e receber resumos aqui')).not.toBeInTheDocument()
    expect(localStorage.getItem(NOW_AI_PROMPT_DISMISSED_KEY)).toBe('1')
  }, 15000)

  it('replays the welcome guide from Settings → About and lets existing users exit back to mail', async () => {
    const client = createMockClient()
    renderWorkbench(client)
    await screen.findByRole('list', { name: 'Lista de mensagens' })

    await userEvent.click(screen.getByRole('button', { name: /^(?:Configurações|Configurar)$/ }))
    const dialog = await screen.findByRole('dialog', { name: /^(?:Configurações|Configurar)$/ })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Sobre' }))
    await userEvent.click(await within(dialog).findByRole('button', { name: /Rever guia de boas-vindas/ }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Boas-vindas ao UnificaMail' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Começar' }))
    expect(await screen.findByText('2 caixas de correio conectadas')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Voltar aos e-mails' }))
    expect(await screen.findByRole('list', { name: 'Lista de mensagens' })).toBeInTheDocument()
  }, 15000)

  it('bypasses the curtain-call finale when prefers-reduced-motion is enabled', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    } as MediaQueryList))

    const client = createMockClient({ seed: 'empty' })
    renderWorkbench(client)

    await userEvent.click(await screen.findByRole('button', { name: 'Começar' }))
    await addManualAccountInline('calm@example.com', 'Silenciosa')
    await screen.findByRole('heading', { level: 2, name: 'Desbloqueie toda a bancada de IA do UnificaMail' })
    await userEvent.click(screen.getByRole('button', { name: 'Configurar depois, ir para e-mails' }))

    expect(await screen.findByRole('navigation', { name: 'Navegação de caixas de correio' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: 'Tudo pronto' })).not.toBeInTheDocument()
  }, 15000)
})
