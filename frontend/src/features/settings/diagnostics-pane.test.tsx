import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { testClient } from '@/features/accounts/test-fixtures'
import { UpdaterProvider } from '@/features/updater/updater-provider'
import { UnificaMailClientError } from '@/lib/unificamail-client'
import { SettingsDialog, type SettingsSection } from './settings-dialog'

vi.mock('@/lib/host', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/host')>()), supports: () => true }))

const overview = {
  fileCount: 2,
  totalBytes: 2048,
  entryCount: 6,
  errorCount: 3,
  lastRecordedAt: '2026-12-16T10:03:00.000Z',
  lastErrorAt: '2026-12-16T10:02:00.000Z',
  recentErrors: [
    { timestamp: '2026-12-16T10:02:00.000Z', event: 'sync_failure', detail: 'network' },
    { timestamp: '2026-12-16T10:01:00.000Z', event: 'ui_failure', detail: 'readingPane' },
    { timestamp: '2026-12-16T10:00:30.000Z', event: 'remote_image_failure', detail: 'unsupportedType' },
  ],
}

function renderPane(client = testClient(), section: SettingsSection = 'diagnostics') {
  render(
    <UpdaterProvider client={client}>
      <SettingsDialog client={client} target={{ section }} onClose={() => undefined} />
    </UpdaterProvider>
  )
  return { client, dialog: screen.getByRole('dialog', { name: 'Configurações' }) }
}

afterEach(() => vi.restoreAllMocks())

describe('diagnostic logs settings page', () => {
  it('summarizes recorded events, lists recent errors and discloses exported fields on expand', async () => {
    const client = testClient()
    client.getDiagnosticsOverview.mockResolvedValue(overview)
    const { dialog } = renderPane(client)

    expect(within(dialog).getByRole('heading', { name: 'Logs de diagnóstico' })).toBeInTheDocument()
    expect(await within(dialog).findByText('Eventos de diagnóstico: 6 · Erros: 3')).toBeInTheDocument()
    expect(within(dialog).getByText(/uso atual: 2\.0 KB/)).toBeInTheDocument()
    expect(within(dialog).getByText('Falha na sincronização')).toBeInTheDocument()
    expect(within(dialog).getByText('network')).toBeInTheDocument()
    expect(within(dialog).getByText('Falha ao renderizar uma área da interface')).toBeInTheDocument()
    expect(within(dialog).getByText('readingPane')).toBeInTheDocument()
    expect(within(dialog).getByText('Falha ao carregar a imagem')).toBeInTheDocument()
    expect(within(dialog).getByText('unsupportedType')).toBeInTheDocument()

    // Field disclosure starts folded with a calm privacy summary, matching UnificaMail settings rhythm.
    expect(within(dialog).getByText('Sem conteúdo de e-mails, endereços ou credenciais')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: /Campos incluídos na exportação/ }))
    expect(within(dialog).getByText('Incluído')).toBeInTheDocument()
    expect(within(dialog).getByText(/Um identificador numérico aleatório da conta/)).toBeInTheDocument()
    expect(within(dialog).getByText(/valores de Content-Type de resposta permitidos/)).toBeInTheDocument()
    expect(within(dialog).getByText('Não incluído')).toBeInTheDocument()
    expect(within(dialog).getByText(/Senhas, códigos de autorização, frases secretas de sincronização e chaves de AI/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Assuntos, corpos, anexos e códigos de verificação das mensagens/)).toBeInTheDocument()
  })

  it('opens from About and returns to About without adding a top-level navigation item', async () => {
    const client = testClient()
    client.getDiagnosticsOverview.mockResolvedValue(overview)
    const { dialog } = renderPane(client, 'about')
    const nav = within(dialog).getByRole('navigation', { name: 'Configurações' })
    expect(within(nav).queryByRole('button', { name: 'Logs de diagnóstico' })).not.toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole('button', { name: /Logs de diagnóstico/ }))
    expect(within(dialog).getByRole('heading', { name: 'Logs de diagnóstico' })).toBeInTheDocument()
    expect(await within(dialog).findByText('Eventos de diagnóstico: 6 · Erros: 3')).toBeInTheDocument()

    const header = within(dialog).getByRole('heading', { name: 'Logs de diagnóstico' }).closest('header')!
    await userEvent.click(within(header).getByRole('button', { name: 'Sobre' }))
    expect(within(dialog).getByRole('heading', { name: 'Sobre' })).toBeInTheDocument()
  })

  it('copies a privacy-safe recent error summary to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    const client = testClient()
    client.getDiagnosticsOverview.mockResolvedValue(overview)
    const { dialog } = renderPane(client)

    await userEvent.click(await within(dialog).findByRole('button', { name: 'Copiar resumo' }))
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText.mock.calls[0][0]).toContain('sync_failure (network)')
    expect(writeText.mock.calls[0][0]).toContain('ui_failure (readingPane)')
    expect(writeText.mock.calls[0][0]).toContain('remote_image_failure (unsupportedType)')
    expect(await within(dialog).findByText('Resumo dos erros recentes copiado.')).toBeInTheDocument()
  })

  it('exports through the host save dialog and confirms when the file is saved', async () => {
    const client = testClient()
    client.getDiagnosticsOverview.mockResolvedValue(overview)
    const { dialog } = renderPane(client)

    const button = await within(dialog).findByRole('button', { name: 'Exportar logs de diagnóstico' })
    await userEvent.click(button)
    expect(client.exportDiagnostics).toHaveBeenCalledTimes(1)
    expect(await within(dialog).findByText('Logs de diagnóstico exportados.')).toBeInTheDocument()
  })

  it('stays quiet when the user cancels the save dialog', async () => {
    const client = testClient()
    client.getDiagnosticsOverview.mockResolvedValue(overview)
    client.exportDiagnostics.mockResolvedValue('cancelled')
    const { dialog } = renderPane(client)

    await userEvent.click(await within(dialog).findByRole('button', { name: 'Exportar logs de diagnóstico' }))
    expect(client.exportDiagnostics).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Exportar logs de diagnóstico' })).not.toBeDisabled())
    expect(within(dialog).queryByText('Logs de diagnóstico exportados.')).not.toBeInTheDocument()
  })

  it('reports export failure with a controlled message', async () => {
    const client = testClient()
    client.getDiagnosticsOverview.mockResolvedValue(overview)
    client.exportDiagnostics.mockRejectedValue(new UnificaMailClientError({ code: 'storageUnavailable', message: '', field: null }))
    const { dialog } = renderPane(client)

    await userEvent.click(await within(dialog).findByRole('button', { name: 'Exportar logs de diagnóstico' }))
    const alert = await within(dialog).findByRole('alert')
    expect(alert).toHaveTextContent('Não foi possível exportar os logs de diagnóstico')
    expect(alert).toHaveTextContent('Não foi possível acessar os dados locais. Verifique o espaço disponível e as permissões.')
    expect(within(dialog).queryByText('Logs de diagnóstico exportados.')).not.toBeInTheDocument()
  })

  it('offers nothing to copy or export when no diagnostic records exist yet', async () => {
    const client = testClient()
    client.getDiagnosticsOverview.mockResolvedValue({
      fileCount: 0, totalBytes: 0, entryCount: 0, errorCount: 0,
      lastRecordedAt: null, lastErrorAt: null, recentErrors: [],
    })
    const { dialog } = renderPane(client)

    expect(await within(dialog).findByText('Ainda não há registros de diagnóstico')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Exportar logs de diagnóstico' })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: 'Copiar resumo' })).toBeDisabled()
    expect(within(dialog).getByText('Nenhum erro registrado.')).toBeInTheDocument()
    expect(within(dialog).getByText('Nenhum')).toBeInTheDocument()
  })

  it('notes when only the newest errors are listed', async () => {
    const client = testClient()
    client.getDiagnosticsOverview.mockResolvedValue({ ...overview, errorCount: 12 })
    const { dialog } = renderPane(client)

    expect(await within(dialog).findByText('Mostrando apenas os últimos 3 erros; o arquivo exportado contém todos os registros de diagnóstico.')).toBeInTheDocument()
  })

  it('shows a readable failure and retries reading the logs', async () => {
    const client = testClient()
    client.getDiagnosticsOverview.mockRejectedValueOnce(new Error('io')).mockResolvedValueOnce(overview)
    const { dialog } = renderPane(client)

    expect(await within(dialog).findByText('Não foi possível ler os logs de diagnóstico')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }))
    expect(await within(dialog).findByText('Eventos de diagnóstico: 6 · Erros: 3')).toBeInTheDocument()
    expect(client.getDiagnosticsOverview).toHaveBeenCalledTimes(2)
  })
})
