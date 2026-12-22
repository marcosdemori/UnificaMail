import { DEFAULT_MAIL_SETTINGS } from '@/features/mail/mail-defaults'
import { DEFAULT_APPEARANCE } from '@/lib/appearance'
import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { testClient } from '@/features/accounts/test-fixtures'
import { ReceivingPane } from './receiving-pane'

const hostSupports = vi.hoisted(() => vi.fn((): boolean => true))
vi.mock('@/lib/host', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/host')>()),
  supports: hostSupports,
}))

function show(client = testClient(), desktop = true) {
  hostSupports.mockImplementation(() => desktop)
  const view = render(<ReceivingPane client={client} />)
  return { client, ...view }
}

describe('receiving settings', () => {
  it('defaults inboxView to focused and unreadCountsMainListOnly off and persists changes', async () => {
    const { client } = show()
    const viewGroup = await screen.findByRole('radiogroup', { name: 'Visualização padrão da caixa de entrada' })
    const focused = within(viewGroup).getByRole('radio', { name: /Caixa de entrada focada/ })
    const simple = within(viewGroup).getByRole('radio', { name: /Lista simples/ })
    const mainOnly = screen.getByRole('switch', { name: 'Contar apenas e-mails da lista principal nos emblemas de não lidos' })
    await waitFor(() => expect(focused).not.toHaveAttribute('aria-disabled', 'true'))
    expect(focused).toBeChecked()
    expect(simple).not.toBeChecked()
    expect(mainOnly).not.toBeChecked()

    await userEvent.click(simple)
    await waitFor(() => expect(simple).toBeChecked())
    expect(client.updateSettings).toHaveBeenLastCalledWith({ mail: { ...DEFAULT_MAIL_SETTINGS, inboxView: 'simple' } })

    await userEvent.click(mainOnly)
    await waitFor(() => expect(mainOnly).toBeChecked())
    expect(client.updateSettings).toHaveBeenLastCalledWith({
      mail: { ...DEFAULT_MAIL_SETTINGS, inboxView: 'simple', unreadCountsMainListOnly: true },
    })
  })

  it('defaults offlineWindow to off, persists range changes, hints when exceeding syncWindow, and toggles the offline marker', async () => {
    const { client, unmount } = show()
    const offlineSelect = await screen.findByRole('combobox', { name: 'Baixar mensagens para leitura offline' })
    const offlineMarker = screen.getByRole('switch', { name: 'Mostrar marcador offline' })
    await waitFor(() => expect(offlineSelect).toBeEnabled())
    expect(offlineSelect).toHaveTextContent('Somente ao abrir')
    expect(offlineMarker).toBeChecked()

    await userEvent.click(offlineSelect)
    await userEvent.click(await screen.findByRole('option', { name: 'Últimos 90 dias' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      mail: { ...DEFAULT_MAIL_SETTINGS, offlineWindow: 'days90' },
    }))
    expect(await screen.findByText(/Somente as mensagens já sincronizadas/)).toBeInTheDocument()

    await userEvent.click(offlineMarker)
    await waitFor(() => expect(offlineMarker).not.toBeChecked())
    expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, showOfflineMarker: false },
    })

    unmount()
    show(client)
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Baixar mensagens para leitura offline' })).toHaveTextContent('Últimos 90 dias'))
    expect(screen.getByRole('switch', { name: 'Mostrar marcador offline' })).not.toBeChecked()
  })

  it('defaults auto-mark-as-read on, mark-read-on-archive-or-delete off, and rolls back failed saves', async () => {
    const { client, unmount } = show()
    const autoRead = await screen.findByRole('switch', { name: 'Marcar mensagens como lidas automaticamente ao abrir' })
    const markOnMove = screen.getByRole('switch', { name: 'Marcar como lida ao arquivar ou excluir' })
    await waitFor(() => expect(autoRead).not.toBeDisabled())
    expect(autoRead).toBeChecked()
    expect(markOnMove).not.toBeChecked()

    await userEvent.click(autoRead)
    await waitFor(() => expect(autoRead).not.toBeChecked())
    expect(client.updateSettings).toHaveBeenLastCalledWith({ mail: { ...DEFAULT_MAIL_SETTINGS, autoMarkAsRead: false } })

    await userEvent.click(markOnMove)
    await waitFor(() => expect(markOnMove).toBeChecked())
    expect(client.updateSettings).toHaveBeenLastCalledWith({
      mail: { ...DEFAULT_MAIL_SETTINGS, autoMarkAsRead: false, markReadOnArchiveOrDelete: true },
    })

    client.updateSettings.mockRejectedValueOnce(new Error('save failed'))
    await userEvent.click(autoRead)
    expect(await screen.findByText('Não foi possível salvar as configurações')).toBeInTheDocument()
    expect(autoRead).not.toBeChecked()

    unmount()
    show(client)
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Marcar mensagens como lidas automaticamente ao abrir' })).not.toBeChecked())
    expect(screen.getByRole('switch', { name: 'Marcar como lida ao arquivar ou excluir' })).toBeChecked()
  })

  it('saves conversation order and attachment display mode with live preview', async () => {
    const { client } = show()
    const orderGroup = await screen.findByRole('radiogroup', { name: 'Ordem das mensagens na conversa' })
    await waitFor(() => expect(within(orderGroup).getByRole('radio', { name: /^(?:Mais recentes no final|Mais recentes na parte inferior)$/ })).toBeChecked())
    await userEvent.click(within(orderGroup).getByRole('radio', { name: 'Mais recentes no topo' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, threadOrder: 'newestFirst' },
    }))

    const expandGroup = screen.getByRole('radiogroup', { name: 'Mensagens expandidas por padrão' })
    expect(within(expandGroup).getByRole('radio', { name: /^(?:Todos os e-mails|Todas as mensagens)$/ })).toBeChecked()
    await userEvent.click(within(expandGroup).getByRole('radio', { name: 'Não lidas e mais recente' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, threadOrder: 'newestFirst', threadExpand: 'unreadAndLatest' },
    }))

    const posGroup = screen.getByRole('radiogroup', { name: 'Posição dos anexos' })
    expect(within(posGroup).getByRole('radio', { name: 'Abaixo da mensagem' })).toBeChecked()
    await userEvent.click(within(posGroup).getByRole('radio', { name: 'Acima da mensagem' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, threadOrder: 'newestFirst', threadExpand: 'unreadAndLatest', attachmentPosition: 'top' },
    }))

    const attachGroup = screen.getByRole('radiogroup', { name: 'Exibição de anexos' })
    expect(within(attachGroup).getByRole('radio', { name: 'Lista completa' })).toBeChecked()
    await userEvent.click(within(attachGroup).getByRole('radio', { name: /^(?:Compacto|Compacta)$/ }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({
      appearance: { ...DEFAULT_APPEARANCE, threadOrder: 'newestFirst', threadExpand: 'unreadAndLatest', attachmentPosition: 'top', attachmentDisplay: 'compact' },
    }))
    expect(screen.getByRole('button', { name: 'Ver todos' })).toBeInTheDocument()
  })

  it('picks, toggles per-file prompting, and clears the default attachment download folder', async () => {
    const { client } = show()
    const askSwitch = await screen.findByRole('switch', { name: 'Perguntar onde salvar cada arquivo' })
    const chooseButton = screen.getByRole('button', { name: 'Escolher pasta…' })
    await waitFor(() => expect(chooseButton).not.toBeDisabled())
    expect(screen.getByText('Não definida — perguntar onde salvar cada anexo.')).toBeInTheDocument()
    expect(askSwitch).toBeChecked()
    expect(askSwitch).toHaveAttribute('aria-disabled', 'true')
    expect(screen.queryByRole('button', { name: 'Limpar' })).not.toBeInTheDocument()

    await userEvent.click(chooseButton)
    expect(client.pickDownloadDirectory).toHaveBeenCalledOnce()
    expect(await screen.findByText('/Users/test/Downloads')).toBeInTheDocument()
    await waitFor(() => expect(askSwitch).not.toBeChecked())
    expect(askSwitch).not.toHaveAttribute('aria-disabled', 'true')

    await userEvent.click(askSwitch)
    await waitFor(() => expect(askSwitch).toBeChecked())
    expect(client.updateSettings).toHaveBeenLastCalledWith({
      general: expect.objectContaining({
        downloadDirectory: '/Users/test/Downloads',
        askDownloadLocation: true,
      }),
    })

    await userEvent.click(screen.getByRole('button', { name: 'Limpar' }))
    expect(client.clearDownloadDirectory).toHaveBeenCalledOnce()
    expect(await screen.findByText('Não definida — perguntar onde salvar cada anexo.')).toBeInTheDocument()
    await waitFor(() => expect(askSwitch).toHaveAttribute('aria-disabled', 'true'))
    expect(askSwitch).toBeChecked()
  })

  it('hides the desktop download folder controls on a browser host while keeping attachment display', async () => {
    show(testClient(), false)
    await screen.findByRole('radiogroup', { name: 'Exibição de anexos' })
    expect(screen.queryByRole('button', { name: 'Escolher pasta…' })).not.toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: 'Perguntar onde salvar cada arquivo' })).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Baixar mensagens para leitura offline' })).toBeInTheDocument()
  })

  it('shows a centered load error with retry when settings fail to load', async () => {
    const client = testClient()
    client.getSettings.mockRejectedValueOnce(new Error('disk offline'))
    show(client)
    expect(await screen.findByText('Não é possível carregar as configurações')).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Visualização padrão da caixa de entrada' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    const viewGroup = await screen.findByRole('radiogroup', { name: 'Visualização padrão da caixa de entrada' })
    expect(within(viewGroup).getByRole('radio', { name: /Caixa de entrada focada/ })).toBeChecked()
  })
})
