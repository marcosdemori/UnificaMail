import { act, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { i18n } from '@/i18n'
import { testClient } from '@/features/accounts/test-fixtures'
import { Toaster } from '@/components/ui/toast'
import { SettingsDialog } from '@/features/settings/settings-dialog'
import { UpdaterProvider } from './updater-provider'
import type { UpdateSnapshot } from './types'

function renderAbout(update: UpdateSnapshot) {
  const client = testClient()
  client.getUpdateState.mockResolvedValue(update)
  const state: { emit: (next: UpdateSnapshot) => void } = { emit: () => undefined }
  client.onUpdateState.mockImplementation((listener) => { state.emit = listener; return () => undefined })
  render(<><Toaster /><UpdaterProvider client={client}><SettingsDialog client={client} target={{ section: 'about' }} onClose={() => undefined} /></UpdaterProvider></>)
  return { client, dialog: screen.getByRole('dialog', { name: /^(?:Configurações|Configurar)$/ }), emit: (next: UpdateSnapshot) => state.emit(next) }
}

describe('the About page', () => {
  it('has a check button and a default-enabled automatic update switch', async () => {
    const { client, dialog } = renderAbout({ canInstall: true, phase: 'idle' })
    expect(within(within(dialog).getByRole('main')).getByText(__APP_VERSION__)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Verificar atualizações' })).toBeInTheDocument()
    expect(await within(dialog).findByRole('switch', { name: 'Atualizações automáticas' })).toBeChecked()
    // A last-check time is deliberately not shown anywhere.
    expect(dialog.textContent).not.toMatch(/Última verificação|Last checked/)
    await userEvent.click(within(dialog).getByRole('switch', { name: 'Atualizações automáticas' }))
    expect(client.updateSettings).toHaveBeenCalledWith(expect.objectContaining({ general: expect.objectContaining({ autoUpdate: false }) }))
    expect(within(dialog).getByRole('button', { name: 'Verificar atualizações' })).toBeEnabled()
  })

  it.each([
    { canInstall: false, phase: 'idle' },
    { canInstall: false, phase: 'failed', stage: 'check', version: null },
  ] satisfies UpdateSnapshot[])('keeps automatic updates disabled for an unsupported installation in $phase', async (snapshot) => {
    const { client, dialog } = renderAbout(snapshot)
    expect(await within(dialog).findByRole('switch', { name: 'Atualizações automáticas' })).toHaveAttribute('aria-disabled', 'true')
    expect(within(dialog).getByRole('switch', { name: 'Atualizações automáticas' })).not.toBeChecked()
    expect(within(dialog).getByText('Esta instalação não pode se atualizar sozinha. Baixe a nova versão no GitHub ou use o gerenciador de pacotes com o qual você instalou o UnificaMail.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Verificar atualizações' })).toBeEnabled()
    await userEvent.click(within(dialog).getByRole('switch', { name: 'Atualizações automáticas' }))
    expect(client.updateSettings).not.toHaveBeenCalled()
    // Update source remains selectable for notify-only installations.
    const cnb = within(dialog).getByRole('radio', { name: 'CNB' })
    expect(cnb).not.toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(cnb)
    expect(client.updateSettings).toHaveBeenCalledWith(expect.objectContaining({ general: expect.objectContaining({ updateSource: 'cnb' }) }))
  })

  it('switches the update source and shows concise English labels', async () => {
    const { client, dialog } = renderAbout({ canInstall: true, phase: 'idle' })
    const github = await within(dialog).findByRole('radio', { name: 'GitHub' })
    const cnb = within(dialog).getByRole('radio', { name: 'CNB' })
    expect(github).toBeChecked()
    expect(cnb).not.toBeChecked()
    await userEvent.click(cnb)
    expect(client.updateSettings).toHaveBeenCalledWith(expect.objectContaining({ general: expect.objectContaining({ updateSource: 'cnb' }) }))
    await waitFor(() => expect(cnb).toBeChecked())
    // Project release links stay fixed to GitHub.
    expect(within(dialog).getByRole('link', { name: /Notas de versão/ })).toHaveAttribute('href', 'https://github.com/marcosdemori/UnificaMail/releases')

    await act(async () => { await i18n.changeLanguage('en') })
    try {
      expect(within(dialog).getByRole('radio', { name: 'GitHub' })).toBeInTheDocument()
      expect(within(dialog).getByRole('radio', { name: 'CNB' })).toBeChecked()
    } finally {
      await act(async () => { await i18n.changeLanguage('pt-BR') })
    }
  })

  it('shows an inline error when saving the update source fails', async () => {
    const { client, dialog } = renderAbout({ canInstall: true, phase: 'idle' })
    client.updateSettings.mockRejectedValueOnce(new Error('disk full'))
    const cnb = await within(dialog).findByRole('radio', { name: 'CNB' })
    await userEvent.click(cnb)
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument()
    expect(within(dialog).getByRole('radio', { name: 'GitHub' })).toBeChecked()
  })

  it.each([false, true])('shows one up-to-date toast after a manual check (with host events: %s)', async (withEvents) => {
    const idle = { canInstall: true, phase: 'idle' } as const
    const checking = { canInstall: true, phase: 'checking' } as const
    const { client, dialog, emit } = renderAbout(idle)
    const toastText = { selector: '[data-slot="toast"] *' }
    act(() => {
      emit(checking)
      emit(idle)
    })
    expect(await within(dialog).findByText('Você está atualizado')).toBeInTheDocument()
    expect(screen.queryByText('Você está atualizado', toastText)).not.toBeInTheDocument()

    client.checkForUpdates.mockImplementation(async () => {
      if (withEvents) {
        emit(checking)
        emit(idle)
      }
      return idle
    })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Verificar atualizações' }))
    expect(await screen.findAllByText('Você está atualizado', toastText)).toHaveLength(1)
  })

  it('links to the update when one is found', async () => {
    const { dialog } = renderAbout({ canInstall: true, phase: 'available', version: '0.2.0', current: '0.1.0', notes: null, date: null })
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Atualização disponível: 0.2.0' }))
    expect(await screen.findByRole('dialog', { name: 'UnificaMail 0.2.0' })).toBeInTheDocument()
  })

  it('shows a failed check with a retry', async () => {
    const { client, dialog } = renderAbout({ canInstall: true, phase: 'failed', stage: 'check', version: null })
    expect(await within(dialog).findByText('Não foi possível verificar atualizações. Tente novamente mais tarde.')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }))
    expect(client.checkForUpdates).toHaveBeenCalledOnce()
  })

  it('shows stage-linked actions for downloading and ready states and opens installed notes', async () => {
    const { client, dialog, emit } = renderAbout({
      canInstall: true,
      phase: 'downloading',
      version: '0.2.0',
      current: '0.1.0',
      notes: '### 🩹 Fixed\n\n- Fix sync. / Corrige a sincronização. ([#9](https://github.com/marcosdemori/UnificaMail/pull/9))',
      date: null,
      downloaded: 45,
      total: 100,
      installedUpdate: {
        version: '0.1.0',
        current: '0.0.9',
        notes: '### 🚀 Feature\n\n- Hello. / Olá. ([#1](https://github.com/marcosdemori/UnificaMail/pull/1))',
        date: null,
      },
    })
    expect(await within(dialog).findByText('Baixando 0.2.0 (45%)…')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ver progresso' }))
    const progressDialog = await screen.findByRole('dialog', { name: 'UnificaMail 0.2.0' })
    await userEvent.click(within(progressDialog).getByRole('button', { name: /^(?:Fechar|Desativado)$/ }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'UnificaMail 0.2.0' })).not.toBeInTheDocument())

    await userEvent.click(within(dialog).getByRole('button', { name: 'Novidades' }))
    const notesDialog = await screen.findByRole('dialog', { name: 'Atualizado para o UnificaMail 0.1.0' })
    await userEvent.click(within(notesDialog).getAllByRole('button', { name: /^(?:Fechar|Desativado)$/ })[0])
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Atualizado para o UnificaMail 0.1.0' })).not.toBeInTheDocument())

    act(() => emit({ canInstall: true, phase: 'ready', version: '0.2.0', current: '0.1.0', notes: null, date: null }))
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Reiniciar agora' }))
    expect(client.restartToUpdate).toHaveBeenCalledOnce()
  })
})
