import { describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { i18n } from '@/i18n'
import { Toaster } from '@/components/ui/toast'
import { testClient } from '@/features/accounts/test-fixtures'
import { withTitleBar } from '@/test/title-bar'
import { UpdaterProvider } from './updater-provider'
import { useUpdater } from './updater-context'
import { UpdateIndicator } from './update-indicator'
import { UpdateDialog } from './update-dialog'
import type { UpdateSnapshot } from './types'

const available: UpdateSnapshot = {
  canInstall: true, phase: 'available', version: '0.2.0', current: '0.1.0',
  notes: '# What is new\n\n- **Faster** sync\n- A [link](https://example.com/x)', date: 1767254400,
}

/** The title-bar update button's label; it sits behind a modal while one is open. */
const titleBarLabel = () => document.querySelector('[data-slot="title-bar-trailing"] button')?.getAttribute('aria-label') ?? null

function setup(initial: UpdateSnapshot, options: { canInstall?: boolean } = {}) {
  const client = testClient()
  client.getUpdateState.mockResolvedValue(options.canInstall === undefined ? initial : { ...initial, canInstall: options.canInstall } as UpdateSnapshot)
  const state: { emit: (next: UpdateSnapshot) => void } = { emit: () => undefined }
  client.onUpdateState.mockImplementation((listener) => { state.emit = listener; return () => undefined })
  function Harness() {
    const { snapshot, openDialog } = useUpdater()
    return <><UpdateIndicator snapshot={snapshot} onOpen={openDialog} /></>
  }
  render(withTitleBar(<><Toaster /><UpdaterProvider client={client}><Harness /></UpdaterProvider></>))
  return { client, emit: (next: UpdateSnapshot) => state.emit(next) }
}

describe('the update flow', () => {
  it('downloads, installs and restarts in order', async () => {
    const { client, emit } = setup(available)
    const updateNow = await screen.findByRole('button', { name: 'Atualizar agora' })
    expect(screen.getByText('Atualize para receber as melhorias mais recentes.')).toBeInTheDocument()
    await userEvent.click(updateNow)
    expect(screen.getByRole('dialog', { name: 'UnificaMail 0.2.0' })).toBeInTheDocument()
    expect(client.downloadUpdate).not.toHaveBeenCalled()
    expect(screen.getByText('0.1.0 → 0.2.0')).toBeInTheDocument()
    // Notes are elements, including a link that goes back to the host.
    expect(screen.getByText('Faster').closest('strong')).not.toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'link' }))
    expect(client.openExternalLink).toHaveBeenCalledWith('https://example.com/x')

    await userEvent.click(screen.getByRole('button', { name: 'Baixar atualização' }))
    expect(client.downloadUpdate).toHaveBeenCalledOnce()
    // Progress comes from the host, not from the button.
    emit({ ...available, phase: 'downloading', downloaded: 45, total: 100 })
    expect(await screen.findByRole('progressbar')).toHaveAttribute('aria-valuenow', '45')
    expect(screen.getByText('Faster')).toBeInTheDocument()
    expect(screen.getByText('0.1.0 → 0.2.0')).toBeInTheDocument()
    expect(screen.getByText(/^Publicado em /)).toBeInTheDocument()
    expect(screen.queryByText('Esta versão não possui notas de lançamento.')).not.toBeInTheDocument()
    // While it downloads, the title-bar button turns into a progress ring. The
    // modal hides the title bar from the accessibility tree, so read it directly.
    expect(titleBarLabel()).toBe('Baixando 0.2.0 (45%)')
    await userEvent.click(screen.getByRole('button', { name: 'Continuar em segundo plano' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Baixando 0.2.0 (45%)' }))
    expect(screen.getByText('Faster')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar download' }))
    expect(client.cancelUpdate).toHaveBeenCalledOnce()

    emit(available)
    await userEvent.click(await screen.findByRole('button', { name: 'Baixar atualização' }))
    expect(client.downloadUpdate).toHaveBeenCalledTimes(2)
    emit({ ...available, phase: 'downloading', downloaded: 100, total: 100 })
    emit({ ...available, phase: 'ready' })
    expect(await screen.findByText('Faster')).toBeInTheDocument()
    expect(screen.getByText('0.1.0 → 0.2.0')).toBeInTheDocument()
    expect(screen.queryByText('Esta versão não possui notas de lançamento.')).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Reiniciar agora' }))
    expect(client.restartToUpdate).toHaveBeenCalledOnce()
  })

  it('refuses to restart while mail is being sent, with the reason', async () => {
    const { client } = setup({ ...available, phase: 'ready' })
    const { UnificaMailClientError } = await import('@/lib/unificamail-client')
    client.restartToUpdate.mockRejectedValueOnce(new UnificaMailClientError({ code: 'alreadySending', message: '', field: null }))
    // The ready state is already the title-bar button; the modal follows a click.
    await userEvent.click(await screen.findByRole('button', { name: 'Reinicie para atualizar para 0.2.0' }))
    const dialog = await screen.findByRole('dialog', { name: 'UnificaMail 0.2.0' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reiniciar agora' }))
    expect(await screen.findByText('Uma mensagem ainda está sendo enviada; reinicie assim que ela for enviada.')).toBeInTheDocument()
    expect(client.restartToUpdate).toHaveBeenCalledOnce()
  })

  it('offers a retry when a download failed', async () => {
    const { client, emit } = setup(available)
    await userEvent.click(await screen.findByRole('button', { name: 'O UnificaMail 0.2.0 está disponível' }))
    emit({ ...available, phase: 'failed', stage: 'download' })
    expect(await screen.findByText('O download não foi concluído. Tente novamente.')).toBeInTheDocument()
    expect(screen.getByText('Faster')).toBeInTheDocument()
    expect(screen.getByText('0.1.0 → 0.2.0')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(client.downloadUpdate).toHaveBeenCalledOnce()
    expect(client.checkForUpdates).not.toHaveBeenCalled()
    emit({ ...available, phase: 'downloading', downloaded: 0, total: null })
    expect(await screen.findByRole('progressbar')).not.toHaveAttribute('aria-valuenow')
    expect(screen.getByText('Faster')).toBeInTheDocument()
    expect(screen.queryByText('Esta versão não possui notas de lançamento.')).not.toBeInTheDocument()
  })

  it('keeps a pending package manual when installation on quit has been disabled', async () => {
    setup({ ...available, phase: 'ready', installOnQuit: false })
    await userEvent.click(await screen.findByRole('button', { name: 'Reinicie para atualizar para 0.2.0' }))
    const dialog = screen.getByRole('dialog', { name: 'UnificaMail 0.2.0' })
    expect(within(dialog).getByRole('button', { name: 'Depois' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Depois (instalar ao sair)' })).not.toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Reiniciar agora' })).toBeEnabled()
  })

  it('keeps a failed installation discoverable with its notes and a useful retry', async () => {
    const { client } = setup({ ...available, phase: 'failed', stage: 'install' })
    await userEvent.click(await screen.findByRole('button', { name: 'A atualização para 0.2.0 precisa de atenção' }))
    const dialog = screen.getByRole('dialog', { name: 'UnificaMail 0.2.0' })
    expect(within(dialog).getByText('Não foi possível instalar a atualização. Tente novamente para prepará-la ou baixe o instalador no GitHub.')).toBeInTheDocument()
    expect(within(dialog).getByText('Faster')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }))
    expect(client.downloadUpdate).toHaveBeenCalledOnce()
    expect(client.restartToUpdate).not.toHaveBeenCalled()
  })

  it.each([
    { ...available, phase: 'downloading', downloaded: 45, total: 100 },
    { ...available, phase: 'ready' },
    { ...available, phase: 'failed', stage: 'download' },
  ] satisfies UpdateSnapshot[])('reads release details on the first mount in $phase', async (snapshot) => {
    if (snapshot.phase === 'failed') {
      render(<UpdateDialog client={testClient()} snapshot={snapshot} open onOpenChange={() => undefined} />)
    } else {
      setup(snapshot)
      const label = snapshot.phase === 'downloading' ? 'Baixando 0.2.0 (45%)' : 'Reinicie para atualizar para 0.2.0'
      await userEvent.click(await screen.findByRole('button', { name: label }))
    }
    expect(await screen.findByText('Faster')).toBeInTheDocument()
    expect(screen.getByText('0.1.0 → 0.2.0')).toBeInTheDocument()
    expect(screen.getByText(/^Publicado em /)).toBeInTheDocument()
    expect(screen.queryByText('Esta versão não possui notas de lançamento.')).not.toBeInTheDocument()
  })

  it('shows the fallback only when the target version has no release notes', async () => {
    const { emit } = setup(available)
    await userEvent.click(await screen.findByRole('button', { name: 'O UnificaMail 0.2.0 está disponível' }))
    expect(screen.getByText('Faster')).toBeInTheDocument()
    emit({ ...available, phase: 'downloading', version: '0.3.0', notes: null, date: null, downloaded: 0, total: null })
    expect(await screen.findByText('Esta versão não possui notas de lançamento.')).toBeInTheDocument()
    expect(screen.queryByText('Faster')).not.toBeInTheDocument()
    expect(screen.queryByText(/^Publicado em /)).not.toBeInTheDocument()
    expect(screen.getByText('0.1.0 → 0.3.0')).toBeInTheDocument()
  })

  it('only explains how to get the release when the edition cannot install', async () => {
    const { client } = setup({ ...available, canInstall: false } as UpdateSnapshot, { canInstall: false })
    const viewUpdate = await screen.findByRole('button', { name: 'Ver atualização' })
    expect(screen.queryByRole('button', { name: 'Atualizar agora' })).not.toBeInTheDocument()
    await userEvent.click(viewUpdate)
    expect(screen.getByRole('dialog', { name: 'UnificaMail 0.2.0' })).toBeInTheDocument()
    expect(screen.getByText('Esta instalação não pode se atualizar sozinha. Baixe a nova versão no GitHub ou use o gerenciador de pacotes com o qual você instalou o UnificaMail.')).toBeInTheDocument()
    for (const name of ['Baixar atualização', 'Reiniciar agora', 'Depois (instalar ao sair)', 'Cancelar download', 'Continuar em segundo plano', 'Depois']) {
      expect(screen.queryByRole('button', { name }), name).not.toBeInTheDocument()
    }
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(client.downloadUpdate).not.toHaveBeenCalled()
    expect(client.restartToUpdate).not.toHaveBeenCalled()
  })

  it('localizes bilingual release notes and dates to zh-CN / en, falls back for other languages, and shows byte progress', async () => {
    const bilingual: UpdateSnapshot = {
      canInstall: true,
      phase: 'downloading',
      version: '0.7.2',
      current: '0.7.1',
      date: 1767254400,
      downloaded: Math.round(8.2 * 1024 * 1024),
      total: Math.round(18.1 * 1024 * 1024),
      notes: [
        '### 🚀 Feature',
        '- Show localized notes in the desktop updater. / Exibe as notas de versão localizadas no atualizador para desktop. ([#380](https://github.com/marcosdemori/UnificaMail/pull/380), [#381](https://github.com/marcosdemori/UnificaMail/pull/381))',
      ].join('\n'),
    }
    const client = testClient()
    render(<UpdateDialog client={client} snapshot={bilingual} open onOpenChange={() => undefined} />)
    try {
      expect(screen.getByText('🚀 Novidades')).toBeInTheDocument()
      expect(screen.getByText('Exibe as notas de versão localizadas no atualizador para desktop.')).toBeInTheDocument()
      expect(screen.queryByText(/Show localized notes/)).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: '#380' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: '#381' })).toBeInTheDocument()
      expect(screen.getByText('Baixando 45% (8.2 MB / 18.1 MB)')).toBeInTheDocument()

      await act(async () => { await i18n.changeLanguage('en') })
      expect(screen.getByText('🚀 New')).toBeInTheDocument()
      expect(screen.getByText('Show localized notes in the desktop updater.')).toBeInTheDocument()
      expect(screen.queryByText(/Exibe as notas de versão localizadas/)).not.toBeInTheDocument()
      expect(screen.getByText('Downloading 45% (8.2 MB / 18.1 MB)')).toBeInTheDocument()
      expect(screen.getByText(/^Published /)).not.toHaveTextContent(/ de /)

      await userEvent.click(screen.getByRole('button', { name: '#381' }))
      expect(client.openExternalLink).toHaveBeenCalledWith('https://github.com/marcosdemori/UnificaMail/pull/381')
    } finally {
      await act(async () => { await i18n.changeLanguage('pt-BR') })
    }
  })

  it('uses sky blue for available/downloading, emerald for ready, and destructive for failed in the title bar', async () => {
    const { emit } = setup(available)
    const button = await screen.findByRole('button', { name: 'O UnificaMail 0.2.0 está disponível' })
    expect(button.querySelector('svg')).toHaveClass('text-sky-600')
    expect(button.querySelector('span[aria-hidden]')).toHaveClass('bg-sky-500')

    act(() => emit({ ...available, phase: 'downloading', downloaded: 45, total: 100 }))
    const downloadingButton = await screen.findByRole('button', { name: 'Baixando 0.2.0 (45%)' })
    const circles = downloadingButton.querySelectorAll('circle')
    expect(circles[0]).toHaveClass('stroke-sky-500/20')
    expect(circles[1]).toHaveClass('stroke-sky-500')

    act(() => emit({ ...available, phase: 'ready' }))
    const readyButton = await screen.findByRole('button', { name: 'Reinicie para atualizar para 0.2.0' })
    expect(readyButton).toHaveClass('bg-emerald-500/10')
    expect(readyButton.querySelector('svg')).toHaveClass('text-emerald-600')

    act(() => emit({ ...available, phase: 'failed', stage: 'download' }))
    const failedButton = await screen.findByRole('button', { name: 'A atualização para 0.2.0 precisa de atenção' })
    expect(failedButton.querySelector('svg')).toHaveClass('text-destructive')

    act(() => emit({ ...available, canInstall: false, phase: 'ready' }))
    const notifyOnlyButton = await screen.findByRole('button', { name: 'Reinicie para atualizar para 0.2.0' })
    expect(notifyOnlyButton.querySelector('svg')).toHaveClass('text-sky-600')
    expect(notifyOnlyButton.querySelector('span[aria-hidden]')).toHaveClass('bg-sky-500')
  })
})

describe('update notices', () => {
  it('downloads automatically without opening a modal and announces readiness once per version', async () => {
    const downloading: UpdateSnapshot = { ...available, phase: 'downloading', downloaded: 45, total: 100 }
    const { emit } = setup(downloading)
    await screen.findByRole('button', { name: 'Baixando 0.2.0 (45%)' })
    expect(screen.queryByRole('dialog', { name: 'UnificaMail 0.2.0' })).not.toBeInTheDocument()
    expect(screen.queryByText('O UnificaMail 0.2.0 está disponível')).not.toBeInTheDocument()
    act(() => emit({ ...available, phase: 'ready' }))
    expect(await screen.findByText('0.2.0 baixada')).toBeInTheDocument()
    expect(screen.getByText('Reinicie o UnificaMail quando for conveniente para concluir a instalação.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reiniciar agora' })).toBeInTheDocument()
    act(() => emit(downloading))
    act(() => emit({ ...available, phase: 'ready' }))
    expect(screen.getAllByText('0.2.0 baixada')).toHaveLength(1)
    expect(screen.queryByRole('dialog', { name: 'UnificaMail 0.2.0' })).not.toBeInTheDocument()
  })

  it.each([
    ['alreadySending', 'Uma mensagem ainda está sendo enviada; reinicie assim que ela for enviada.'],
    ['validation', 'Não foi possível reiniciar. Tente novamente.'],
  ] as const)('shows a %s refusal from the ready toast restart action', async (code, message) => {
    const { client } = setup({ ...available, phase: 'ready' })
    const { UnificaMailClientError } = await import('@/lib/unificamail-client')
    client.restartToUpdate.mockRejectedValueOnce(new UnificaMailClientError({ code, message: '', field: null }))
    await userEvent.click(await screen.findByRole('button', { name: 'Reiniciar agora' }))
    expect(await screen.findByText(message, { selector: 'h2' })).toBeInTheDocument()
    expect(client.restartToUpdate).toHaveBeenCalledOnce()
  })

  it.each([
    available,
    { ...available, phase: 'downloading', downloaded: 45, total: 100 },
    { ...available, phase: 'ready' },
    { ...available, phase: 'failed', stage: 'install' },
  ] satisfies UpdateSnapshot[])('opens a $phase result from a manual check without an extra toast', async (result) => {
    const client = testClient()
    client.checkForUpdates.mockResolvedValue(result)
    function Manual() {
      const { check } = useUpdater()
      return <button type="button" onClick={() => void check()}>check</button>
    }
    render(<><Toaster /><UpdaterProvider client={client}><Manual /></UpdaterProvider></>)
    await userEvent.click(screen.getByRole('button', { name: 'check' }))
    expect(await screen.findByRole('dialog', { name: 'UnificaMail 0.2.0' })).toBeInTheDocument()
    expect(screen.queryByText('0.2.0 baixada')).not.toBeInTheDocument()
    expect(screen.queryByText('O UnificaMail 0.2.0 está disponível')).not.toBeInTheDocument()
    if (result.phase === 'downloading') expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '45')
  })

  it('keeps a manual check event ahead of an older returned snapshot', async () => {
    const client = testClient()
    let emit: (next: UpdateSnapshot) => void = () => undefined
    client.onUpdateState.mockImplementation((listener) => { emit = listener; return () => undefined })
    client.checkForUpdates.mockImplementation(async () => {
      emit({ ...available, phase: 'ready' })
      return { ...available, phase: 'downloading', downloaded: 0, total: null }
    })
    function Manual() {
      const { check } = useUpdater()
      return <button type="button" onClick={() => void check()}>check</button>
    }
    render(<UpdaterProvider client={client}><Manual /></UpdaterProvider>)
    await userEvent.click(screen.getByRole('button', { name: 'check' }))
    const dialog = await screen.findByRole('dialog', { name: 'UnificaMail 0.2.0' })
    expect(within(dialog).getByRole('button', { name: 'Reiniciar agora' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('progressbar')).not.toBeInTheDocument()
  })

  it.each([
    { canInstall: true, phase: 'idle' },
    available,
  ] satisfies UpdateSnapshot[])('does not let an unrelated $phase snapshot consume a manual check', async (initial) => {
    const client = testClient()
    client.getUpdateState.mockResolvedValue(initial)
    let emit: (next: UpdateSnapshot) => void = () => undefined
    let finish!: (snapshot: UpdateSnapshot) => void
    client.onUpdateState.mockImplementation((listener) => { emit = listener; return () => undefined })
    client.checkForUpdates.mockImplementation(() => {
      emit(initial)
      return new Promise((resolve) => { finish = resolve })
    })
    function Manual() {
      const { check } = useUpdater()
      return <button type="button" onClick={() => void check()}>check</button>
    }
    render(<UpdaterProvider client={client}><Manual /></UpdaterProvider>)
    await userEvent.click(screen.getByRole('button', { name: 'check' }))
    expect(screen.queryByRole('dialog', { name: 'UnificaMail 0.2.0' })).not.toBeInTheDocument()
    act(() => emit({ canInstall: true, phase: 'checking' }))
    act(() => emit({ ...available, phase: 'downloading', downloaded: 45, total: 100 }))
    expect(await screen.findByRole('dialog', { name: 'UnificaMail 0.2.0' })).toBeInTheDocument()
    await act(async () => finish(available))
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '45')
    expect(screen.queryByRole('button', { name: 'Baixar atualização' })).not.toBeInTheDocument()
  })

  it('does not replace a live download with a late initial snapshot', async () => {
    const client = testClient()
    let finish!: (snapshot: UpdateSnapshot) => void
    client.getUpdateState.mockReturnValue(new Promise((resolve) => { finish = resolve }))
    let emit: (next: UpdateSnapshot) => void = () => undefined
    client.onUpdateState.mockImplementation((listener) => { emit = listener; return () => undefined })
    function Phase() {
      return <span>{useUpdater().snapshot.phase}</span>
    }
    render(<UpdaterProvider client={client}><Phase /></UpdaterProvider>)
    act(() => emit({ ...available, phase: 'downloading', downloaded: 45, total: 100 }))
    await act(async () => finish({ canInstall: true, phase: 'idle' }))
    await waitFor(() => expect(screen.getByText('downloading')).toBeInTheDocument())
  })

  it('announces a found version once per run and opens the modal from the toast', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const client = testClient()
      client.getUpdateState.mockResolvedValue({ canInstall: true, phase: 'idle' })
      const state: { emit: (next: UpdateSnapshot) => void } = { emit: () => undefined }
      client.onUpdateState.mockImplementation((listener) => { state.emit = listener; return () => undefined })
      function Manual() {
        const { check } = useUpdater()
        return <button type="button" onClick={() => void check()}>check</button>
      }
      render(withTitleBar(<><Toaster /><UpdaterProvider client={client}><Manual /></UpdaterProvider></>))

      // The automatic check finds 0.2.0: a toast, not the modal.
      state.emit(available)
      expect(await screen.findByText('O UnificaMail 0.2.0 está disponível')).toBeInTheDocument()
      expect(screen.queryByRole('dialog', { name: 'UnificaMail 0.2.0' })).not.toBeInTheDocument()
      // The same version again in the same run says nothing new.
      state.emit({ canInstall: true, phase: 'checking' })
      state.emit(available)
      expect(screen.getAllByText('O UnificaMail 0.2.0 está disponível')).toHaveLength(1)
      await userEvent.click(screen.getByRole('button', { name: 'Atualizar agora' }))
      expect(screen.getByRole('dialog', { name: 'UnificaMail 0.2.0' })).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})
