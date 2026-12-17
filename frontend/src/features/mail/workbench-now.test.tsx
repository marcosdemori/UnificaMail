import { act, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMockClient } from '@/lib/mock-client'
import type { UnificaMailClient } from '@/lib/unificamail-client'
import { withTitleBar } from '@/test/title-bar'
import { searchFor } from '@/test/search'
import { Toaster } from '@/components/ui/toast'
import { LAST_VISIT_KEY } from '@/features/now/visit'
import { Workbench } from './workbench'

const nav = () => within(screen.getByRole('navigation', { name: 'Navegação de caixas de correio' }))

async function startOnNow(client = createMockClient()) {
  const { settings } = await client.getSettings()
  await client.updateSettings({ general: { ...settings.general, startupView: 'now' } })
  return client
}

afterEach(() => localStorage.clear())

describe('Now page in the workbench', () => {
  it('opens from the sidebar below compose, without the reader toggle', async () => {
    render(withTitleBar(<Workbench client={createMockClient()} />))
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    expect(await screen.findByRole('button', { name: 'Recolher conteúdo da mensagem' })).toBeInTheDocument()
    const buttons = nav().getAllByRole('button').map((button) => button.textContent)
    const composeIndex = buttons.findIndex((label) => label?.startsWith('Escrever'))
    expect(composeIndex).toBe(0)
    expect(buttons[composeIndex + 1]).toBe('Agora')
    expect(buttons.indexOf('Agora')).toBeLessThan(buttons.indexOf('Caixa de entrada'))

    await userEvent.click(nav().getByRole('button', { name: 'Agora' }))
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(nav().getByRole('button', { name: 'Agora' })).toHaveAttribute('data-active')
    expect(screen.queryByRole('list', { name: 'Lista de mensagens' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /E-mailConteúdo$/ })).not.toBeInTheDocument()
    // The title-bar search speaks for all inboxes, as in drafts and the outbox.
    expect(screen.getByRole('button', { name: /^Buscar mensagens$/ })).toHaveTextContent('Caixa de entrada')

    await userEvent.click(nav().getByRole('button', { name: 'Caixa de entrada' }))
    expect(await screen.findByRole('list', { name: 'Lista de mensagens' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Recolher conteúdo da mensagem' })).toBeInTheDocument()
  })

  it('ignores list and reader keys but keeps search and help', async () => {
    render(withTitleBar(<Workbench client={await startOnNow()} />))
    await screen.findByRole('heading', { level: 1 })
    await userEvent.keyboard('jo')
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(screen.queryByRole('toolbar', { name: 'Ações da mensagem' })).not.toBeInTheDocument()
    await userEvent.keyboard('/')
    expect(await screen.findByRole('combobox')).toBeInTheDocument()
  })

  it('starts on the Now page when the settings say so', async () => {
    render(withTitleBar(<Workbench client={await startOnNow()} />))
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(nav().getByRole('button', { name: 'Agora' })).toHaveAttribute('data-active')
  })

  it('does not take over a view the user picked before the settings arrived', async () => {
    const client = await startOnNow()
    const settings = await client.getSettings()
    let release!: () => void
    const held = new Promise<void>((resolve) => { release = resolve })
    const slow: UnificaMailClient = { ...client, getSettings: vi.fn(async () => { await held; return settings }) }
    render(withTitleBar(<Workbench client={slow} />))
    await userEvent.click(await nav().findByRole('button', { name: 'Com estrela' }))
    await act(async () => release())
    await waitFor(() => expect(slow.getSettings).toHaveBeenCalled())
    expect(await screen.findByRole('heading', { name: 'Com estrela' })).toBeInTheDocument()
    expect(nav().getByRole('button', { name: 'Com estrela' })).toHaveAttribute('data-active')
    expect(nav().getByRole('button', { name: 'Agora' })).not.toHaveAttribute('data-active')
  })

  it('opens an unread message in the unified inbox and records the visit on leaving', async () => {
    const since = new Date(2000, 0, 1).toISOString()
    localStorage.setItem(LAST_VISIT_KEY, since)
    render(withTitleBar(<Workbench client={await startOnNow()} />))
    const section = await screen.findByRole('region', { name: 'Caixa de entrada' })
    const row = within(within(section).getByRole('list')).getAllByRole('button')[0]
    const subject = row.querySelector('span.truncate.text-muted-foreground')!.textContent!
    // Everything arrived after a visit this long ago.
    expect(within(row).getByText('Novo')).toBeInTheDocument()
    await userEvent.click(row)
    expect(await screen.findByRole('heading', { level: 2, name: subject })).toBeInTheDocument()
    expect(nav().getAllByRole('button', { name: /^Caixa de entrada/ })[0]).toHaveAttribute('data-active')
    expect(Date.parse(localStorage.getItem(LAST_VISIT_KEY)!)).toBeGreaterThan(Date.parse(since))
  })

  it('opens the unified inbox with the Unread filter from the unread count', async () => {
    render(withTitleBar(<Workbench client={await startOnNow()} />))
    const section = await screen.findByRole('region', { name: 'Caixa de entrada' })
    await userEvent.click(within(section).getByRole('button', { name: /^Não lidas \d+$/ }))
    expect(await screen.findByRole('list', { name: 'Lista de mensagens' })).toBeInTheDocument()
    expect(nav().getAllByRole('button', { name: /^Caixa de entrada/ })[0]).toHaveAttribute('data-active')
    expect(screen.getByRole('tab', { name: 'Não lidas' })).toHaveAttribute('aria-selected', 'true')
  })

  it('shows a fresh search on Now and clears the previous query when opening new mail', async () => {
    localStorage.setItem(LAST_VISIT_KEY, new Date(2000, 0, 1).toISOString())
    render(withTitleBar(<Workbench client={createMockClient()} />))
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    await searchFor('roteiro today')
    const trigger = screen.getByRole('button', { name: /^Buscar mensagens$/ })
    expect(trigger).toHaveTextContent('Hoje')
    await userEvent.click(nav().getByRole('button', { name: 'Agora' }))
    expect(trigger).toHaveTextContent('Buscar em Caixa de entrada')
    await userEvent.click(trigger)
    await screen.findByRole('combobox')
    expect(screen.queryByRole('button', { name: 'Remover Hoje' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remover roteiro' })).not.toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    const section = await screen.findByRole('region', { name: 'Caixa de entrada' })
    await userEvent.click(await within(section).findByRole('button', { name: /^Novas \d+$/ }))
    expect(await screen.findByRole('heading', { name: 'Caixa de entrada' })).toBeInTheDocument()
    expect(trigger).toHaveTextContent('Buscar em Caixa de entrada')
    expect(screen.queryByRole('button', { name: 'Limpar busca' })).not.toBeInTheDocument()
  })

  it('opens a frequent contact in the contact view, across accounts', async () => {
    render(withTitleBar(<Workbench client={await startOnNow()} />))
    const section = await screen.findByRole('region', { name: 'Ultimamente' })
    const label = within(section).getByText('Mais frequentes:')
    const person = within(label.parentElement!).getAllByRole('button')[0]
    const name = person.querySelector('span.truncate')!.textContent!
    await userEvent.click(person)
    expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Voltar para Caixa de entrada' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Todas' })).toHaveAttribute('aria-selected', 'true')
  })

  it('copies a code through the shared verification-code flow, as the list does', async () => {
    const writeText = vi.fn()
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    const base = await startOnNow()
    const client: UnificaMailClient = { ...base, getVerificationCode: vi.fn(base.getVerificationCode), copyVerificationCode: vi.fn(base.copyVerificationCode) }
    render(<>{withTitleBar(<Workbench client={client} />)}<Toaster /></>)
    const section = await screen.findByRole('region', { name: /^Códigos de verificação$/ })
    await userEvent.click(await within(section).findByRole('button', { name: 'Copiar código 482913' }))
    expect(client.getVerificationCode).toHaveBeenCalledWith(expect.any(String), true)
    expect(client.copyVerificationCode).toHaveBeenCalledWith(expect.any(String), expect.stringMatching(/^mock-code:/))
    expect(await screen.findByText('Código copiado')).toBeInTheDocument()
    expect(writeText).not.toHaveBeenCalled()
  })
})
