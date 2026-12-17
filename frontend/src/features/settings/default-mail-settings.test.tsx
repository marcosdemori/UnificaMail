import { act, render, screen, waitFor } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { testClient } from '@/features/accounts/test-fixtures'
import { UnificaMailClientError } from '@/lib/unificamail-client'
import { DefaultMailSettings } from './default-mail-settings'

describe('default email app settings', () => {
  it('shows set-default button when not default and updates to current default on direct set', async () => {
    const client = testClient()
    render(<DefaultMailSettings client={client} />)
    const button = await screen.findByRole('button', { name: /^(?:Definir como padrão|Tornar padrão)$/ })
    await waitFor(() => expect(button).toBeEnabled())
    await userEvent.click(button)
    expect(client.setDefaultMailClient).toHaveBeenCalledOnce()
    expect(await screen.findByText('Padrão')).toBeInTheDocument()
  })

  it('opens system settings with a guidance note on Windows and refreshes on window focus', async () => {
    const client = testClient()
    client.getDefaultMailClient.mockResolvedValue({
      isDefault: false,
      available: true,
      opensSystemSettings: true,
    })
    client.setDefaultMailClient.mockResolvedValue({
      isDefault: false,
      available: true,
      opensSystemSettings: true,
    })
    render(<DefaultMailSettings client={client} />)
    const button = await screen.findByRole('button', { name: 'Escolher nas Configurações do sistema…' })
    await waitFor(() => expect(button).toBeEnabled())
    await userEvent.click(button)
    expect(await screen.findByText(/As Configurações do sistema foram abertas em Aplicativos padrão/)).toBeInTheDocument()

    client.getDefaultMailClient.mockResolvedValue({
      isDefault: true,
      available: true,
      opensSystemSettings: true,
    })
    act(() => { window.dispatchEvent(new Event('focus')) })
    expect(await screen.findByText('Padrão')).toBeInTheDocument()
    expect(screen.queryByText(/As Configurações do sistema foram abertas em Aplicativos padrão/)).not.toBeInTheDocument()
  })

  it('reports unreadable status as unknown and allows retry', async () => {
    const client = testClient()
    client.getDefaultMailClient.mockRejectedValue(new Error('OS error'))
    render(<DefaultMailSettings client={client} />)
    expect(await screen.findByText('Não foi possível confirmar o status atual.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^(?:Definir como padrão|Tornar padrão)$/ })).toBeDisabled()
    client.getDefaultMailClient.mockResolvedValue({
      isDefault: true,
      available: true,
      opensSystemSettings: false,
    })
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByText('Padrão')).toBeInTheDocument()
  })

  it('re-reads actual state after a failed update and displays controlled error text', async () => {
    const client = testClient()
    client.setDefaultMailClient.mockImplementation(async () => {
      client.getDefaultMailClient.mockResolvedValue({
        isDefault: false,
        available: true,
        opensSystemSettings: false,
      })
      throw new UnificaMailClientError({ code: 'storageUnavailable', field: 'defaultMail', message: '/private/raw OS path' })
    })
    render(<DefaultMailSettings client={client} />)
    const button = await screen.findByRole('button', { name: /^(?:Definir como padrão|Tornar padrão)$/ })
    await waitFor(() => expect(button).toBeEnabled())
    await userEvent.click(button)
    expect(await screen.findByText('Não foi possível alterar o aplicativo de e-mail padrão')).toBeInTheDocument()
    expect(screen.queryByText(/raw OS path/)).not.toBeInTheDocument()

    // Once the user completes the change in OS Settings and focuses the window,
    // the stale mutation error disappears.
    client.getDefaultMailClient.mockResolvedValue({
      isDefault: true,
      available: true,
      opensSystemSettings: false,
    })
    act(() => { window.dispatchEvent(new Event('focus')) })
    expect(await screen.findByText('Padrão')).toBeInTheDocument()
    expect(screen.queryByText('Não foi possível alterar o aplicativo de e-mail padrão')).not.toBeInTheDocument()
  })

  it('disables registration action when unavailable in development or preview', async () => {
    const client = testClient()
    client.getDefaultMailClient.mockResolvedValue({
      isDefault: false,
      available: false,
      opensSystemSettings: false,
    })
    render(<DefaultMailSettings client={client} />)
    expect(await screen.findByText(/Configure o aplicativo de e-mail padrão em uma cópia instalada do UnificaMail/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^(?:Definir como padrão|Tornar padrão)$/ })).toBeDisabled()
  })
})
