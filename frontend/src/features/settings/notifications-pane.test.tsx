import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import { DEFAULT_BADGE, DEFAULT_NOTIFICATIONS } from '@/features/notifications/defaults'
import { LifecycleContext } from '@/features/lifecycle/lifecycle-context'
import type { LifecycleClient, LifecycleSnapshot } from '@/features/lifecycle/lifecycle-client'
import { SettingsDialog } from './settings-dialog'

// jsdom has no Tauri webview; each test says which shell it wants to present.
const hostSupports = vi.hoisted(() => vi.fn((): boolean => true))
vi.mock('@/lib/host', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/host')>()), supports: hostSupports }))

const work = exampleAccount()
const home = exampleAccount({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', displayName: 'Pessoal', emailAddress: 'lin@x.io' })

function renderPane(client = testClient([work, home]), host?: Partial<LifecycleSnapshot>) {
  client.listFolders.mockResolvedValue([])
  const dialog = <SettingsDialog client={client} target={{ section: 'notifications' }} onClose={() => undefined} />
  if (host === undefined) render(dialog)
  else {
    const lifecycle: LifecycleClient = {
      getSnapshot: vi.fn(), onSnapshot: vi.fn(), resolveClose: vi.fn(), quit: vi.fn(), cancelQuit: vi.fn(),
      confirmQuit: vi.fn(), confirmBackgroundRelease: vi.fn(), cancelBackgroundRelease: vi.fn(), onDesktopAction: vi.fn(), setDesktopReady: vi.fn(),
    }
    const snapshot: LifecycleSnapshot = { revision: 0, platform: 'windows', backgroundAvailable: true, badgeAvailable: true, trayFlashAvailable: true, closeRequestId: null, releaseRequestId: null, quitRequestId: null, quitting: false, quitTimedOut: false, ...host }
    render(<LifecycleContext.Provider value={{ client: lifecycle, snapshot }}>{dialog}</LifecycleContext.Provider>)
  }
  return { client, dialog: screen.getByRole('dialog', { name: /^(?:Configurações|Configurar)$/ }) }
}

const lastNotifications = (client: ReturnType<typeof testClient>) =>
  client.updateSettings.mock.lastCall?.[0].notifications
const lastBadge = (client: ReturnType<typeof testClient>) =>
  client.updateSettings.mock.lastCall?.[0].badge

describe('notification settings', () => {
  it('lists account notification controls in the saved display order', async () => {
    const client = testClient([work, home])
    await client.updateSettings({ layout: { accountOrder: [home.id, work.id] } })
    const { dialog } = renderPane(client)
    const group = await within(dialog).findByRole('group', { name: 'Por conta' })
    const homeControl = await within(group).findByRole('switch', { name: home.displayName })
    const workControl = within(group).getByRole('switch', { name: work.displayName })
    const switches = within(group).getAllByRole('switch').filter((element) => element === homeControl || element === workControl)
    expect(switches).toEqual([homeControl, workControl])
  })

  it('starts on, with previews, quiet while in front and the system sound', async () => {
    const { dialog } = renderPane()
    expect(await within(dialog).findByRole('switch', { name: 'Notificar sobre novos e-mails' })).toBeChecked()
    expect(within(dialog).getByRole('switch', { name: 'Mostrar conteúdo da notificação' })).toBeChecked()
    expect(within(dialog).getByRole('switch', { name: 'Notificar enquanto estiver usando o UnificaMail' })).not.toBeChecked()
    expect(within(dialog).getByRole('combobox', { name: 'Som' })).toHaveTextContent('Padrão do sistema')
    // The system sound is the system's to play: nothing to preview here.
    expect(within(dialog).queryByRole('button', { name: 'Ouvir som' })).not.toBeInTheDocument()
  })

  it('saves the whole section with each change and disables the rest when turned off', async () => {
    const { client, dialog } = renderPane()
    await userEvent.click(await within(dialog).findByRole('switch', { name: 'Notificar enquanto estiver usando o UnificaMail' }))
    expect(lastNotifications(client)).toEqual({ ...DEFAULT_NOTIFICATIONS, whenFocused: true })

    await userEvent.click(within(dialog).getByRole('switch', { name: 'Notificar sobre novos e-mails' }))
    expect(lastNotifications(client)).toEqual({ ...DEFAULT_NOTIFICATIONS, whenFocused: true, enabled: false })
    // Base UI switches are spans: disabled shows as aria-disabled.
    await waitFor(() => expect(within(dialog).getByRole('switch', { name: 'Mostrar conteúdo da notificação' })).toHaveAttribute('aria-disabled', 'true'))
    expect(within(dialog).getByRole('button', { name: 'Enviar notificação de teste' })).toBeDisabled()
  })

  it('selects priority-only notification scope', async () => {
    const { client, dialog } = renderPane()
    const scopeTrigger = await within(dialog).findByRole('combobox', { name: 'Escopo de notificações de novos e-mails' })
    expect(scopeTrigger).toHaveTextContent('Todos os novos e-mails')
    await userEvent.click(scopeTrigger)
    await userEvent.click(await screen.findByRole('option', { name: 'Apenas remetentes prioritários' }))
    expect(lastNotifications(client)).toEqual({ ...DEFAULT_NOTIFICATIONS, scope: 'priorityOnly', priorityOnly: true })
  })

  it('plays a chosen UnificaMail sound right away and offers to play it again', async () => {
    const { client, dialog } = renderPane()
    await userEvent.click(await within(dialog).findByRole('combobox', { name: 'Som' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Carrilhão' }))
    expect(lastNotifications(client)?.sound).toBe('chime')
    expect(client.previewSound).toHaveBeenCalledWith('chime')
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Ouvir som' }))
    expect(client.previewSound).toHaveBeenCalledTimes(2)

    // Choosing silence or the system sound plays nothing here.
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Som' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Silencioso' }))
    expect(lastNotifications(client)?.sound).toBe('none')
    expect(client.previewSound).toHaveBeenCalledTimes(2)
  })

  it('mutes and unmutes single accounts by id', async () => {
    const { client, dialog } = renderPane()
    const group = await within(dialog).findByRole('group', { name: 'Por conta' })
    const personal = await within(group).findByRole('switch', { name: 'Pessoal' })
    expect(personal).toBeChecked()
    await userEvent.click(personal)
    expect(lastNotifications(client)?.mutedAccounts).toEqual([home.id])
    await waitFor(() => expect(personal).not.toBeChecked())
    await userEvent.click(within(group).getByRole('switch', { name: 'Trabalho' }))
    expect(lastNotifications(client)?.mutedAccounts).toEqual([work.id, home.id].sort())
    await userEvent.click(personal)
    expect(lastNotifications(client)?.mutedAccounts).toEqual([work.id])
  })

  it('hides the app icon badge where the host cannot show one', async () => {
    const { dialog } = renderPane(testClient([work, home]), { badgeAvailable: false })
    await within(dialog).findByRole('switch', { name: 'Notificar sobre novos e-mails' })
    expect(within(dialog).queryByRole('switch', { name: 'Mostrar emblema' })).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('group', { name: 'Contas a contabilizar' })).not.toBeInTheDocument()
  })

  it('turns the app icon badge off and on and saves which accounts it counts', async () => {
    const { client, dialog } = renderPane(testClient([work, home]), {})
    const show = await within(dialog).findByRole('switch', { name: 'Mostrar emblema' })
    expect(show).toBeChecked()
    const group = await within(dialog).findByRole('group', { name: 'Contas a contabilizar' })
    const personal = await within(group).findByRole('switch', { name: 'Pessoal' })
    expect(personal).toBeChecked()

    await userEvent.click(personal)
    expect(lastBadge(client)).toEqual({ ...DEFAULT_BADGE, excludedAccounts: [home.id] })
    // Notification muting is a separate list.
    expect(lastNotifications(client)).toBeUndefined()
    await waitFor(() => expect(personal).not.toBeChecked())
    await userEvent.click(within(group).getByRole('switch', { name: 'Trabalho' }))
    expect(lastBadge(client)?.excludedAccounts).toEqual([work.id, home.id].sort())
    await userEvent.click(personal)
    expect(lastBadge(client)?.excludedAccounts).toEqual([work.id])

    await userEvent.click(show)
    expect(lastBadge(client)).toEqual({ enabled: false, excludedAccounts: [work.id] })
    await waitFor(() => expect(personal).toHaveAttribute('aria-disabled', 'true'))
  })

  it('offers a tray flash on Windows: off at first, saved with the section, disabled with notifications', async () => {
    const { client, dialog } = renderPane(testClient([work, home]), {})
    const flash = await within(dialog).findByRole('switch', { name: 'Piscar o ícone na bandeja' })
    expect(flash).not.toBeChecked()
    expect(within(dialog).getByText('Mostra a contagem de não lidos no botão da barra de tarefas e um ponto azul no ícone da bandeja.')).toBeInTheDocument()
    await userEvent.click(flash)
    expect(lastNotifications(client)).toEqual({ ...DEFAULT_NOTIFICATIONS, trayFlash: true })
    await waitFor(() => expect(flash).toBeChecked())
    await userEvent.click(within(dialog).getByRole('switch', { name: 'Notificar sobre novos e-mails' }))
    await waitFor(() => expect(flash).toHaveAttribute('aria-disabled', 'true'))
  })

  it('shows the Windows set together in a browser preview without a host', async () => {
    const { dialog } = renderPane()
    expect(await within(dialog).findByRole('switch', { name: 'Piscar o ícone na bandeja' })).toBeInTheDocument()
    expect(within(dialog).getByText('Mostra a contagem de não lidos no botão da barra de tarefas e um ponto azul no ícone da bandeja.')).toBeInTheDocument()
  })

  it('hides the tray flash where the tray cannot flash', async () => {
    const { dialog } = renderPane(testClient([work, home]), { platform: 'macos', trayFlashAvailable: false })
    await within(dialog).findByRole('switch', { name: 'Mostrar emblema' })
    expect(within(dialog).queryByRole('switch', { name: 'Piscar o ícone na bandeja' })).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('group', { name: 'Ações rápidas da notificação' })).not.toBeInTheDocument()
    expect(within(dialog).getByText('Mostra a contagem de não lidos no ícone do aplicativo.')).toBeInTheDocument()
  })

  it('configures Windows notification quick actions with star, read, and archive enabled by default', async () => {
    const { client, dialog } = renderPane(testClient([work, home]), { platform: 'windows' })
    const group = await within(dialog).findByRole('group', { name: 'Ações rápidas da notificação' })
    const star = within(group).getByRole('checkbox', { name: 'Marcar com estrela' })
    const read = within(group).getByRole('checkbox', { name: 'Marcar como lida' })
    const archive = within(group).getByRole('checkbox', { name: 'Arquivar' })
    const del = within(group).getByRole('checkbox', { name: 'Excluir' })

    expect(star).toBeChecked()
    expect(read).toBeChecked()
    expect(archive).toBeChecked()
    expect(del).not.toBeChecked()

    await userEvent.click(del)
    expect(lastNotifications(client)).toEqual({ ...DEFAULT_NOTIFICATIONS, actions: ['star', 'read', 'archive', 'delete'] })
    await waitFor(() => expect(del).toBeChecked())

    await userEvent.click(archive)
    expect(lastNotifications(client)).toEqual({ ...DEFAULT_NOTIFICATIONS, actions: ['star', 'read', 'delete'] })
    await waitFor(() => expect(archive).not.toBeChecked())

    await userEvent.click(within(dialog).getByRole('switch', { name: 'Notificar sobre novos e-mails' }))
    await waitFor(() => expect(star).toHaveAttribute('aria-disabled', 'true'))
  })

  it('sends a test notification and says whether it went out', async () => {
    const { client, dialog } = renderPane()
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Enviar notificação de teste' }))
    expect(client.testNotification).toHaveBeenCalledTimes(1)
    expect(await within(dialog).findByText(/^(?:Enviados|Enviada|Enviado)$/)).toBeInTheDocument()

    client.testNotification.mockRejectedValueOnce(new Error('denied'))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Enviar notificação de teste' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/(?:Falha no envio|Falha ao enviar)/)
  })

  it('adapts notification controls for the Web host without desktop sound selectors', async () => {
    hostSupports.mockImplementation(() => false)
    try {
      const { dialog } = renderPane()
      await within(dialog).findByRole('switch', { name: 'Mostrar conteúdo da notificação' })
      expect(within(dialog).getByText('Permissão de notificações do navegador')).toBeInTheDocument()
      expect(within(dialog).getByText('Contagem de não lidas na aba do navegador')).toBeInTheDocument()
      expect(within(dialog).queryByRole('button', { name: 'Enviar notificação de teste' })).not.toBeInTheDocument()
      expect(within(dialog).queryByRole('button', { name: 'Ouvir som' })).not.toBeInTheDocument()
      expect(within(dialog).queryByRole('combobox', { name: 'Som' })).not.toBeInTheDocument()
      expect(within(dialog).getByRole('combobox', { name: 'Escopo de notificações de novos e-mails' })).toBeInTheDocument()
    } finally {
      hostSupports.mockImplementation(() => true)
    }
  })

  it('puts the previous value back when saving fails', async () => {
    const client = testClient([work, home])
    client.updateSettings.mockRejectedValueOnce(new Error('disk full'))
    const { dialog } = renderPane(client)
    const preview = await within(dialog).findByRole('switch', { name: 'Mostrar conteúdo da notificação' })
    await userEvent.click(preview)
    await waitFor(() => expect(preview).toBeChecked())
    const group = within(dialog).getByRole('group', { name: 'Notificações de novos e-mails' })
    expect(within(group).getByRole('alert')).toHaveTextContent('Não foi possível salvar as configurações')
    await userEvent.click(preview)
    await waitFor(() => expect(preview).not.toBeChecked())
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('switches notification scope between all, mainList, and priorityOnly while keeping priorityOnly synced', async () => {
    const { client, dialog } = renderPane(testClient([work, home]))
    const scopeTrigger = await within(dialog).findByRole('combobox', { name: 'Escopo de notificações de novos e-mails' })
    expect(scopeTrigger).toHaveTextContent('Todos os novos e-mails')

    await userEvent.click(scopeTrigger)
    await userEvent.click(await screen.findByRole('option', { name: 'Apenas lista principal' }))
    await waitFor(() => expect(lastNotifications(client)).toEqual({ ...DEFAULT_NOTIFICATIONS, scope: 'mainList', priorityOnly: false }))

    await userEvent.click(scopeTrigger)
    await userEvent.click(await screen.findByRole('option', { name: 'Apenas remetentes prioritários' }))
    await waitFor(() => expect(lastNotifications(client)).toEqual({ ...DEFAULT_NOTIFICATIONS, scope: 'priorityOnly', priorityOnly: true }))
  })

  it('shows muted sender count and jumps straight to the Contacts muted tab, including repeated jumps', async () => {
    const client = testClient([work, home])
    client.listFolders.mockResolvedValue([])
    const first = render(<SettingsDialog client={client} target={{ section: 'notifications' }} onClose={() => undefined} />)
    const firstDialog = screen.getByRole('dialog', { name: /^(?:Configurações|Configurar)$/ })
    expect(await within(firstDialog).findByText('Silencie notificações de novos e-mails de remetentes específicos.')).toBeInTheDocument()
    first.unmount()

    await client.updateSettings({
      notifications: { ...DEFAULT_NOTIFICATIONS, mutedSenders: ['digest@example.com', 'alerts@example.com'] },
    })
    const { rerender } = render(<SettingsDialog client={client} target={{ section: 'notifications' }} onClose={() => undefined} />)
    const dialog = screen.getByRole('dialog', { name: /^(?:Configurações|Configurar)$/ })
    expect(await within(dialog).findByText('2 remetentes silenciados.')).toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Gerenciar remetentes silenciados' }))
    expect(await within(dialog).findByRole('heading', { name: 'Regras' })).toBeInTheDocument()
    expect(await within(dialog).findByRole('tab', { name: /Silenciados/ })).toHaveAttribute('aria-selected', 'true')

    // Switch away to Priority while ContactsPane remains mounted, then re-target muted externally.
    await userEvent.click(within(dialog).getByRole('tab', { name: /Prioritários/ }))
    expect(within(dialog).getByRole('tab', { name: /Prioritários/ })).toHaveAttribute('aria-selected', 'true')
    rerender(<SettingsDialog client={client} target={{ section: 'contacts', contactsTab: 'muted' }} onClose={() => undefined} />)
    expect(await within(dialog).findByRole('tab', { name: /Silenciados/ })).toHaveAttribute('aria-selected', 'true')
  })
})
