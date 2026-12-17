import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { testClient } from '@/features/accounts/test-fixtures'
import { LifecycleContext } from '@/features/lifecycle/lifecycle-context'
import type { LifecycleClient, LifecycleSnapshot } from '@/features/lifecycle/lifecycle-client'
import { GeneralPane } from './general-pane'

// jsdom has no Tauri webview; each test says which shell it wants to present.
const hostSupports = vi.hoisted(() => vi.fn((): boolean => true))
vi.mock('@/lib/host', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/host')>()), supports: hostSupports }))

function show(patch: Partial<LifecycleSnapshot> = {}, desktop = true) {
  hostSupports.mockImplementation(() => desktop)
  const client = testClient()
  const lifecycle: LifecycleClient = {
    getSnapshot: vi.fn(), onSnapshot: vi.fn(), resolveClose: vi.fn(),
    quit: vi.fn().mockResolvedValue(undefined), cancelQuit: vi.fn(), confirmQuit: vi.fn(),
    confirmBackgroundRelease: vi.fn(), cancelBackgroundRelease: vi.fn(),
    onDesktopAction: vi.fn(), setDesktopReady: vi.fn(),
  }
  const snapshot: LifecycleSnapshot = { revision: 0, platform: 'windows', backgroundAvailable: true, badgeAvailable: true, trayFlashAvailable: true, closeRequestId: null, releaseRequestId: null, quitRequestId: null, quitting: false, quitTimedOut: false, ...patch }
  render(<LifecycleContext.Provider value={{ client: lifecycle, snapshot }}><GeneralPane client={client} /></LifecycleContext.Provider>)
  return { client, lifecycle }
}

describe('general window behavior settings', () => {
  it('defaults to asking and saves a close preference while preserving other general settings', async () => {
    const { client, lifecycle } = show()
    const select = await screen.findByRole('combobox', { name: 'Ao fechar a janela principal' })
    await waitFor(() => expect(select).not.toBeDisabled())
    expect(select).toHaveTextContent('Perguntar sempre')
    await userEvent.click(select)
    await userEvent.click(await screen.findByRole('option', { name: 'Minimizar para a bandeja do sistema' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({ general: { language: 'pt-BR', autoUpdate: true, updateSource: 'github', closeBehavior: 'background', releaseUiInBackground: false, showMenuBarIcon: true, hideDockInBackground: false, silentStart: false, singleKeyShortcuts: true, startupView: 'inbox', downloadDirectory: null, askDownloadLocation: true } }))
    expect(lifecycle.resolveClose).not.toHaveBeenCalled()
    expect(lifecycle.quit).not.toHaveBeenCalled()
    await waitFor(() => expect(select).not.toBeDisabled())
    await userEvent.click(select)
    await userEvent.click(await screen.findByRole('option', { name: 'Perguntar sempre' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({ general: { language: 'pt-BR', autoUpdate: true, updateSource: 'github', closeBehavior: 'ask', releaseUiInBackground: false, showMenuBarIcon: true, hideDockInBackground: false, silentStart: false, singleKeyShortcuts: true, startupView: 'inbox', downloadDirectory: null, askDownloadLocation: true } }))
  })

  it('saves which page opens at startup', async () => {
    const { client } = show()
    const group = await screen.findByRole('radiogroup', { name: 'Abrir na inicialização' })
    const inbox = within(group).getByRole('radio', { name: 'Caixa de entrada' })
    await waitFor(() => expect(inbox).not.toBeDisabled())
    expect(inbox).toBeChecked()
    await userEvent.click(within(group).getByRole('radio', { name: 'Agora' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({ general: { language: 'pt-BR', autoUpdate: true, updateSource: 'github', closeBehavior: 'ask', releaseUiInBackground: false, showMenuBarIcon: true, hideDockInBackground: false, silentStart: false, singleKeyShortcuts: true, startupView: 'now', downloadDirectory: null, askDownloadLocation: true } }))
  })

  it('toggles releasing UI memory in background and disables it when background is unavailable', async () => {
    const { client } = show()
    const toggle = await screen.findByRole('switch', { name: 'Economia de energia em segundo plano' })
    await waitFor(() => expect(toggle).not.toBeDisabled())
    expect(toggle).not.toBeChecked()
    await userEvent.click(toggle)
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({ general: { language: 'pt-BR', autoUpdate: true, updateSource: 'github', closeBehavior: 'ask', releaseUiInBackground: true, showMenuBarIcon: true, hideDockInBackground: false, silentStart: false, singleKeyShortcuts: true, startupView: 'inbox', downloadDirectory: null, askDownloadLocation: true } }))
  })

  it('disables background hiding when Linux has no available tray', async () => {
    show({ platform: 'linux', backgroundAvailable: false })
    const select = await screen.findByRole('combobox', { name: 'Ao fechar a janela principal' })
    await waitFor(() => expect(select).not.toBeDisabled())
    expect(screen.getByText(/A bandeja do sistema está indisponível no momento/)).toBeInTheDocument()
    await userEvent.click(select)
    expect(await screen.findByRole('option', { name: 'Minimizar para a bandeja do sistema' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('option', { name: 'Sair do aplicativo' })).not.toHaveAttribute('aria-disabled', 'true')
  })

  it('offers a separate macOS menu bar preference without requiring it for background activity', async () => {
    const { client } = show({ platform: 'macos' })
    const toggle = await screen.findByRole('switch', { name: 'Mostrar o UnificaMail na barra de menus' })
    await waitFor(() => expect(toggle).not.toBeDisabled())
    expect(toggle).toBeChecked()
    const hideDock = screen.getByRole('switch', { name: 'Ocultar do Dock enquanto estiver em segundo plano' })
    expect(hideDock).not.toBeChecked()
    await userEvent.click(hideDock)
    await waitFor(() => expect(hideDock).toBeChecked())
    await userEvent.click(toggle)
    await waitFor(() => expect(hideDock).toHaveAttribute('aria-disabled', 'true'))
    expect(hideDock).not.toBeChecked()
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({ general: { language: 'pt-BR', autoUpdate: true, updateSource: 'github', closeBehavior: 'ask', releaseUiInBackground: false, showMenuBarIcon: false, hideDockInBackground: false, silentStart: false, singleKeyShortcuts: true, startupView: 'inbox', downloadDirectory: null, askDownloadLocation: true } }))
    const select = screen.getByRole('combobox', { name: 'Ao fechar a janela principal' })
    await waitFor(() => expect(select).not.toBeDisabled())
    await userEvent.click(select)
    expect(await screen.findByRole('option', { name: 'Fechar janela e manter em execução' })).toBeInTheDocument()
  })

  it('offers explicit quit even without a tray and bypasses the close choice', async () => {
    const { lifecycle } = show({ platform: 'linux', backgroundAvailable: false })
    await userEvent.click(await screen.findByRole('button', { name: 'Sair do UnificaMail' }))
    expect(lifecycle.quit).toHaveBeenCalledOnce()
    expect(lifecycle.resolveClose).not.toHaveBeenCalled()
    expect(screen.queryByRole('switch', { name: 'Mostrar o UnificaMail na barra de menus' })).not.toBeInTheDocument()
  })

  it('keeps sibling controls enabled while a general setting save is in flight', async () => {
    const { client } = show({ platform: 'macos' })
    const releaseSwitch = await screen.findByRole('switch', { name: 'Economia de energia em segundo plano' })
    const menuBarSwitch = screen.getByRole('switch', { name: 'Mostrar o UnificaMail na barra de menus' })
    const languageSelect = screen.getByRole('combobox', { name: 'Idioma' })
    await waitFor(() => expect(releaseSwitch).not.toHaveAttribute('aria-disabled', 'true'))

    const originalUpdate = client.updateSettings.getMockImplementation()!
    let releaseSave!: () => void
    client.updateSettings.mockImplementationOnce(async (patch) => {
      await new Promise<void>((resolve) => { releaseSave = resolve })
      return originalUpdate(patch)
    })

    await userEvent.click(releaseSwitch)
    await waitFor(() => expect(client.updateSettings).toHaveBeenCalledTimes(1))
    expect(menuBarSwitch).not.toHaveAttribute('aria-disabled', 'true')
    expect(languageSelect).not.toBeDisabled()
    expect(releaseSwitch).not.toHaveAttribute('aria-disabled', 'true')

    releaseSave()
    await waitFor(() => expect(releaseSwitch).toBeChecked())
  })

  it('hides the autostart group on a browser host', async () => {
    show({}, false)
    await screen.findByRole('combobox', { name: 'Idioma' })
    expect(screen.queryByRole('switch', { name: 'Iniciar ao fazer login' })).not.toBeInTheDocument()
    expect(screen.getByText('Comportamento da janela')).toBeInTheDocument()
  })
})
