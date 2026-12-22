import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@/test/render'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import { FloatingComposer } from '@/features/outbox/floating-composer'
import { TooltipProvider } from '@/components/ui/tooltip'
import { WebInstanceSecurityContext } from '@/features/web-auth/web-instance-security-context'
import { UpdaterProvider } from '@/features/updater/updater-provider'
import { AboutPane } from './about-pane'
import { ComposePane } from './compose-pane'
import { NetworkPane } from './network-pane'
import { NotificationsPane } from './notifications-pane'

vi.mock('@/lib/host', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/host')>()),
  supports: () => false,
}))

const originalNotification = Object.getOwnPropertyDescriptor(window, 'Notification')

afterEach(() => {
  if (originalNotification) Object.defineProperty(window, 'Notification', originalNotification)
  else Reflect.deleteProperty(window, 'Notification')
  vi.restoreAllMocks()
})

describe('Web host-scoped settings panes', () => {
  it('hides desktop updater/sound controls and shows Web permission, tab badge, modal labels, and proxy notice', async () => {
    class FakeNotification {
      static permission: NotificationPermission = 'default'
      static requestPermission = vi.fn(async () => 'granted' as NotificationPermission)
    }
    Object.defineProperty(window, 'Notification', { configurable: true, value: FakeNotification })

    const client = testClient([exampleAccount()])

    const aboutView = render(<UpdaterProvider client={client}><AboutPane client={client} /></UpdaterProvider>)
    expect(screen.getByText('Instância auto-hospedada')).toBeInTheDocument()
    expect(screen.queryByText('Atualizações automáticas')).not.toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Verificar atualizações' })).toBeInTheDocument()
    aboutView.unmount()

    const composeView = render(<ComposePane client={client} />)
    expect(await screen.findByRole('radio', { name: 'Flutuante' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Painel de leitura' })).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Nova janela' })).not.toBeInTheDocument()
    composeView.unmount()

    const notifView = render(<NotificationsPane client={client} />)
    expect(await screen.findByText('Permissão de notificações do navegador')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Permitir notificações' })).toBeInTheDocument()
    expect(screen.getByText('Contagem de não lidas na aba do navegador')).toBeInTheDocument()
    expect(screen.queryByLabelText('Som')).not.toBeInTheDocument()
    notifView.unmount()

    render(
      <WebInstanceSecurityContext.Provider
        value={{
          remoteMcpEnabled: false,
          mcpOAuthMode: 'disabled',
          mcpOAuthDcrEnabled: false,
          mcpOAuthDcrAllowedHosts: [],
          allowPrivateOutbound: false,
          allowedPrivateHosts: [],
          allowCustomProxies: false,
        }}
      >
        <NetworkPane client={client} />
      </WebInstanceSecurityContext.Provider>,
    )
    expect(await screen.findByText(/Proxies de saída personalizados estão desativados nesta instância/)).toBeInTheDocument()
    expect(screen.getByText('Segue a configuração de rede de saída padrão do host do servidor.')).toBeInTheDocument()
  })

  it('hides the desktop pop-out button in FloatingComposer on Web', () => {
    const account = exampleAccount()
    const client = testClient([account])
    render(
      <TooltipProvider>
        <FloatingComposer
          client={client}
          accounts={[account]}
          inline={{
            current: { draftId: 'draft-web-floating', fresh: false, surface: 'floating', key: 1 },
            minimized: false,
            setMinimized: vi.fn(),
            busy: false,
            controllerRef: { current: null },
            draftId: () => 'draft-web-floating',
            surface: () => 'floating',
            show: vi.fn(),
            reveal: vi.fn(),
            switchSurface: vi.fn().mockResolvedValue(true),
            leave: vi.fn().mockResolvedValue(true),
            popOut: vi.fn().mockResolvedValue(true),
            close: vi.fn(),
          }}
        />
      </TooltipProvider>,
    )

    expect(screen.getByRole('button', { name: 'Minimizar' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Expandir' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Abrir em nova janela' })).not.toBeInTheDocument()
  })
})
