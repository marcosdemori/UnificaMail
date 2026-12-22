import { act, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Toaster } from '@/components/ui/toast'
import { testClient } from '@/features/accounts/test-fixtures'
import { SettingsDialog } from '@/features/settings/settings-dialog'
import { withTitleBar } from '@/test/title-bar'
import { UpdaterProvider } from './updater-provider'
import { UpdaterTitleBar } from './updater-title-bar'
import type { UpdateSnapshot } from './types'

vi.mock('@/lib/host', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/host')>()),
  transport: 'http',
  supports: () => false,
}))

const idle: UpdateSnapshot = { canInstall: false, phase: 'idle' }
const available: UpdateSnapshot = {
  canInstall: false,
  phase: 'available',
  version: '0.10.0',
  current: '0.9.7',
  notes: '- Faster sync',
  date: 1767254400,
}

const toastText = { selector: '[data-slot="toast"] *' }

function setupTitleBar(initial: UpdateSnapshot) {
  const client = testClient()
  client.getUpdateState.mockResolvedValue(initial)
  const state: { emit: (next: UpdateSnapshot) => void } = { emit: () => undefined }
  client.onUpdateState.mockImplementation((listener) => {
    state.emit = listener
    return () => undefined
  })
  render(withTitleBar(
    <>
      <Toaster />
      <UpdaterProvider client={client}>
        <UpdaterTitleBar client={client} />
      </UpdaterProvider>
    </>,
  ))
  return { client, emit: (next: UpdateSnapshot) => state.emit(next) }
}

describe('the self-hosted Web update notice', () => {
  it('marks the title bar and opens a read-only GitHub dialog without toasting', async () => {
    const { client, emit } = setupTitleBar(idle)
    await waitFor(() => expect(client.getUpdateState).toHaveBeenCalled())

    act(() => emit(available))
    const button = await screen.findByRole('button', { name: 'O UnificaMail 0.10.0 está disponível' })
    expect(screen.queryByRole('dialog', { name: 'UnificaMail 0.10.0' })).not.toBeInTheDocument()
    expect(screen.queryByText('O UnificaMail 0.10.0 está disponível', toastText)).not.toBeInTheDocument()

    await userEvent.click(button)
    const dialog = await screen.findByRole('dialog', { name: 'UnificaMail 0.10.0' })
    expect(within(dialog).getByText('Faster sync')).toBeInTheDocument()
    expect(within(dialog).getByText('0.9.7 → 0.10.0')).toBeInTheDocument()
    expect(within(dialog).getByText('Você está usando uma instância self-hosted do UnificaMail Web. As atualizações do servidor são gerenciadas pelo administrador da instância por meio de upgrades de imagem de contêiner ou de binário.')).toBeInTheDocument()
    for (const name of ['Atualizar agora', 'Baixar atualização', 'Reiniciar agora', 'Depois (instalar ao sair)', 'Cancelar download', 'Continuar em segundo plano', 'Depois']) {
      expect(within(dialog).queryByRole('button', { name }), name).not.toBeInTheDocument()
    }

    await userEvent.click(within(dialog).getByRole('button', { name: 'Ver no GitHub' }))
    expect(client.openExternalLink).toHaveBeenCalledWith('https://github.com/marcosdemori/UnificaMail/releases/tag/v0.10.0')
    expect(client.downloadUpdate).not.toHaveBeenCalled()
    expect(client.restartToUpdate).not.toHaveBeenCalled()
    expect(client.checkForUpdates).not.toHaveBeenCalled()
  })

  it('shows the title-bar button for an already available version without an automatic toast or modal', async () => {
    const { client } = setupTitleBar(available)
    expect(await screen.findByRole('button', { name: 'O UnificaMail 0.10.0 está disponível' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'UnificaMail 0.10.0' })).not.toBeInTheDocument()
    expect(screen.queryByText('O UnificaMail 0.10.0 está disponível', toastText)).not.toBeInTheDocument()
    expect(client.checkForUpdates).not.toHaveBeenCalled()
  })

  it('keeps the self-hosted About hint and checks for updates from the About page', async () => {
    const client = testClient()
    client.getUpdateState.mockResolvedValue(idle)
    client.checkForUpdates.mockResolvedValue(available)
    render(
      <>
        <Toaster />
        <UpdaterProvider client={client}>
          <SettingsDialog client={client} target={{ section: 'about' }} onClose={() => undefined} />
        </UpdaterProvider>
      </>,
    )
    const settings = await screen.findByRole('dialog', { name: 'Configurações' })
    expect(within(settings).getByText(/instância auto-hospedada do UnificaMail Web/)).toBeInTheDocument()
    expect(within(settings).queryByRole('switch', { name: 'Atualizações automáticas' })).not.toBeInTheDocument()

    await userEvent.click(within(settings).getByRole('button', { name: 'Verificar atualizações' }))
    expect(client.checkForUpdates).toHaveBeenCalledOnce()
    const dialog = await screen.findByRole('dialog', { name: 'UnificaMail 0.10.0' })
    expect(within(dialog).getByRole('button', { name: 'Ver no GitHub' })).toBeInTheDocument()
    expect(await within(settings).findByText('Atualização disponível: 0.10.0')).toBeInTheDocument()
    await userEvent.click(within(dialog).getAllByRole('button', { name: 'Fechar' })[0])
    await userEvent.click(await within(settings).findByRole('button', { name: 'Ver atualização' }))
    expect(await screen.findByRole('dialog', { name: 'UnificaMail 0.10.0' })).toBeInTheDocument()
  })

  it('reports up to date on the self-hosted About page after a manual check', async () => {
    const client = testClient()
    client.getUpdateState.mockResolvedValue(idle)
    client.checkForUpdates.mockResolvedValue(idle)
    render(
      <>
        <Toaster />
        <UpdaterProvider client={client}>
          <SettingsDialog client={client} target={{ section: 'about' }} onClose={() => undefined} />
        </UpdaterProvider>
      </>,
    )
    const settings = await screen.findByRole('dialog', { name: 'Configurações' })
    await userEvent.click(within(settings).getByRole('button', { name: 'Verificar atualizações' }))
    expect(await within(settings).findByText('Você está atualizado')).toBeInTheDocument()
  })
})
