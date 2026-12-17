import { act, render, screen, waitFor } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { StartupGate } from './startup-gate'
import { testClient } from '@/features/accounts/test-fixtures'
import type { UnificaMailClient } from '@/lib/unificamail-client'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

describe('startup gate', () => {
  it('does not query or emulate a host when rendered in a browser', () => {
    const client = { ...testClient(), available: false }
    render(<StartupGate client={client} />)
    expect(screen.getByText('Recursos de desktop indisponíveis')).toBeInTheDocument()
    expect(client.getStartupStatus).not.toHaveBeenCalled()
    expect(client.listAccounts).not.toHaveBeenCalled()
  })

  it('keeps account UI unmounted until the host reports ready', async () => {
    const pending = deferred<Awaited<ReturnType<UnificaMailClient['getStartupStatus']>>>()
    const client = testClient()
    client.getStartupStatus.mockReturnValueOnce(pending.promise)
    render(<StartupGate client={client}><span>ready content</span></StartupGate>)

    const status = screen.getByRole('status', { name: 'Inicializando dados locais' })
    expect(status).toBeInTheDocument()
    expect(status.querySelector('img[src$="logo.svg"]')).toBeInTheDocument()
    expect(status.textContent).toBe('')
    expect(screen.queryByText('ready content')).not.toBeInTheDocument()
    expect(client.listAccounts).not.toHaveBeenCalled()
    await act(async () => { pending.resolve({ state: 'ready', revision: 1 }) })
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Boas-vindas ao UnificaMail' })).toBeInTheDocument())
    expect(screen.getByText('ready content')).toBeInTheDocument()
    expect(client.listAccounts).toHaveBeenCalledTimes(1)
  })

  it('polls an initializing host and stops after ready', async () => {
    const client = testClient([], { state: 'initializing', revision: 1 })
    client.getStartupStatus
      .mockResolvedValueOnce({ state: 'initializing', revision: 1 })
      .mockResolvedValueOnce({ state: 'ready', revision: 2 })
    render(<StartupGate client={client} />)
    await waitFor(() => expect(client.getStartupStatus).toHaveBeenCalledTimes(1))
    await new Promise((resolve) => setTimeout(resolve, 550))
    await waitFor(() => expect(client.getStartupStatus).toHaveBeenCalledTimes(2))
    expect(await screen.findByRole('heading', { level: 1, name: 'Boas-vindas ao UnificaMail' })).toBeInTheDocument()
    await new Promise((resolve) => setTimeout(resolve, 550))
    expect(client.getStartupStatus).toHaveBeenCalledTimes(2)
  })

  it('does not repeat a retry when its response is lost', async () => {
    const client = testClient([], { state: 'failed', revision: 1, canRetry: true, error: { code: 'storageUnavailable', message: 'Os dados locais estão temporariamente indisponíveis.', field: null } })
    client.getStartupStatus
      .mockResolvedValueOnce({ state: 'failed', revision: 1, canRetry: true, error: { code: 'storageUnavailable', message: 'Os dados locais estão temporariamente indisponíveis.', field: null } })
      .mockResolvedValueOnce({ state: 'failed', revision: 2, canRetry: true, error: { code: 'storageUnavailable', message: 'Os dados locais estão temporariamente indisponíveis.', field: null } })
    client.retryStartup.mockRejectedValueOnce(new Error('transport lost'))
    render(<StartupGate client={client} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Tentar inicializar novamente' }))
    await waitFor(() => expect(client.getStartupStatus).toHaveBeenCalledTimes(2))
    expect(client.retryStartup).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Tentar inicializar novamente' })).toBeInTheDocument()
  })

  it('drops a stale lower revision returned by a retry', async () => {
    const client = testClient([], { state: 'failed', revision: 3, canRetry: true, error: { code: 'storageUnavailable', message: 'Erro atual.', field: null } })
    client.getStartupStatus.mockResolvedValueOnce({ state: 'failed', revision: 3, canRetry: true, error: { code: 'storageUnavailable', message: 'Erro atual.', field: null } })
    client.retryStartup.mockResolvedValueOnce({ state: 'failed', revision: 2, canRetry: true, error: { code: 'internal', message: 'Erro antigo.', field: null } })
    render(<StartupGate client={client} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Tentar inicializar novamente' }))
    await waitFor(() => expect(client.retryStartup).toHaveBeenCalledTimes(1))
    expect(screen.getByText('Não foi possível acessar os dados locais. Verifique o espaço disponível e as permissões.')).toBeInTheDocument()
    expect(screen.queryByText('Não foi possível concluir a ação. Tente novamente.')).not.toBeInTheDocument()
  })
})
