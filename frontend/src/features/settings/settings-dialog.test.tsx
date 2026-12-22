import { DEFAULT_MAIL_SETTINGS } from '@/features/mail/mail-defaults'
import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import { DEFAULT_APPEARANCE } from '@/lib/appearance'
import { UnificaMailClientError } from '@/lib/unificamail-client'
import { SettingsDialog, type SettingsTarget } from './settings-dialog'
import { DEFAULT_BADGE, DEFAULT_NOTIFICATIONS } from '@/features/notifications/defaults'
import { DEFAULT_NOW } from '@/features/now/modules/defaults'
import { DEFAULT_LAYOUT } from '@/features/shell/layout-defaults'
import { UpdaterProvider } from '@/features/updater/updater-provider'

function renderDialog(client = testClient(), target: SettingsTarget = { section: 'appearance' }) {
  const onClose = vi.fn()
  render(<SettingsDialog client={client} target={target} onClose={onClose} />)
  return { client, onClose, dialog: screen.getByRole('dialog', { name: /^(?:Configurações|Configurar)$/ }) }
}

afterEach(() => {
  localStorage.clear()
  document.documentElement.classList.remove('dark')
})

describe('settings dialog', () => {
  it('offers all remote image policies on the security page and saves only that section', async () => {
    const { client, dialog } = renderDialog(testClient(), { section: 'security' })
    const select = await within(dialog).findByRole('combobox', { name: 'Imagens remotas nas mensagens' })
    expect(select).toHaveTextContent('Perguntar sempre')
    await userEvent.click(select)
    expect(await screen.findByRole('option', { name: 'Carregar automaticamente' })).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('option', { name: 'Nunca carregar' }))
    await waitFor(() => expect(select).toHaveTextContent('Nunca carregar'))
    expect(client.updateSettings).toHaveBeenCalledWith({ security: { remoteImages: 'never', senderAvatars: false, trustedImageSenders: [], trustedImageDomains: [] } })
  })

  it('shows what the assistant may do and the custom instructions on the AI page', async () => {
    const client = testClient()
    client.aiState.mockResolvedValue({ connections: [], defaultModel: null, translationModel: null, route: { kind: 'direct' }, proxyPasswordSet: false })
    const { dialog } = renderDialog(client, { section: 'ai' })
    for (const name of ['Organizar e-mails', 'Rascunhos feitos por AI', 'Enviar e-mails']) expect(await within(dialog).findByRole('combobox', { name })).toBeInTheDocument()
    expect(within(dialog).getByRole('textbox', { name: 'Instruções personalizadas' })).toBeInTheDocument()
  })

  it('keeps sender avatar lookups off until the avatar switch is turned on', async () => {
    const { client } = renderDialog(testClient(), { section: 'security' })
    const toggle = await screen.findByRole('switch', { name: 'Mostrar avatares dos remetentes' })
    expect(toggle).not.toBeChecked()
    await userEvent.click(toggle)
    expect(client.updateSettings).toHaveBeenLastCalledWith({ security: { remoteImages: 'ask', senderAvatars: true, trustedImageSenders: [], trustedImageDomains: [] } })
  })

  it('adds, validates, and removes trusted remote-image senders and domains on the security page', async () => {
    const { client, dialog } = renderDialog(testClient(), { section: 'security' })
    const input = await within(dialog).findByRole('textbox', { name: 'Adicionar remetente ou domínio confiável' })
    const addButton = within(dialog).getByRole('button', { name: 'Adicionar' })

    // Invalid input shows validation feedback and does not save.
    await userEvent.type(input, 'not valid')
    await userEvent.click(addButton)
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Digite um endereço de e-mail completo (como nome@exemplo.com) ou um domínio válido (como @exemplo.com).')
    expect(client.updateSettings).not.toHaveBeenCalled()

    // Adding a sender persists trustedImageSenders.
    await userEvent.clear(input)
    await userEvent.type(input, 'Alice@Example.com')
    await userEvent.click(addButton)
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      security: { remoteImages: 'ask', senderAvatars: false, trustedImageSenders: ['alice@example.com'], trustedImageDomains: [] },
    }))
    expect(await within(dialog).findByText('alice@example.com')).toBeInTheDocument()

    // Adding a domain strips leading @ and persists trustedImageDomains.
    await userEvent.type(input, '@News.Example.org')
    await userEvent.click(addButton)
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      security: { remoteImages: 'ask', senderAvatars: false, trustedImageSenders: ['alice@example.com'], trustedImageDomains: ['news.example.org'] },
    }))
    expect(await within(dialog).findByText('@news.example.org')).toBeInTheDocument()

    // Removing entries updates settings cleanly.
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remover @news.example.org' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      security: { remoteImages: 'ask', senderAvatars: false, trustedImageSenders: ['alice@example.com'], trustedImageDomains: [] },
    }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remover alice@example.com' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      security: { remoteImages: 'ask', senderAvatars: false, trustedImageSenders: [], trustedImageDomains: [] },
    }))
  })

  it('clears the image cache on request and reports the result', async () => {
    const { client } = renderDialog(testClient(), { section: 'security' })
    await userEvent.click(await screen.findByRole('button', { name: 'Limpar cache' }))
    expect(client.clearImageCache).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Limpo')).toBeInTheDocument()
  })

  it('says so when the image cache could not be cleared', async () => {
    const client = testClient()
    client.clearImageCache.mockRejectedValue(new Error('io'))
    renderDialog(client, { section: 'security' })
    await userEvent.click(await screen.findByRole('button', { name: 'Limpar cache' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível limpar o cache')
  })

  it('shows a visible title and keeps navigation on narrow windows', () => {
    const { dialog } = renderDialog()
    expect(within(dialog).getByRole('heading', { name: /^(?:Configurações|Configurar)$/ })).toBeVisible()
    for (const name of ['Aparência', 'Recebimento', 'Envio', 'Aprimoramentos', 'Tradução', 'Regras', 'Etiquetas', 'Armazenamento local', 'Armazenamento offline', 'Privacidade e segurança', 'Sobre']) expect(within(dialog).getByRole('button', { name })).toBeInTheDocument()
    const mailGroup = within(dialog).getByTestId('settings-nav-group-mail')
    const mailNavLabels = within(mailGroup).getAllByRole('button').map((button) => button.textContent)
    expect(mailNavLabels).toEqual(['Recebimento', 'Envio', 'Aprimoramentos', 'Tradução', 'Regras', 'Etiquetas', 'Armazenamento local', 'Armazenamento offline', 'Privacidade e segurança', 'Criptografia de e-mail'])
    // Signatures live on the Compose page, and About is the entry at the foot of the navigation.
    expect(within(dialog).queryByRole('button', { name: /^(?:Assinatura|Assinar|Assinaturas)$/ })).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Segurança' })).not.toBeInTheDocument()
    const nav = within(dialog).getByRole('navigation', { name: /^(?:Configurações|Configurar)$/ })
    expect(within(nav).queryByRole('button', { name: 'Sobre' })).not.toBeInTheDocument()
  })

  it('opens About from the UnificaMail name and version at the foot of the navigation', async () => {
    const client = testClient()
    render(<UpdaterProvider client={client}><SettingsDialog client={client} target={{ section: 'general' }} onClose={() => undefined} /></UpdaterProvider>)
    const dialog = screen.getByRole('dialog', { name: /^(?:Configurações|Configurar)$/ })
    const about = within(dialog).getByRole('button', { name: 'Sobre' })
    expect(about).toHaveTextContent('UnificaMail')
    expect(about).not.toHaveAttribute('aria-current')
    await userEvent.click(about)
    expect(within(dialog).getByRole('heading', { name: 'Sobre' })).toBeInTheDocument()
    expect(about).toHaveAttribute('aria-current', 'page')
  })

  it('shows the signatures below the sending settings on the Envio page', async () => {
    const { dialog } = renderDialog(testClient(), { section: 'compose' })
    expect(await within(dialog).findByText('Minhas assinaturas')).toBeInTheDocument()
    expect(within(dialog).getByRole('radiogroup', { name: 'Abrir editor em' })).toBeInTheDocument()
  })

  it('starts on the page chosen under "Abrir ao iniciar" with a segmented control', async () => {
    const { client } = renderDialog(testClient(), { section: 'general' })
    const group = await screen.findByRole('radiogroup', { name: 'Abrir na inicialização' })
    await waitFor(() => expect(within(group).getByRole('radio', { name: 'Caixa de entrada' })).toBeChecked())
    await waitFor(() => expect(within(group).getByRole('radio', { name: 'Agora' })).not.toHaveAttribute('aria-disabled', 'true'))
    await userEvent.click(within(group).getByRole('radio', { name: 'Agora' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({ general: expect.objectContaining({ startupView: 'now' }) }))
  })

  it('saves the compose window choice with a segmented control', async () => {
    const { client } = renderDialog(testClient(), { section: 'compose' })
    const group = await screen.findByRole('radiogroup', { name: 'Abrir editor em' })
    expect(within(group).getByRole('radio', { name: 'Nova janela' })).toBeChecked()
    await userEvent.click(within(group).getByRole('radio', { name: 'Painel de leitura' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({ compose: { defaultAccountId: '', undoSendSeconds: 0, openMode: 'inline', autoSaveContacts: false, autoSaveContactsPromptDismissed: false } }))
  })

  it('places verification-code cleanup on the mail enhancements page in the mail group', async () => {
    const { dialog } = renderDialog(testClient(), { section: 'general' })
    expect(within(dialog).queryByRole('switch', { name: 'Mover e-mail para a Lixeira após copiar um código' })).not.toBeInTheDocument()
    const mailGroup = within(dialog).getByTestId('settings-nav-group-mail')
    await userEvent.click(within(mailGroup).getByRole('button', { name: 'Aprimoramentos' }))
    expect(within(dialog).getByRole('heading', { name: 'Aprimoramentos' })).toBeInTheDocument()
    expect(await within(dialog).findByRole('switch', { name: 'Mover e-mail para a Lixeira após copiar um código' })).not.toBeChecked()
  })

  it('has an Envio section with the default sender account and the undo window', async () => {
    const rows = [exampleAccount(), exampleAccount({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', displayName: 'Pessoal', emailAddress: 'me@example.com' })]
    const client = testClient(rows)
    client.listFolders.mockResolvedValue([])
    const { dialog } = renderDialog(client, { section: 'compose' })
    expect(within(dialog).getByRole('button', { name: 'Envio' })).toBeInTheDocument()

    const sender = await within(dialog).findByRole('combobox', { name: /^(?:Remetente padrão|Conta de envio padrão)$/ })
    expect(sender).toHaveTextContent('Automático')
    await userEvent.click(sender)
    await userEvent.click(await screen.findByRole('option', { name: /Pessoal/ }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({ compose: { defaultAccountId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', undoSendSeconds: 0, openMode: 'window', autoSaveContacts: false, autoSaveContactsPromptDismissed: false } }))

    await userEvent.click(sender)
    await userEvent.click(await screen.findByRole('option', { name: 'Automático' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({ compose: { defaultAccountId: '', undoSendSeconds: 0, openMode: 'window', autoSaveContacts: false, autoSaveContactsPromptDismissed: false } }))

    const undo = within(dialog).getByRole('combobox', { name: 'Desfazer envio' })
    expect(undo).toHaveTextContent('Desativado (enviar imediatamente)')
    await userEvent.click(undo)
    for (const name of ['5 segundos', '10 segundos', '20 segundos', '30 segundos']) expect(await screen.findByRole('option', { name })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('option', { name: '20 segundos' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({ compose: { defaultAccountId: '', undoSendSeconds: 20, openMode: 'window', autoSaveContacts: false, autoSaveContactsPromptDismissed: false } }))
    await waitFor(() => expect(undo).toHaveTextContent('20 segundos'))
  })

  it('rolls the undo choice back when the core refuses it', async () => {
    const client = testClient()
    client.updateSettings.mockRejectedValue(new UnificaMailClientError({ code: 'validation', field: 'compose.undoSendSeconds', message: 'Tempo de desfazer não suportado.' }))
    renderDialog(client, { section: 'compose' })
    const undo = await screen.findByRole('combobox', { name: 'Desfazer envio' })
    await userEvent.click(undo)
    await userEvent.click(await screen.findByRole('option', { name: '10 segundos' }))
    expect(await screen.findByText('Não foi possível salvar as configurações')).toBeInTheDocument()
    await waitFor(() => expect(undo).toHaveTextContent('Desativado (enviar imediatamente)'))
  })

  it('saves appearance choices through the client', async () => {
    const client = testClient()
    renderDialog(client, { section: 'appearance' })
    await userEvent.click(await screen.findByRole('radio', { name: 'Escuro' }))
    expect(client.updateSettings).toHaveBeenLastCalledWith({ appearance: { ...DEFAULT_APPEARANCE, theme: 'dark' } })
    expect(await screen.findByRole('radio', { name: 'Escuro' })).toBeChecked()

    await userEvent.click(screen.getByRole('radio', { name: 'Roxo' }))
    expect(client.updateSettings).toHaveBeenLastCalledWith({ appearance: expect.objectContaining({ theme: 'dark', accentColor: '#7c3aed' }) })
  })

  it('picks an installed family and clears back to the default', async () => {
    const client = testClient()
    renderDialog(client, { section: 'appearance' })
    await userEvent.click(await screen.findByRole('button', { name: 'Fonte da interface' }))
    await userEvent.type(await screen.findByPlaceholderText('Pesquisar fontes'), 'Noto Serif SC')
    await userEvent.click(await screen.findByRole('option', { name: 'Noto Serif SC' }))
    expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, interfaceFont: 'Noto Serif SC' },
    })
    expect(await screen.findByRole('button', { name: 'Fonte da interface' })).toHaveTextContent('Noto Serif SC')

    await userEvent.click(await screen.findByRole('button', { name: 'Fonte da interface' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Fonte padrão' }))
    expect(client.updateSettings).toHaveBeenLastCalledWith({ appearance: DEFAULT_APPEARANCE })
  })

  it('accepts a font list typed into the picker when the family is not installed', async () => {
    const client = testClient()
    renderDialog(client, { section: 'appearance' })
    await userEvent.click(await screen.findByRole('button', { name: 'Fonte da interface' }))
    await userEvent.type(await screen.findByPlaceholderText('Pesquisar fontes'), 'Missing Font, Georgia')
    await userEvent.click(await screen.findByRole('option', { name: /Missing Font, Georgia/ }))
    expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, interfaceFont: 'Missing Font, Georgia' },
    })
  })

  it('falls back to a name field when the host cannot list installed fonts', async () => {
    const client = testClient()
    client.listSystemFonts.mockRejectedValue(new Error('unavailable'))
    renderDialog(client, { section: 'appearance' })
    const input = await screen.findByLabelText('Fonte da interface')
    expect(input.tagName).toBe('INPUT')
    await userEvent.type(input, 'Georgia{Enter}')
    expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, interfaceFont: 'Georgia' },
    })
  })

  it('saves the mail body font separately from the interface font', async () => {
    const client = testClient()
    renderDialog(client, { section: 'appearance' })
    await userEvent.click(await screen.findByRole('button', { name: 'Fonte da mensagem' }))
    await userEvent.type(await screen.findByPlaceholderText('Pesquisar fontes'), 'Georgia')
    await userEvent.click(await screen.findByRole('option', { name: 'Georgia' }))
    expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, mailFont: 'Georgia' },
    })
  })

  it('steps interface and mail font sizes independently within their bounds and resets each', async () => {
    const client = testClient()
    renderDialog(client, { section: 'appearance' })

    const uiSpin = await screen.findByRole('spinbutton', { name: 'Tamanho da fonte da interface' })
    const mailSpin = screen.getByRole('spinbutton', { name: 'Tamanho da fonte da mensagem' })
    expect(uiSpin).toHaveAttribute('aria-valuenow', '16')
    expect(mailSpin).toHaveAttribute('aria-valuenow', '14')
    expect(screen.getByRole('button', { name: 'Redefinir tamanho da fonte da interface' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Redefinir tamanho da fonte da mensagem' })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: 'Aumentar Tamanho da fonte da interface' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, interfaceFontSize: 17, mailFontSize: 14 },
    }))
    expect(screen.getByRole('spinbutton', { name: 'Tamanho da fonte da interface' })).toHaveAttribute('aria-valuenow', '17')
    expect(screen.getByRole('spinbutton', { name: 'Tamanho da fonte da mensagem' })).toHaveAttribute('aria-valuenow', '14')

    // Keyboard End jumps straight to the 20px ceiling and disables the + button.
    const activeUiSpin = screen.getByRole('spinbutton', { name: 'Tamanho da fonte da interface' })
    activeUiSpin.focus()
    await userEvent.keyboard('{End}')
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, interfaceFontSize: 20, mailFontSize: 14 },
    }))
    expect(screen.getByRole('button', { name: 'Aumentar Tamanho da fonte da interface' })).toBeDisabled()

    // Adjust mail font size independently down to its 12px floor.
    const activeMailSpin = screen.getByRole('spinbutton', { name: 'Tamanho da fonte da mensagem' })
    activeMailSpin.focus()
    await userEvent.keyboard('{Home}')
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, interfaceFontSize: 20, mailFontSize: 12 },
    }))
    expect(screen.getByRole('button', { name: 'Diminuir Tamanho da fonte da mensagem' })).toBeDisabled()

    // Reset buttons restore each default independently.
    await userEvent.click(screen.getByRole('button', { name: 'Redefinir tamanho da fonte da interface' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, interfaceFontSize: 16, mailFontSize: 12 },
    }))
    await userEvent.click(screen.getByRole('button', { name: 'Redefinir tamanho da fonte da mensagem' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: DEFAULT_APPEARANCE,
    }))
  })

  it('saves the mail body dark mode choice', async () => {
    const client = testClient()
    renderDialog(client, { section: 'appearance' })
    const group = await screen.findByRole('radiogroup', { name: 'Mensagens no modo escuro' })
    await userEvent.click(within(group).getByRole('radio', { name: 'Usar sempre branco' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, mailTheme: 'light' },
    }))
  })

  it('offers list density options, default by default', async () => {
    const client = testClient()
    renderDialog(client, { section: 'appearance' })
    const group = await screen.findByRole('radiogroup', { name: 'Densidade da lista' })
    expect(within(group).getByRole('radio', { name: 'Padrão' })).toBeChecked()
    for (const name of ['Compacta', 'Confortável']) expect(within(group).getByRole('radio', { name })).toBeInTheDocument()
    await userEvent.click(within(group).getByRole('radio', { name: 'Compacta' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, listDensity: 'compact' },
    }))
  })

  it('offers optional list dividers, off by default, and updates the live preview', async () => {
    const client = testClient()
    renderDialog(client, { section: 'appearance' })
    const toggle = await screen.findByRole('switch', { name: 'Mostrar divisórias' })
    expect(toggle).not.toBeChecked()
    expect(document.querySelectorAll('[data-slot="mail-list-divider"]')).toHaveLength(0)

    await userEvent.click(toggle)
    await waitFor(() => expect(toggle).toBeChecked())
    expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, listDividers: true },
    })
    const dividers = document.querySelectorAll('[data-slot="mail-list-divider"]')
    expect(dividers).toHaveLength(2)
    expect(dividers[0]).toHaveAttribute('data-hidden')
    expect(dividers[1]).not.toHaveAttribute('data-hidden')
  })

  it('offers list preview lines, one by default', async () => {
    const client = testClient()
    renderDialog(client, { section: 'appearance' })
    const group = await screen.findByRole('radiogroup', { name: 'Linhas de prévia da mensagem' })
    expect(within(group).getByRole('radio', { name: '1 linha' })).toBeChecked()
    for (const name of ['Nenhuma', '2 linhas', '3 linhas']) expect(within(group).getByRole('radio', { name })).toBeInTheDocument()
    await userEvent.click(within(group).getByRole('radio', { name: '3 linhas' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, previewLines: 'three' },
    }))
  })

  it('offers conversation order with the newest at the bottom by default', async () => {
    const client = testClient()
    renderDialog(client, { section: 'receiving' })
    const group = await screen.findByRole('radiogroup', { name: 'Ordem das mensagens na conversa' })
    await waitFor(() => expect(within(group).getByRole('radio', { name: /^(?:Mais recentes no final|Mais recentes na parte inferior)$/ })).toBeChecked())
    await userEvent.click(within(group).getByRole('radio', { name: 'Mais recentes no topo' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, threadOrder: 'newestFirst' },
    }))
  })

  it('enables date grouping with Monday by default and remembers a different week start when disabled', async () => {
    const { client } = renderDialog()
    const toggle = await screen.findByRole('switch', { name: 'Agrupar por data' })
    const weekStart = screen.getByRole('combobox', { name: 'Primeiro dia da semana' })
    expect(toggle).toBeChecked()
    expect(weekStart).toHaveTextContent('Segunda-feira')

    await userEvent.click(weekStart)
    expect(await screen.findAllByRole('option')).toHaveLength(7)
    await userEvent.click(screen.getByRole('option', { name: 'Domingo' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, weekStartsOn: 'sunday' },
    }))
    await userEvent.click(toggle)
    await waitFor(() => expect(weekStart).toBeDisabled())
    expect(weekStart).toHaveTextContent('Domingo')
    expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, weekStartsOn: 'sunday', groupByDate: false },
    })
  })

  it('starts with split view and patches only the reading mode', async () => {
    const { client } = renderDialog()
    const layout = await screen.findByRole('radiogroup', { name: 'Layout de e-mail' })
    expect(within(layout).getByRole('radio', { name: 'Visualização dividida' })).toBeChecked()
    await userEvent.click(within(layout).getByRole('radio', { name: 'Painel único' }))
    await waitFor(() => expect(within(layout).getByRole('radio', { name: 'Painel único' })).toBeChecked())
    expect(client.updateSettings).toHaveBeenLastCalledWith({ layout: { readingMode: 'single' } })
  })

  it('restores the previous reading mode if the save fails', async () => {
    const client = testClient()
    client.updateSettings.mockRejectedValue(new Error('io'))
    renderDialog(client)
    const layout = await screen.findByRole('radiogroup', { name: 'Layout de e-mail' })
    await userEvent.click(within(layout).getByRole('radio', { name: 'Painel único' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível salvar as configurações')
    expect(within(layout).getByRole('radio', { name: 'Visualização dividida' })).toBeChecked()
  })

  it('keeps a rejected font list in the field with an error', async () => {
    const client = testClient()
    vi.mocked(client.updateSettings).mockRejectedValue(
      new UnificaMailClientError({ code: 'validation', message: 'Entrada inválida.', field: 'appearance.interfaceFont' }),
    )
    renderDialog(client, { section: 'appearance' })
    await userEvent.click(await screen.findByRole('button', { name: 'Fonte da interface' }))
    await userEvent.type(await screen.findByPlaceholderText('Pesquisar fontes'), 'Bad;Font')
    await userEvent.click(await screen.findByRole('option', { name: /Bad;Font/ }))
    expect(await screen.findByText(/Os nomes das fontes contêm caracteres não suportados/)).toBeInTheDocument()
    const input = screen.getByLabelText('Fonte da interface')
    expect(input).toHaveValue('Bad;Font')
    expect(input).toHaveAttribute('aria-invalid', 'true')
  })

  it('explains a settings file that had to be moved aside', async () => {
    const client = testClient()
    vi.mocked(client.getSettings).mockResolvedValue({ effectiveLocale: 'pt-BR', revision: 0, settings: { profiles: { profiles: [], activeProfileId: null, shortcutSlots: [] }, general: { language: 'pt-BR', autoUpdate: true, updateSource: 'github', closeBehavior: 'ask', releaseUiInBackground: false, showMenuBarIcon: false, hideDockInBackground: false, silentStart: false, singleKeyShortcuts: true, startupView: 'inbox', downloadDirectory: null, askDownloadLocation: true }, network: { route: { kind: 'system' } }, mail: DEFAULT_MAIL_SETTINGS, appearance: DEFAULT_APPEARANCE, security: { remoteImages: 'ask', senderAvatars: false }, layout: DEFAULT_LAYOUT, notifications: DEFAULT_NOTIFICATIONS, badge: DEFAULT_BADGE, now: DEFAULT_NOW, compose: { defaultAccountId: '', undoSendSeconds: 0, openMode: 'window' }, mcp: { enabled: false, allowTrash: false }, assistant: { enabled: true, model: null, consented: null, excludedAccounts: [], organize: 'direct' as const, aiDrafts: 'direct' as const, send: 'confirm' as const, instructions: '', saveHistory: true, readHtml: false, summary: { auto: false, senders: [], style: 'brief' as const, language: { mode: 'interface' as const }, collapsed: false }, actionItems: { autoExtract: false, promptDismissed: false } }, translation: { provider: null, microsoftRegion: '', route: { kind: 'direct' }, targetLanguage: 'auto', suggest: true, neverSuggest: [], alwaysTranslate: [], includeQuotes: false, comparisonLayout: 'inline', comparisonStyle: 'quote', consentedProvider: null, consentedAi: null } }, stored: false, recovered: true })
    renderDialog(client, { section: 'appearance' })
    expect(await screen.findByText(/settings\.json\.bak/)).toBeInTheDocument()
  })

  it('lets the user configure the global default history sync window', async () => {
    const client = testClient()
    renderDialog(client, { section: 'receiving' })
    const select = await screen.findByRole('combobox', { name: 'Intervalo de sincronização da lista de e-mails' })
    expect(select).toHaveTextContent('Últimos 30 dias')
    await userEvent.click(select)
    await userEvent.click(await screen.findByRole('option', { name: 'Últimos 90 dias' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      mail: { ...DEFAULT_MAIL_SETTINGS, syncWindow: 'days90' },
    }))
  })
})
