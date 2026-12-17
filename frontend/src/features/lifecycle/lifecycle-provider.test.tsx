import { act, fireEvent, render, screen, waitFor } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { testClient } from '@/features/accounts/test-fixtures'
import { useDebouncedLayoutSave } from '@/features/settings/settings-queries'
import { SettingsDialog } from '@/features/settings/settings-dialog'
import type { UnificaMailClient } from '@/lib/unificamail-client'
import type { LifecycleClient, LifecycleSnapshot } from './lifecycle-client'
import { LifecycleProvider } from './lifecycle-provider'
import { InlineDraftUnsaved, registerQuitSave } from './prepare-quit'

function fixture(patch: Partial<LifecycleSnapshot> = {}) {
  let snapshot: LifecycleSnapshot = { revision: 1, platform: 'windows', backgroundAvailable: true, badgeAvailable: true, trayFlashAvailable: true, closeRequestId: 1, releaseRequestId: null, quitRequestId: null, quitting: false, quitTimedOut: false, ...patch }
  let listener: ((snapshot: LifecycleSnapshot) => void) | undefined
  const client = {
    getSnapshot: vi.fn<LifecycleClient['getSnapshot']>().mockImplementation(async () => snapshot),
    onSnapshot: vi.fn<LifecycleClient['onSnapshot']>().mockImplementation(async (next) => { listener = next; return () => { listener = undefined } }),
    resolveClose: vi.fn<LifecycleClient['resolveClose']>().mockResolvedValue(undefined),
    quit: vi.fn<LifecycleClient['quit']>().mockResolvedValue(undefined),
    cancelQuit: vi.fn<LifecycleClient['cancelQuit']>().mockResolvedValue(undefined),
    confirmQuit: vi.fn<LifecycleClient['confirmQuit']>().mockResolvedValue(undefined),
    confirmBackgroundRelease: vi.fn<LifecycleClient['confirmBackgroundRelease']>().mockResolvedValue(undefined),
    cancelBackgroundRelease: vi.fn<LifecycleClient['cancelBackgroundRelease']>().mockResolvedValue(undefined),
    onDesktopAction: vi.fn<LifecycleClient['onDesktopAction']>().mockResolvedValue(() => undefined),
    setDesktopReady: vi.fn<LifecycleClient['setDesktopReady']>().mockResolvedValue(undefined),
  }
  const publish = (next: Partial<LifecycleSnapshot>) => act(() => {
    snapshot = { ...snapshot, ...next, revision: snapshot.revision + 1 }
    listener?.(snapshot)
  })
  return { client, publish }
}

describe('main window close choice', () => {
  it('asks without remembering, and resets the checkbox on the next close request', async () => {
    const { client, publish } = fixture()
    render(<LifecycleProvider client={client}><p>Main window</p></LifecycleProvider>)
    expect(await screen.findByRole('dialog', { name: 'O que deve acontecer ao fechar o UnificaMail?' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Lembrar minha escolha e não perguntar novamente' })).not.toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Minimizar para a bandeja do sistema' }))
    expect(client.resolveClose).toHaveBeenCalledWith({ requestId: 1, action: 'background', remember: false })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    publish({ closeRequestId: 2 })
    await userEvent.click(await screen.findByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: 'Sair do aplicativo' }))
    expect(client.resolveClose).toHaveBeenLastCalledWith({ requestId: 2, action: 'quit', remember: true })
    publish({ closeRequestId: 3 })
    expect(await screen.findByRole('checkbox')).not.toBeChecked()
  })

  it('Escape cancels the close and never remembers the checked choice', async () => {
    const { client } = fixture()
    render(<LifecycleProvider client={client}><p>Main window</p></LifecycleProvider>)
    await userEvent.click(await screen.findByRole('checkbox'))
    await userEvent.keyboard('{Escape}')
    expect(client.resolveClose).toHaveBeenCalledWith({ requestId: 1, action: 'cancel', remember: false })
  })

  it('uses macOS window language without suggesting that a menu bar icon is required', async () => {
    const { client } = fixture({ platform: 'macos' })
    render(<LifecycleProvider client={client}><p>Main window</p></LifecycleProvider>)
    expect(await screen.findByRole('button', { name: 'Fechar janela e manter em execução' })).toBeInTheDocument()
    expect(screen.getByText(/Reabra a janela pelo Dock/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Minimizar para a bandeja do sistema' })).not.toBeInTheDocument()
  })

  it('cannot hide to an unavailable tray, including a capability lost while asking', async () => {
    const { client, publish } = fixture({ platform: 'linux' })
    render(<LifecycleProvider client={client}><p>Main window</p></LifecycleProvider>)
    await screen.findByRole('button', { name: 'Minimizar para a bandeja do sistema' })
    publish({ backgroundAvailable: false })
    expect(screen.queryByRole('button', { name: 'Minimizar para a bandeja do sistema' })).not.toBeInTheDocument()
    expect(screen.getByText(/A bandeja do sistema está indisponível no momento/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(client.resolveClose).toHaveBeenCalledWith({ requestId: 1, action: 'cancel', remember: false })
  })

  it('keeps a failed choice open, hides raw transport errors and prevents double submission', async () => {
    const { client } = fixture()
    let fail!: (error: Error) => void
    client.resolveClose.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject }))
    render(<LifecycleProvider client={client}><p>Main window</p></LifecycleProvider>)
    const button = await screen.findByRole('button', { name: 'Sair do aplicativo' })
    fireEvent.click(button)
    fireEvent.click(button)
    expect(client.resolveClose).toHaveBeenCalledTimes(1)
    expect(button).toBeDisabled()
    await act(async () => fail(new Error('/private/secret/path')))
    expect(await screen.findByRole('alert')).not.toHaveTextContent('/private/secret/path')
    expect(button).not.toBeDisabled()
    await userEvent.click(button)
    expect(client.resolveClose).toHaveBeenCalledTimes(2)
  })

  it('does not let an older initial read overwrite a newer close event', async () => {
    const { client, publish } = fixture({ closeRequestId: null })
    let complete!: (snapshot: LifecycleSnapshot) => void
    client.getSnapshot.mockImplementationOnce(() => new Promise((resolve) => { complete = resolve }))
    render(<LifecycleProvider client={client}><p>Main window</p></LifecycleProvider>)
    await waitFor(() => expect(client.getSnapshot).toHaveBeenCalled())
    publish({ closeRequestId: 9 })
    await act(async () => complete({ revision: 1, platform: 'windows', backgroundAvailable: true, badgeAvailable: true, trayFlashAvailable: true, closeRequestId: null, releaseRequestId: null, quitRequestId: null, quitting: false, quitTimedOut: false }))
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }))
    expect(client.resolveClose).toHaveBeenCalledWith({ requestId: 9, action: 'cancel', remember: false })
  })

  it('shows quit progress and allows cancelling the quit', async () => {
    const { client, publish } = fixture({ closeRequestId: null, quitRequestId: null, quitting: true })
    render(<LifecycleProvider client={client}><input aria-label="Editor" /></LifecycleProvider>)
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar saída' }))
    expect(client.cancelQuit).toHaveBeenCalledOnce()
    expect(screen.getByRole('dialog', { name: 'Saindo do UnificaMail' })).toBeInTheDocument()
    publish({ quitting: false, quitTimedOut: true })
    expect(screen.getByRole('dialog', { name: 'Saída cancelada' })).toHaveTextContent('Saída cancelada')
    await userEvent.click(screen.getByRole('button', { name: /^(?:OK|Dispensar)$/ }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('provides English text for the same close choices', async () => {
    await i18n.changeLanguage('en')
    const { client } = fixture()
    render(<LifecycleProvider client={client}><p>Main window</p></LifecycleProvider>)
    expect(await screen.findByRole('dialog', { name: 'What should happen when you close UnificaMail?' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Minimize to system tray' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Remember my choice and do not ask again' })).not.toBeChecked()
  })
})

function LayoutEditor({ client }: { client: UnificaMailClient }) {
  const save = useDebouncedLayoutSave(client)
  return <button onClick={() => save({ listWidth: 630 })}>Resize list</button>
}

function MutationEditor({ save, mutationKey }: { save: () => Promise<void>; mutationKey?: string[] }) {
  const mutation = useMutation({ mutationFn: save, mutationKey })
  return <button onClick={() => mutation.mutate()}>Save preference</button>
}

describe('main window quit acknowledgement', () => {
  it('flushes an immediate layout change and waits for persistence before acknowledging', async () => {
    const { client, publish } = fixture({ closeRequestId: null })
    const mail = testClient()
    const save = mail.updateSettings.getMockImplementation()!
    let finish!: () => void
    mail.updateSettings.mockImplementationOnce(async (patch) => {
      await new Promise<void>((resolve) => { finish = resolve })
      return save(patch)
    })
    render(<LifecycleProvider client={client}><LayoutEditor client={mail} /></LifecycleProvider>)
    await waitFor(() => expect(client.getSnapshot).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: 'Resize list' }))
    publish({ quitting: true, quitRequestId: 11 })
    await waitFor(() => expect(mail.updateSettings).toHaveBeenCalled())
    expect(mail.updateSettings).toHaveBeenCalledWith({ layout: expect.objectContaining({ listWidth: 630 }) })
    expect(screen.getByText('Resize list').closest('[data-main-interaction]')).toHaveAttribute('inert')
    expect(client.confirmQuit).not.toHaveBeenCalled()
    await act(async () => finish())
    await waitFor(() => expect(client.confirmQuit).toHaveBeenCalledWith(11))
  })

  it('also waits for a preference mutation already in progress', async () => {
    const { client, publish } = fixture({ closeRequestId: null })
    let finish!: () => void
    const save = vi.fn(() => new Promise<void>((resolve) => { finish = resolve }))
    render(<LifecycleProvider client={client}><MutationEditor save={save} /></LifecycleProvider>)
    await waitFor(() => expect(client.getSnapshot).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: 'Save preference' }))
    await waitFor(() => expect(save).toHaveBeenCalled())
    publish({ quitting: true, quitRequestId: 12 })
    await screen.findByRole('button', { name: 'Cancelar saída' })
    expect(client.confirmQuit).not.toHaveBeenCalled()
    await act(async () => finish())
    await waitFor(() => expect(client.confirmQuit).toHaveBeenCalledWith(12))
  })

  it('waits for the inline composer, and cancels the quit when its draft cannot be written', async () => {
    const { client, publish } = fixture({ closeRequestId: null })
    let result: 'ok' | 'fail' = 'fail'
    const save = vi.fn(async () => { if (result === 'fail') throw new InlineDraftUnsaved() })
    render(<LifecycleProvider client={client}><QuitSaver save={save} /></LifecycleProvider>)
    await waitFor(() => expect(client.getSnapshot).toHaveBeenCalled())
    publish({ quitting: true, quitRequestId: 15 })
    await waitFor(() => expect(client.cancelQuit).toHaveBeenCalledWith(15))
    expect(client.confirmQuit).not.toHaveBeenCalled()
    expect(await screen.findByRole('dialog', { name: 'Não foi possível concluir o salvamento antes de sair' })).toHaveTextContent('Não foi possível salvar a mensagem que estava sendo escrita na janela principal.')
    publish({ quitting: false, quitRequestId: null })
    result = 'ok'
    publish({ quitting: true, quitRequestId: 16 })
    await waitFor(() => expect(client.confirmQuit).toHaveBeenCalledWith(16))
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('cancels a failed save and retains the layout for a later quit retry', async () => {
    const { client, publish } = fixture({ closeRequestId: null })
    const mail = testClient()
    mail.updateSettings.mockRejectedValueOnce(new Error('/private/save-failed'))
    render(<LifecycleProvider client={client}><LayoutEditor client={mail} /></LifecycleProvider>)
    await waitFor(() => expect(client.getSnapshot).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: 'Resize list' }))
    publish({ quitting: true, quitRequestId: 13 })
    await waitFor(() => expect(client.cancelQuit).toHaveBeenCalledWith(13))
    expect(client.confirmQuit).not.toHaveBeenCalled()
    expect(await screen.findByRole('dialog', { name: 'Não foi possível concluir o salvamento antes de sair' })).not.toHaveTextContent('/private/save-failed')
    publish({ quitting: false, quitRequestId: null })
    publish({ quitting: true, quitRequestId: 14 })
    await waitFor(() => expect(client.confirmQuit).toHaveBeenCalledWith(14))
    expect(mail.updateSettings).toHaveBeenCalledTimes(2)
    expect(mail.updateSettings).toHaveBeenLastCalledWith({ layout: expect.objectContaining({ listWidth: 630 }) })
  })

  it.each([null, 22])('does not acknowledge a cancelled generation when the next generation is %s', async (next) => {
    const { client, publish } = fixture({ closeRequestId: null })
    const mail = testClient()
    const save = mail.updateSettings.getMockImplementation()!
    let finish!: () => void
    mail.updateSettings.mockImplementationOnce(async (patch) => {
      await new Promise<void>((resolve) => { finish = resolve })
      return save(patch)
    })
    render(<LifecycleProvider client={client}><LayoutEditor client={mail} /></LifecycleProvider>)
    await waitFor(() => expect(client.getSnapshot).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: 'Resize list' }))
    publish({ quitting: true, quitRequestId: 21 })
    await waitFor(() => expect(mail.updateSettings).toHaveBeenCalled())
    publish({ quitting: false, quitRequestId: null })
    if (next !== null) publish({ quitting: true, quitRequestId: next })
    await act(async () => finish())
    if (next !== null) await waitFor(() => expect(client.confirmQuit).toHaveBeenCalledWith(next))
    expect(client.confirmQuit).not.toHaveBeenCalledWith(21)
    if (next === null) expect(client.confirmQuit).not.toHaveBeenCalled()
  })

  it('keeps Cancel quit reachable above an already open General settings modal', async () => {
    const { client, publish } = fixture({ closeRequestId: null })
    client.quit.mockImplementation(async () => { publish({ quitting: true, quitRequestId: 31 }) })
    render(<LifecycleProvider client={client}><SettingsDialog client={testClient()} target={{ section: 'general' }} onClose={() => undefined} /></LifecycleProvider>)
    await userEvent.click(await screen.findByRole('button', { name: 'Sair do UnificaMail' }))
    const progress = await screen.findByRole('dialog', { name: 'Saindo do UnificaMail' })
    expect(progress).toHaveAttribute('data-quit-controls')
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar saída' }))
    expect(client.cancelQuit).toHaveBeenCalledWith(31)
  })

  it('flushes inline draft saves before confirming a background release', async () => {
    const { client, publish } = fixture({ closeRequestId: null })
    let finish!: () => void
    const save = vi.fn(() => new Promise<void>((resolve) => { finish = resolve }))
    render(<LifecycleProvider client={client}><QuitSaver save={save} /></LifecycleProvider>)
    await waitFor(() => expect(client.getSnapshot).toHaveBeenCalled())
    publish({ releaseRequestId: 41 })
    await waitFor(() => expect(save).toHaveBeenCalledOnce())
    expect(client.confirmBackgroundRelease).not.toHaveBeenCalled()
    await act(async () => finish())
    await waitFor(() => expect(client.confirmBackgroundRelease).toHaveBeenCalledWith(41))
  })

  it('ignores a cancelled release when a slow task finishes after reopening', async () => {
    const { client, publish } = fixture({ closeRequestId: null })
    let finish!: () => void
    const save = vi.fn(async () => {}).mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve }))
    render(<LifecycleProvider client={client}><QuitSaver save={save} /></LifecycleProvider>)
    await waitFor(() => expect(client.getSnapshot).toHaveBeenCalled())
    publish({ releaseRequestId: 40 })
    await waitFor(() => expect(save).toHaveBeenCalledOnce())
    publish({ releaseRequestId: null })
    await act(async () => finish())
    expect(client.confirmBackgroundRelease).not.toHaveBeenCalled()
    publish({ releaseRequestId: 41 })
    await waitFor(() => expect(client.confirmBackgroundRelease).toHaveBeenCalledWith(41))
  })

  it('waits for a slow body download and can release after a read failure', async () => {
    const { client, publish } = fixture({ closeRequestId: null })
    let fail!: () => void
    const download = vi.fn(() => new Promise<void>((_, reject) => { fail = () => reject(new Error('Download failed')) }))
    render(<LifecycleProvider client={client}><MutationEditor mutationKey={['body-download']} save={download} /></LifecycleProvider>)
    await waitFor(() => expect(client.getSnapshot).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: 'Save preference' }))
    await waitFor(() => expect(download).toHaveBeenCalledOnce())
    publish({ releaseRequestId: 43 })
    expect(client.confirmBackgroundRelease).not.toHaveBeenCalled()
    await act(async () => fail())
    await waitFor(() => expect(client.confirmBackgroundRelease).toHaveBeenCalledWith(43))
  })

  it('cancels a background release and reports failure when saving the inline draft fails', async () => {
    const { client, publish } = fixture({ closeRequestId: null })
    const save = vi.fn(async () => { throw new InlineDraftUnsaved() })
    render(<LifecycleProvider client={client}><QuitSaver save={save} /></LifecycleProvider>)
    await waitFor(() => expect(client.getSnapshot).toHaveBeenCalled())
    publish({ releaseRequestId: 42 })
    await waitFor(() => expect(client.cancelBackgroundRelease).toHaveBeenCalledWith(42))
    expect(client.confirmBackgroundRelease).not.toHaveBeenCalled()
    expect(await screen.findByRole('dialog', { name: 'Alterações não salvas mantidas' })).toBeInTheDocument()
    expect(screen.getByText('Não foi possível salvar a mensagem que estava sendo escrita na janela principal.')).toBeInTheDocument()
  })
})

function QuitSaver({ save }: { save: () => Promise<void> }) {
  const queryClient = useQueryClient()
  useEffect(() => registerQuitSave(queryClient, save), [queryClient, save])
  return null
}
