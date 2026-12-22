import { DEFAULT_MAIL_SETTINGS } from '@/features/mail/mail-defaults'
import { render, screen, waitFor } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { testClient } from '@/features/accounts/test-fixtures'
import { MailEnhancementsPane } from './mail-enhancements-pane'

describe('mail enhancement settings', () => {
  it('saves each swipe direction independently and restores it when settings reopen', async () => {
    const client = testClient()
    const { unmount } = render(<MailEnhancementsPane client={client} />)
    const left = screen.getByRole('combobox', { name: 'Deslizar para a esquerda' })
    await waitFor(() => expect(left).toBeEnabled())
    await userEvent.click(left)
    await userEvent.click(await screen.findByRole('option', { name: 'Tradução por AI' }))
    await waitFor(() => expect(left).toHaveTextContent('Tradução por AI'))
    unmount()
    render(<MailEnhancementsPane client={client} />)
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Deslizar para a esquerda' })).toHaveTextContent('Tradução por AI'))
    expect(screen.getByRole('combobox', { name: 'Deslizar para a direita' })).toHaveTextContent('Alternar lida / não lida')
  })

  it('opts into automatic copying independently of notifications and cleanup', async () => {
    const client = testClient()
    const initial = await client.getSettings()
    await client.updateSettings({ notifications: { ...initial.settings.notifications, enabled: false, showPreview: false } })
    render(<MailEnhancementsPane client={client} />)
    const toggle = await screen.findByRole('switch', { name: 'Copiar códigos de verificação recebidos automaticamente' })
    await waitFor(() => expect(toggle).not.toBeDisabled())
    expect(toggle).not.toBeChecked()
    await userEvent.click(toggle)
    await waitFor(() => expect(toggle).toBeChecked())
    const settings = (await client.getSettings()).settings
    expect(settings.mail.autoCopyVerificationCodes).toBe(true)
    expect(settings.mail.trashVerificationMailAfterCopy).toBe(false)
    expect(settings.notifications.enabled).toBe(false)
    expect(settings.notifications.showPreview).toBe(false)
    await userEvent.click(toggle)
    await waitFor(() => expect(toggle).not.toBeChecked())
  })

  it('keeps automatic copying off when saving fails', async () => {
    const client = testClient()
    client.updateSettings.mockRejectedValueOnce(new Error('save failed'))
    render(<MailEnhancementsPane client={client} />)
    const toggle = await screen.findByRole('switch', { name: 'Copiar códigos de verificação recebidos automaticamente' })
    await waitFor(() => expect(toggle).not.toBeDisabled())
    await userEvent.click(toggle)
    expect(await screen.findByText('Não foi possível salvar as configurações')).toBeInTheDocument()
    expect(toggle).not.toBeChecked()
    expect((await client.getSettings()).settings.mail.autoCopyVerificationCodes).toBe(false)
  })

  it('defaults verification cleanup off and saves it independently of notifications', async () => {
    const client = testClient()
    const initial = await client.getSettings()
    await client.updateSettings({ notifications: { ...initial.settings.notifications, enabled: false } })
    client.updateSettings.mockClear()
    render(<MailEnhancementsPane client={client} />)
    const toggle = await screen.findByRole('switch', { name: 'Mover e-mail para a Lixeira após copiar um código' })
    await waitFor(() => expect(toggle).not.toBeDisabled())
    expect(toggle).not.toBeChecked()
    expect(screen.getByText(/nunca exclui permanentemente/)).toBeInTheDocument()
    await userEvent.click(toggle)
    await waitFor(() => expect(toggle).toBeChecked())
    expect(client.updateSettings).toHaveBeenLastCalledWith({ mail: { ...DEFAULT_MAIL_SETTINGS, trashVerificationMailAfterCopy: true } })
    expect((await client.getSettings()).settings.notifications.enabled).toBe(false)
  })

  it('keeps verification cleanup off when saving fails', async () => {
    const client = testClient()
    client.updateSettings.mockRejectedValueOnce(new Error('save failed'))
    render(<MailEnhancementsPane client={client} />)
    const toggle = await screen.findByRole('switch', { name: 'Mover e-mail para a Lixeira após copiar um código' })
    await waitFor(() => expect(toggle).not.toBeDisabled())
    await userEvent.click(toggle)
    expect(await screen.findByText('Não foi possível salvar as configurações')).toBeInTheDocument()
    expect(toggle).not.toBeChecked()
    expect((await client.getSettings()).settings.mail.trashVerificationMailAfterCopy).toBe(false)
  })

  it('defaults the bottom quick reply bar on and persists turning it off', async () => {
    const client = testClient()
    const { unmount } = render(<MailEnhancementsPane client={client} />)
    const toggle = await screen.findByRole('switch', { name: 'Mostrar Responder, Responder a todos e Encaminhar abaixo do cartão da mensagem' })
    await waitFor(() => expect(toggle).not.toBeDisabled())
    expect(toggle).toBeChecked()
    await userEvent.click(toggle)
    await waitFor(() => expect(toggle).not.toBeChecked())
    expect(client.updateSettings).toHaveBeenLastCalledWith({ mail: { ...DEFAULT_MAIL_SETTINGS, quickReplyBar: false } })
    unmount()
    render(<MailEnhancementsPane client={client} />)
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Mostrar Responder, Responder a todos e Encaminhar abaixo do cartão da mensagem' })).not.toBeChecked())
  })

  it('defaults action items detection on and persists turning it off', async () => {
    const client = testClient()
    const { unmount } = render(<MailEnhancementsPane client={client} />)
    const toggle = await screen.findByRole('switch', { name: 'Destacar datas e tarefas no corpo das mensagens' })
    await waitFor(() => expect(toggle).not.toBeDisabled())
    expect(toggle).toBeChecked()
    await userEvent.click(toggle)
    await waitFor(() => expect(toggle).not.toBeChecked())
    expect(client.updateSettings).toHaveBeenLastCalledWith({ mail: { ...DEFAULT_MAIL_SETTINGS, detectActionItems: false } })
    unmount()
    render(<MailEnhancementsPane client={client} />)
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Destacar datas e tarefas no corpo das mensagens' })).not.toBeChecked())
  })
})
