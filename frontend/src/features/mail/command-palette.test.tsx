import { act, fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createMockClient } from '@/lib/mock-client'
import { UpdaterProvider } from '@/features/updater/updater-provider'
import { withTitleBar } from '@/test/title-bar'
import { Workbench } from './workbench'

async function openPalette(client = createMockClient()) {
  render(withTitleBar(<Workbench client={client} />))
  await screen.findByRole('list', { name: 'Lista de mensagens' })
  await userEvent.click(screen.getByRole('button', { name: /^Buscar mensagens$/ }))
  const input = await screen.findByRole('combobox')
  return { client, input, palette: screen.getByRole('dialog') }
}

describe('command palette', () => {
  it('groups mailbox jumps by the saved account display order', async () => {
    const client = createMockClient()
    const [work, home] = await client.listAccounts()
    await client.updateSettings({ layout: { accountOrder: [home.id, work.id] } })
    const { palette } = await openPalette(client)
    const jumps = within(palette).getAllByRole('option').map((option) => option.textContent ?? '')
      .filter((label) => label.includes(' · '))
    expect(jumps[0]).toBe('Pessoal · Caixa de entrada')
    expect(jumps.indexOf('Trabalho · Caixa de entrada')).toBeGreaterThan(jumps.indexOf('Pessoal · Viagens'))
  })

  it('opens from the title bar with jump targets and commands, and closes on Escape', async () => {
    const { palette } = await openPalette()
    expect(within(palette).getByText('Ir para')).toBeInTheDocument()
    expect(within(palette).getByText('Comandos')).toBeInTheDocument()
    expect(within(palette).getByRole('option', { name: 'Caixa de entrada' })).toBeInTheDocument()
    expect(within(palette).getByRole('option', { name: 'Abrir configurações' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('opens with Cmd+K and starts empty every time', async () => {
    const { input } = await openPalette()
    await userEvent.type(input, 'roteiro')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await userEvent.keyboard('{Meta>}k{/Meta}')
    const reopened = await screen.findByRole('combobox')
    expect(reopened).not.toBe(input)
    expect(reopened).toHaveValue('')
  })

  it('previews matching messages and applies the search to the list on Enter', async () => {
    const { input } = await openPalette()
    await userEvent.type(input, 'roteiro')
    const result = await screen.findByRole('option', { name: /Revisão do\s*roteiro\s*de produto do 3º trimestre/ })
    expect(result).toBeInTheDocument()
    // The list stays untouched while the palette previews.
    expect(within(screen.getByRole('list', { name: 'Lista de mensagens', hidden: true })).getAllByRole('listitem', { hidden: true }).length).toBeGreaterThan(1)
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Lista de mensagens' })).getAllByRole('listitem')).toHaveLength(1))
    expect(screen.getByRole('button', { name: /^Buscar mensagens$/ })).toHaveTextContent('roteiro')
  })

  it('selects an exact localized switch command over mail search and longer profile names', async () => {
    const client = createMockClient()
    const [account] = await client.listAccounts()
    const profiles = ['QA 10', 'QA 1'].map((name, i) => ({
      id: `qa-${i}`, name, color: '#1d4ed8', accountIds: [account.id], defaultSenderAccountId: null,
    }))
    await client.updateSettings({ profiles: { profiles } })
    const { input, palette } = await openPalette(client)
    await userEvent.type(input, 'QA 1')
    expect(within(palette).getByRole('option', { selected: true })).toHaveAccessibleName(/Buscar em .* por “QA 1”/)
    await userEvent.clear(input)
    await userEvent.type(input, 'Alternar para qa 1')
    expect(within(palette).getByRole('option', { selected: true })).toHaveAccessibleName('Alternar para QA 1')
    expect(within(palette).getByRole('option', { name: 'Alternar para QA 10' })).toBeInTheDocument()
    await userEvent.keyboard('{Enter}')
    await waitFor(async () => expect((await client.getSettings()).settings.profiles.activeProfileId).toBe(profiles[1].id))
  })

  it('returns to mail search when an exact switch command is edited into a partial match', async () => {
    const { input, palette } = await openPalette()
    await userEvent.type(input, 'Alternar para Todas as contas')
    expect(within(palette).getByRole('option', { selected: true })).toHaveAccessibleName('Alternar para Todas as contas')
    await userEvent.keyboard('{Backspace}')
    expect(within(palette).getByRole('option', { selected: true })).toHaveAccessibleName(/Buscar em .* por “Alternar para Todas as conta”/)
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(screen.getByRole('button', { name: /^Buscar mensagens$/ })).toHaveTextContent('Alternar para Todas as conta'))
  })

  it('lets the user search for the literal switch command instead', async () => {
    const { input, palette } = await openPalette()
    await userEvent.type(input, 'Alternar para Todas as contas')
    await userEvent.keyboard('{ArrowDown}')
    expect(within(palette).getByRole('option', { selected: true })).toHaveAccessibleName(/Buscar em .* por “Alternar para Todas as contas”/)
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(screen.getByRole('button', { name: /^Buscar mensagens$/ })).toHaveTextContent('Alternar para Todas as contas'))
  })

  it('opens a previewed message with the search applied', async () => {
    const { input } = await openPalette()
    await userEvent.type(input, 'roteiro')
    await userEvent.click(await screen.findByRole('option', { name: /Revisão do\s*roteiro\s*de produto do 3º trimestre/ }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Revisão do roteiro de produto do 3º trimestre' })).toBeInTheDocument()
  })

  it('previews the combined search and opens the message with both conditions applied', async () => {
    const client = createMockClient()
    const list = vi.spyOn(client, 'listEmails')
    const { input, palette } = await openPalette(client)
    await userEvent.type(input, 'roteiro last 7 days')
    const [combined, literal] = within(palette).getAllByRole('option')
    expect(combined).toHaveTextContent('Buscar em Caixa de entrada por “Últimos 7 dias · roteiro”')
    expect(literal).toHaveTextContent('Buscar em Caixa de entrada por “roteiro last 7 days”')
    const preview = await within(palette).findByRole('option', { name: /Revisão do\s*roteiro\s*de produto do 3º trimestre/ })
    expect(list).toHaveBeenCalledWith(expect.objectContaining({
      text: 'roteiro', receivedAfter: expect.any(String), receivedBefore: expect.any(String), limit: 8, archive: 'include',
    }))
    await userEvent.click(preview)
    expect(await screen.findByRole('heading', { level: 2, name: 'Revisão do roteiro de produto do 3º trimestre' })).toBeInTheDocument()
    const trigger = screen.getByRole('button', { name: /^Buscar mensagens$/ })
    expect(trigger).toHaveTextContent('roteiro')
    expect(trigger).toHaveTextContent('Últimos 7 dias')
    expect(trigger).toHaveAccessibleDescription('Últimos 7 dias · roteiro')
  })

  it('retains draft tokens for literal date expressions and offers a single search for ordinary words', async () => {
    const client = createMockClient()
    const list = vi.spyOn(client, 'listEmails')
    const { input } = await openPalette(client)
    await userEvent.type(input, 'roteiro last 7 days{Enter}')
    await userEvent.click(await screen.findByRole('button', { name: /^Buscar mensagens$/ }))
    const next = await screen.findByRole('combobox')
    await userEvent.type(next, 'Anexos')
    expect(screen.getAllByRole('option', { name: /Buscar em Caixa de entrada/ })).toHaveLength(1)
    await userEvent.clear(next)
    await userEvent.type(next, 'today')
    const [structured, literal] = screen.getAllByRole('option')
    expect(structured).toHaveTextContent('Hoje · roteiro')
    expect(literal).toHaveTextContent('Últimos 7 dias · roteiro today')
    await userEvent.click(literal)
    await waitFor(() => expect(list).toHaveBeenCalledWith(expect.objectContaining({
      text: 'roteiro today', receivedAfter: expect.any(String), receivedBefore: expect.any(String),
    })))
    expect(await screen.findByRole('button', { name: /^Buscar mensagens$/ })).toHaveAccessibleDescription('Últimos 7 dias · roteiro today')
  })

  it('disables a literal option whose existing and typed keywords together exceed the limit', async () => {
    const { input } = await openPalette()
    fireEvent.change(input, { target: { value: 'x'.repeat(255) } })
    await userEvent.keyboard('{Enter}')
    await userEvent.click(await screen.findByRole('button', { name: /^Buscar mensagens$/ }))
    await userEvent.type(await screen.findByRole('combobox'), 'today')
    const [structured, literal] = screen.getAllByRole('option')
    expect(structured).not.toHaveAttribute('aria-disabled', 'true')
    expect(literal).toHaveAttribute('aria-disabled', 'true')
  })

  it('keeps placeholder results unavailable until they match the newly queried search', async () => {
    const client = createMockClient()
    const listEmails = client.listEmails.bind(client)
    let release!: () => void
    const gate = new Promise<void>((resolve) => { release = resolve })
    vi.spyOn(client, 'listEmails').mockImplementation(async (query) => {
      if (query.text === 'revisão' && query.limit === 8) await gate
      return listEmails(query)
    })
    const { input } = await openPalette(client)
    await userEvent.type(input, 'roteiro')
    const preview = { name: /Revisão\s*do\s*roteiro\s*de produto do 3º trimestre/ }
    await screen.findByRole('option', preview)
    fireEvent.change(input, { target: { value: 'revisão' } })
    expect(await screen.findByRole('option', preview)).toHaveAttribute('aria-disabled', 'true')
    await act(async () => { release() })
    await waitFor(() => expect(screen.getByRole('option', preview)).not.toHaveAttribute('aria-disabled', 'true'))
    await userEvent.click(screen.getByRole('option', preview))
    expect(await screen.findByRole('button', { name: /^Buscar mensagens$/ })).toHaveAccessibleDescription('revisão')
  })

  it('finds the calendar by a typed command and returns to the same text', async () => {
    const { input } = await openPalette()
    await userEvent.type(input, 'calendar')
    await userEvent.click(await screen.findByRole('option', { name: 'Escolher data…' }))
    expect(screen.getByRole('button', { name: 'Últimos 30 dias' })).toBeVisible()
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByRole('combobox')).toHaveValue('calendar')
  })

  it('leaves tokens and selection untouched while an IME handles Backspace and Enter', async () => {
    const { input } = await openPalette()
    await userEvent.type(input, 'today{Enter}')
    await userEvent.click(await screen.findByRole('button', { name: /^Buscar mensagens$/ }))
    const next = await screen.findByRole('combobox')
    for (const ime of [{ isComposing: true }, { keyCode: 229 }]) {
      fireEvent.keyDown(next, { key: 'Backspace', ...ime })
      fireEvent.keyDown(next, { key: 'Enter', ...ime })
      expect(screen.getByRole('button', { name: 'Editar data · Hoje' })).toBeInTheDocument()
      expect(screen.queryByRole('option', { name: 'Atualizar busca' })).not.toBeInTheDocument()
    }
  })

  it('keeps a date expression searchable as literal text', async () => {
    const client = createMockClient()
    const list = vi.spyOn(client, 'listEmails')
    const { input, palette } = await openPalette(client)
    await userEvent.type(input, 'today')
    const [date, literal] = within(palette).getAllByRole('option')
    expect(date).toHaveTextContent('Buscar mensagens em Caixa de entrada por data · Hoje')
    expect(literal).toHaveTextContent('Buscar em Caixa de entrada por “today”')
    await userEvent.click(literal)
    await waitFor(() => expect(list).toHaveBeenCalledWith(expect.objectContaining({
      text: 'today', receivedAfter: null, receivedBefore: null,
    })))
  })

  it('removes draft tokens one at a time and only commits on Enter', async () => {
    const { input } = await openPalette()
    await userEvent.type(input, 'roteiro today{Enter}')
    const trigger = await screen.findByRole('button', { name: /^Buscar mensagens$/ })
    await userEvent.click(trigger)
    expect(await screen.findByRole('combobox')).toHaveValue('')
    await userEvent.keyboard('{Backspace}')
    expect(screen.getAllByRole('option')[0]).toHaveTextContent('Atualizar busca')
    expect(screen.queryByRole('button', { name: 'Remover roteiro' })).not.toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(trigger).toHaveTextContent('roteiro')
    await userEvent.click(trigger)
    await userEvent.click(await screen.findByRole('button', { name: 'Remover Hoje' }))
    expect(screen.getByRole('option', { name: 'Atualizar busca' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('combobox')).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(trigger).toHaveTextContent('roteiro')
    expect(trigger).not.toHaveTextContent('Hoje')
    await userEvent.click(trigger)
    await screen.findByRole('combobox')
    await userEvent.keyboard('{Backspace}{Enter}')
    await waitFor(() => expect(trigger).toHaveTextContent('Buscar em Caixa de entrada'))
  })

  it('edits an applied date in the calendar, backs out with Escape and applies a rolling preset', async () => {
    const { input } = await openPalette()
    await userEvent.type(input, 'roteiro{Enter}')
    const trigger = await screen.findByRole('button', { name: /^Buscar mensagens$/ })
    await userEvent.click(trigger)
    await userEvent.click(await screen.findByRole('option', { name: 'Hoje' }))
    expect(trigger).toHaveTextContent('Hoje')
    expect(trigger).toHaveTextContent('roteiro')
    await userEvent.click(trigger)
    await userEvent.click(await screen.findByRole('button', { name: 'Editar data · Hoje' }))
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByRole('combobox')).toHaveFocus()
    await userEvent.click(screen.getByRole('option', { name: 'Escolher data…' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Últimos 30 dias' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(trigger).toHaveTextContent('Últimos 30 dias')
    expect(trigger).toHaveTextContent('roteiro')
  })

  it('offers the same views as the top of the sidebar, before the folders', async () => {
    const { palette } = await openPalette()
    const jumps = within(palette).getAllByRole('option').map((option) => option.textContent ?? '')
    const views = ['Agora', 'Caixa de entrada', 'Não lidas', 'Com estrela', 'Rascunhos', 'Enviados', 'Arquivados', 'Spam', 'Lixeira']
    expect(jumps.filter((label) => views.includes(label))).toEqual(views)
    expect(jumps.indexOf('Lixeira')).toBeLessThan(jumps.findIndex((label) => label.includes(' · ')))
    // A server archive folder keeps its own name, apart from the local archive.
    expect(jumps).toContain('Trabalho · Arquivados')
  })

  it('jumps to the Now page', async () => {
    const { input } = await openPalette()
    await userEvent.type(input, 'Agora')
    await userEvent.click(await screen.findByRole('option', { name: 'Agora' }))
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Lista de mensagens' })).not.toBeInTheDocument())
    expect(within(screen.getByRole('navigation', { name: 'Navegação de caixas de correio' })).getByRole('button', { name: 'Agora' })).toHaveAttribute('data-active')
  })

  it('has no Ask AI command while the assistant is not usable', async () => {
    const { palette } = await openPalette()
    expect(within(palette).getByRole('option', { name: 'Abrir configurações' })).toBeInTheDocument()
    expect(within(palette).queryByRole('option', { name: 'Perguntar à IA' })).not.toBeInTheDocument()
  })

  it('offers Ask AI once a model is set, and it opens the Now page with the input focused', async () => {
    const client = createMockClient()
    const saved = await client.aiSaveConnection({ id: null, providerId: 'openai', name: 'OpenAI', protocol: 'openaiCompatible', baseUrl: 'https://api.openai.com/v1', useProxy: false, apiKey: 'sk-test', verify: false })
    await client.aiSetDefaultModel({ connectionId: saved.connectionId, modelId: 'large-1', name: 'Large 1', contextLength: null, outputLength: null })
    await openPalette(client)
    await userEvent.click(await screen.findByRole('option', { name: 'Perguntar à IA' }))
    expect(await screen.findByRole('textbox', { name: 'Pergunte sobre seus e-mails' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Pergunte sobre seus e-mails' })).toHaveFocus())
  })

  it('jumps to starred mail across accounts', async () => {
    const { input } = await openPalette()
    await userEvent.type(input, 'Com estrela')
    await userEvent.click(await screen.findByRole('option', { name: 'Com estrela' }))
    expect(await screen.findByRole('heading', { name: 'Com estrela' })).toBeInTheDocument()
  })

  it('jumps to a mailbox', async () => {
    const { input } = await openPalette()
    await userEvent.type(input, 'Enviados')
    await userEvent.click(await screen.findByRole('option', { name: /Trabalho · Enviados/ }))
    expect(await screen.findByRole('heading', { name: /^Enviados$/ })).toBeInTheDocument()
  })

  it('runs commands: switching appearance and clearing an applied search', async () => {
    const { client, input } = await openPalette()
    await userEvent.type(input, 'Escuro')
    await userEvent.click(await screen.findByRole('option', { name: 'Aparência: Escuro' }))
    await waitFor(async () => expect((await client.getSettings()).settings.appearance.theme).toBe('dark'))

    await userEvent.click(screen.getByRole('button', { name: /^Buscar mensagens$/ }))
    await userEvent.type(await screen.findByRole('combobox'), 'roteiro{Enter}')
    await waitFor(() => expect(screen.getByRole('button', { name: /^Buscar mensagens$/ })).toHaveTextContent('roteiro'))
    await userEvent.click(screen.getByRole('button', { name: /^Buscar mensagens$/ }))
    await userEvent.click(await screen.findByRole('option', { name: /Limpar busca/ }))
    await waitFor(() => expect(screen.getByRole('button', { name: /^Buscar mensagens$/ })).toHaveTextContent('Buscar em Caixa de entrada'))
  })

  it('offers compose as a command and opens a composer for a new draft', async () => {
    const { client, input } = await openPalette()
    const opened = vi.spyOn(client, 'openComposer')
    expect(within(screen.getByRole('dialog')).getByRole('option', { name: /^Escrever$/ })).toBeInTheDocument()
    await userEvent.type(input, 'Escrev')
    await userEvent.click(await screen.findByRole('option', { name: /^Escrever$/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    // The new draft is blank, so it is not listed, but its composer opens as fresh.
    await waitFor(() => expect(opened).toHaveBeenCalledWith(expect.any(String), true))
  })

  it('says so when nothing matches', async () => {
    const { input } = await openPalette()
    await userEvent.type(input, 'zzzzqqqq')
    expect(await screen.findByText('Nenhuma mensagem, caixa de correio ou comando encontrado')).toBeInTheDocument()
  })

  it('offers a dynamic update command when UpdaterProvider is mounted', async () => {
    const client = createMockClient()
    const checkSpy = vi.spyOn(client, 'checkForUpdates').mockResolvedValue({ canInstall: true, phase: 'idle' })
    vi.spyOn(client, 'getUpdateState').mockResolvedValue({ canInstall: true, phase: 'idle' })
    render(withTitleBar(<UpdaterProvider client={client}><Workbench client={client} /></UpdaterProvider>))
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    await userEvent.click(screen.getByRole('button', { name: /^Buscar mensagens$/ }))
    const input = await screen.findByRole('combobox')
    await userEvent.type(input, 'Atualizações')
    await userEvent.click(await screen.findByRole('option', { name: 'Verificar atualizações' }))
    await waitFor(() => expect(checkSpy).toHaveBeenCalledOnce())
  })

  it('highlights matched keywords inside live mail preview rows in the command palette', async () => {
    const { input, palette } = await openPalette()
    await userEvent.type(input, 'roteiro')
    await waitFor(() => {
      const marks = [...palette.querySelectorAll('mark')].map((node) => node.textContent)
      expect(marks).toContain('roteiro')
    })
  })

  it('jumps to a pinned folder by its custom alias', async () => {
    const client = createMockClient()
    const accounts = await client.listAccounts()
    const folders = await client.listFolders(accounts[0]!.id)
    const target = folders.find((f) => f.role === 'other' && f.selectable) ?? folders.find((f) => f.selectable)!
    await client.setFolderPreferences({ folderId: target.id, pinned: true, pinnedAlias: 'VIP Resumo' })

    const { input, palette } = await openPalette(client)
    await userEvent.type(input, 'VIP Resumo')
    const option = await within(palette).findByRole('option', { name: /Fixadas.*VIP Resumo/ })
    await userEvent.click(option)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
