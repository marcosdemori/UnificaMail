import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { testClient } from '@/features/accounts/test-fixtures'
import { SHORTCUTS } from '@/features/mail/shortcuts'
import { useProvideSettingsShortcut } from '@/features/app-menu/commands'
import { ShortcutsPane } from './shortcuts-pane'

function WithSettingsShortcut({ available, children }: { available: boolean; children: React.ReactNode }) {
  useProvideSettingsShortcut(available)
  return children
}

describe('keyboard shortcut settings', () => {
  it('lists every shortcut by group and turns the single keys off and on', async () => {
    const client = testClient()
    const user = userEvent.setup()
    const { container } = render(<WithSettingsShortcut available><ShortcutsPane client={client} /></WithSettingsShortcut>)
    const toggle = await screen.findByRole('switch', { name: 'Atalhos de tecla única' })
    await waitFor(() => expect(toggle).not.toBeDisabled())
    expect(toggle).toBeChecked()
    expect(screen.getByText(/E para arquivar ou S para marcar com estrela/)).toBeInTheDocument()
    for (const name of ['Navegar', 'Agir', 'Responder']) expect(screen.getByRole('heading', { name })).toBeInTheDocument()
    const listed = [...container.querySelectorAll('[data-shortcut]')].map((row) => row.getAttribute('data-shortcut'))
    expect(listed).toEqual(SHORTCUTS.map((item) => item.id))
    expect(container.querySelector('[data-off]')).toBeNull()

    await user.click(toggle)
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({ general: { language: 'pt-BR', autoUpdate: true, updateSource: 'github', closeBehavior: 'ask', releaseUiInBackground: false, showMenuBarIcon: true, hideDockInBackground: false, silentStart: false, singleKeyShortcuts: false, startupView: 'inbox', downloadDirectory: null, askDownloadLocation: true } }))
    await waitFor(() => expect(toggle).not.toBeChecked())
    expect(screen.getByText('Os atalhos de tecla única estão desativados. Atalhos com tecla modificadora e Esc continuam funcionando.')).toBeInTheDocument()
    const off = [...container.querySelectorAll('[data-off]')].map((row) => row.getAttribute('data-shortcut'))
    expect(off).toEqual(SHORTCUTS.filter((item) => item.singleKey).map((item) => item.id))
    // Modifier shortcuts stay as they are.
    const compose = container.querySelector<HTMLElement>('[data-shortcut="compose"]')!
    expect(compose).not.toHaveAttribute('data-off')
    expect(within(compose).getByText('N')).toBeInTheDocument()
    expect(within(container.querySelector<HTMLElement>('[data-shortcut="archive"]')!).getByText('(desativado)')).toBeInTheDocument()

    await waitFor(() => expect(toggle).not.toBeDisabled())
    await user.click(toggle)
    await waitFor(() => expect(client.updateSettings).toHaveBeenLastCalledWith({ general: expect.objectContaining({ singleKeyShortcuts: true, startupView: 'inbox' }) }))
    await waitFor(() => expect(container.querySelector('[data-off]')).toBeNull())
  })

  it('leaves Settings out when no app menu handles its shortcut', async () => {
    const { container } = render(<WithSettingsShortcut available={false}><ShortcutsPane client={testClient()} /></WithSettingsShortcut>)
    await screen.findByRole('switch', { name: 'Atalhos de tecla única' })
    expect(container.querySelector('[data-shortcut="compose"]')).not.toBeNull()
    expect(container.querySelector('[data-shortcut="settings"]')).toBeNull()
  })
})
