import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import { DEFAULT_NOW } from '@/features/now/modules/defaults'
import { NOW_AMBIENT_KEY, NOW_AMBIENT_SCENE_KEY } from '@/features/now/ambient/preference'
import type { NowSettings } from '@/generated/accounts'
import { SettingsDialog } from './settings-dialog'

const lastNow = (client: ReturnType<typeof testClient>) => client.updateSettings.mock.lastCall?.[0].now

async function renderPane(now?: Partial<NowSettings>) {
  const client = testClient([exampleAccount()])
  client.listFolders.mockResolvedValue([])
  if (now) await client.updateSettings({ now: { ...DEFAULT_NOW, ...now } })
  client.updateSettings.mockClear()
  render(<SettingsDialog client={client} target={{ section: 'now' }} onClose={() => undefined} />)
  const dialog = screen.getByRole('dialog', { name: /^(?:Configurações|Configurar)$/ })
  const group = await within(dialog).findByRole('group', { name: 'Módulos' })
  return { client, group }
}

const ID = {
  'Códigos de verificação': 'codes',
  Rascunhos: 'drafts',
  'Eventos e tarefas': 'actions',
  'Aguardando sua resposta': 'replies',
  'Enquanto você esteve fora': 'away',
  'Caixa de entrada': 'inbox',
  'Agendados e adiados': 'schedule',
  Limpeza: 'cleanup',
  Ultimamente: 'activity',
  'Revisão semanal': 'weekly',
  'Anexos recentes': 'attachments',
} as Record<string, string>
const names = (group: HTMLElement) => [...group.querySelectorAll('li label')].map((label) => ID[label.textContent!])

describe('Now settings', () => {
  it('is its own page in the app group, after Appearance, and not part of Appearance', async () => {
    const client = testClient([exampleAccount()])
    client.listFolders.mockResolvedValue([])
    render(<SettingsDialog client={client} target={{ section: 'appearance' }} onClose={() => undefined} />)
    const dialog = screen.getByRole('dialog', { name: /^(?:Configurações|Configurar)$/ })
    const appGroup = within(dialog).getByTestId('settings-nav-group-app')
    const labels = within(appGroup).getAllByRole('button').map((button) => button.textContent)
    expect(labels.indexOf('Agora')).toBe(labels.indexOf('Aparência') + 1)
    await within(dialog).findByRole('switch', { name: 'Escuro' }).catch(() => undefined)
    expect(within(dialog).queryByRole('group', { name: 'Módulos' })).not.toBeInTheDocument()
    await userEvent.click(within(appGroup).getByRole('button', { name: 'Agora' }))
    expect(await within(dialog).findByRole('group', { name: 'Módulos' })).toBeInTheDocument()
    expect(within(dialog).getByRole('heading', { name: 'Agora' })).toBeInTheDocument()
  })

  it('lists the modules that can be hidden, all shown, and none that cannot', async () => {
    const { group } = await renderPane()
    expect(within(group).getByRole('radio', { name: 'Automático' })).toBeChecked()
    expect(names(group)).toEqual(['codes', 'drafts', 'actions', 'replies', 'away', 'inbox', 'schedule', 'cleanup', 'activity', 'weekly', 'attachments'])
    for (const name of ['Códigos de verificação', 'Rascunhos', 'Eventos e tarefas', 'Aguardando sua resposta', 'Enquanto você esteve fora', 'Caixa de entrada', 'Agendados e adiados', 'Limpeza', 'Ultimamente', 'Revisão semanal', 'Anexos recentes']) expect(within(group).getByRole('switch', { name })).toBeChecked()
    expect(within(group).queryByRole('switch', { name: 'Precisa de atenção' })).not.toBeInTheDocument()
    // Nothing to reorder while the arrangement is automatic.
    expect(within(group).queryByRole('button', { name: /^Mover .* para cima/ })).not.toBeInTheDocument()
    expect(within(group).getByRole('button', { name: 'Restaurar padrões (Agora)' })).toBeDisabled()
  })

  it('saves a module turned off, keeping the rest of the group', async () => {
    const { client, group } = await renderPane({ hidden: ['activity'] })
    await userEvent.click(within(group).getByRole('switch', { name: /^(?:Rascunhos|Rascunho)$/ }))
    expect(lastNow(client)).toEqual({ arrangement: 'auto', order: [], hidden: ['activity', 'drafts'] })
    await userEvent.click(within(group).getByRole('switch', { name: 'Ultimamente' }))
    expect(lastNow(client)).toEqual({ arrangement: 'auto', order: [], hidden: ['drafts'] })
  })

  it('switches to a fixed order, lists the modules in it and lets them move with the buttons', async () => {
    const { client, group } = await renderPane()
    await userEvent.click(within(group).getByRole('radio', { name: 'Fixo' }))
    expect(lastNow(client)).toEqual({ arrangement: 'fixed', order: [], hidden: [] })
    await waitFor(() => expect(within(group).getAllByRole('button', { name: /^Reordenar .*$/ })).toHaveLength(11))
    expect(within(group).getByRole('button', { name: 'Mover Códigos de verificação para cima' })).toBeDisabled()
    expect(within(group).getByRole('button', { name: 'Mover Anexos recentes para baixo' })).toBeDisabled()

    await userEvent.click(within(group).getByRole('button', { name: 'Mover Códigos de verificação para baixo' }))
    expect(lastNow(client)).toEqual({ arrangement: 'fixed', order: ['drafts', 'codes', 'actions', 'replies', 'away', 'inbox', 'schedule', 'cleanup', 'activity', 'weekly', 'attachments'], hidden: [] })
    await waitFor(() => expect(names(group)).toEqual(['drafts', 'codes', 'actions', 'replies', 'away', 'inbox', 'schedule', 'cleanup', 'activity', 'weekly', 'attachments']))
    await userEvent.click(within(group).getByRole('button', { name: 'Mover Ultimamente para cima' }))
    expect(lastNow(client)?.order).toEqual(['drafts', 'codes', 'actions', 'replies', 'away', 'inbox', 'schedule', 'activity', 'cleanup', 'weekly', 'attachments'])
  })

  it('follows a saved order, keeps ids this version does not know, and keeps hidden ones listed', async () => {
    const { client, group } = await renderPane({ arrangement: 'fixed', order: ['activity', 'future', 'inbox'], hidden: ['inbox'] })
    expect(names(group)).toEqual(['activity', 'inbox', 'codes', 'drafts', 'actions', 'replies', 'away', 'schedule', 'cleanup', 'weekly', 'attachments'])
    expect(within(group).getByRole('switch', { name: 'Caixa de entrada' })).not.toBeChecked()
    await userEvent.click(within(group).getByRole('button', { name: 'Mover Caixa de entrada para cima' }))
    expect(lastNow(client)?.order).toEqual(['inbox', 'activity', 'codes', 'drafts', 'actions', 'replies', 'away', 'schedule', 'cleanup', 'weekly', 'attachments', 'future'])
  })

  it('restores the defaults for this group only', async () => {
    const { client, group } = await renderPane({ arrangement: 'fixed', order: ['activity'], hidden: ['codes'] })
    await userEvent.click(within(group).getByRole('button', { name: 'Restaurar padrões (Agora)' }))
    expect(lastNow(client)).toEqual(DEFAULT_NOW)
    await waitFor(() => expect(within(group).getByRole('radio', { name: 'Automático' })).toBeChecked())
    expect(within(group).getByRole('switch', { name: 'Códigos de verificação' })).toBeChecked()
  })

  it('shows a failed save beside the group', async () => {
    const { client, group } = await renderPane()
    client.updateSettings.mockRejectedValueOnce(new Error('disk full'))
    await userEvent.click(within(group).getByRole('switch', { name: 'Ultimamente' }))
    expect(await within(group).findByText('Não foi possível salvar as configurações')).toBeInTheDocument()
    expect(within(group).getByRole('switch', { name: 'Ultimamente' })).toBeChecked()
  })

  it('lets the user switch the ambient backdrop mode and preview scene card', async () => {
    localStorage.clear()
    await renderPane()
    const dialog = screen.getByRole('dialog', { name: /^(?:Configurações|Configurar)$/ })
    const backdrop = within(dialog).getByRole('group', { name: 'Plano de fundo' })
    expect(within(backdrop).getByRole('radio', { name: /^(?:Ativar|Ativado)$/ })).toBeChecked()
    const sceneGroup = within(backdrop).getByRole('radiogroup', { name: 'Estilo do cenário' })
    expect(within(sceneGroup).getByText('Clássico')).toBeInTheDocument()
    expect(within(sceneGroup).getAllByText('Sazonal').length).toBeGreaterThan(0)
    expect(within(sceneGroup).getByRole('radio', { name: /Automático/ })).toBeChecked()
    await userEvent.click(within(sceneGroup).getByRole('radio', { name: 'Horizonte do mar' }))
    expect(localStorage.getItem(NOW_AMBIENT_SCENE_KEY)).toBe('sea')
    await userEvent.click(within(sceneGroup).getByRole('radio', { name: /Sazonal/ }))
    expect(localStorage.getItem(NOW_AMBIENT_SCENE_KEY)).toBe('seasonal')
    await userEvent.click(within(sceneGroup).getByRole('radio', { name: 'Ameixeira de inverno' }))
    expect(localStorage.getItem(NOW_AMBIENT_SCENE_KEY)).toBe('winter')
    await userEvent.click(within(backdrop).getByRole('radio', { name: 'Apenas estático' }))
    expect(localStorage.getItem(NOW_AMBIENT_KEY)).toBe('static')
    await userEvent.click(within(backdrop).getByRole('radio', { name: /^(?:Fechar|Desativado)$/ }))
    expect(localStorage.getItem(NOW_AMBIENT_KEY)).toBe('off')
    expect(within(backdrop).queryByRole('radiogroup', { name: 'Estilo do cenário' })).not.toBeInTheDocument()
    localStorage.clear()
  })
})
