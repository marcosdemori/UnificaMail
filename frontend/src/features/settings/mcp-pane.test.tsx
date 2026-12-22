import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { testClient } from '@/features/accounts/test-fixtures'
import type { McpStatus } from '@/features/mcp/types'
import { Toaster } from '@/components/ui/toast'
import { SettingsDialog, type SettingsTarget } from './settings-dialog'

const SNIPPET = JSON.stringify({ mcpServers: { unificamail: { command: '/opt/UnificaMail/unificamail-mcp', args: ['--discovery', '/data/mcp-discovery.json'] } } }, null, 2)

// jsdom has no Tauri webview; the pane under test is the desktop one.
vi.mock('@/lib/host', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/host')>()), supports: () => true }))

function renderMcp(client = testClient(), target: SettingsTarget = { section: 'mcp' }) {
  render(<><SettingsDialog client={client} target={target} onClose={vi.fn()} /><Toaster /></>)
  return { client, dialog: screen.getByRole('dialog', { name: /^(?:Configurações|Configurar)$/ }) }
}

/** A client whose status the test pushes by hand. */
function pushableClient(initial: McpStatus = { state: 'off' }) {
  const client = testClient()
  let listener: (status: McpStatus) => void = () => undefined
  client.getMcpStatus.mockResolvedValue(initial)
  client.onMcpStatus.mockImplementation((next) => { listener = next; return () => undefined })
  return { client, push: (status: McpStatus) => listener(status) }
}

afterEach(() => vi.restoreAllMocks())

describe('settings dialog navigation', () => {
  it('groups pages under headings, with Sobre at the foot of the navigation', () => {
    const { dialog } = renderMcp(testClient(), { section: 'general' })
    const nav = within(dialog).getByRole('navigation', { name: /^(?:Configurações|Configurar)$/ })
    const groups = within(nav).getAllByTestId(/^settings-nav-group-/)
    expect(groups.map((group) => group.getAttribute('data-testid'))).toEqual(['settings-nav-group-app', 'settings-nav-group-mail', 'settings-nav-group-integrations'])
    const names = (group: HTMLElement) => within(group).getAllByRole('button').map((button) => button.textContent)
    expect(groups.map(names)).toEqual([['Geral', 'Rede', 'Aparência', 'Agora', 'Atalhos de teclado', 'Notificações'], ['Recebimento', 'Envio', 'Aprimoramentos', 'Tradução', 'Regras', 'Etiquetas', 'Armazenamento local', 'Armazenamento offline', 'Privacidade e segurança', 'Criptografia de e-mail'], ['AI', 'MCP', 'Sincronização e backup']])
    expect(groups.map((group) => group.firstElementChild?.textContent)).toEqual(['Aplicativo', 'E-mail', 'Integrações'])
  })

  it('opens the MCP page for the mcp target and switches to it from the nav', async () => {
    const { dialog } = renderMcp(testClient(), { section: 'mcp' })
    expect(await within(dialog).findByRole('switch', { name: 'Ativar o servidor MCP' })).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Geral' }))
    expect(within(dialog).queryByRole('switch', { name: 'Ativar o servidor MCP' })).not.toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'MCP' }))
    expect(await within(dialog).findByRole('switch', { name: 'Ativar o servidor MCP' })).toBeInTheDocument()
  })
})

describe('MCP settings page', () => {
  it('lists all requested agents and keeps manual setup explicit', async () => {
    const { client } = renderMcp()
    for (const name of ['Claude Code', 'Codex', 'Cursor', 'OpenCode', 'Hermes', 'Trae', 'Kimi Code', 'ZCode', 'DeepSeek Harness']) {
      expect(await screen.findByText(name)).toBeInTheDocument()
    }
    expect(screen.queryByRole('button', { name: 'Configurar DeepSeek Harness' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copiar configuração de DeepSeek Harness' })).toBeInTheDocument()
    expect(client.setMcpEnabled).not.toHaveBeenCalled()
  })

  it('adds a client configuration without claiming a live connection or enabling MCP', async () => {
    const { client } = renderMcp()
    await userEvent.click(await screen.findByRole('button', { name: 'Configurar Claude Code' }))
    expect(client.setupMcpAgent).toHaveBeenCalledWith('claudeCode', false)
    expect(await screen.findByText('Configuração adicionada. Recarregue o cliente para conectar.')).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Status' })).toHaveTextContent('Desativado')
    expect(screen.queryByRole('list', { name: 'Clientes conectados' })).not.toBeInTheDocument()
    expect(client.setMcpEnabled).not.toHaveBeenCalled()
  })

  it('prevents duplicate setup while a host operation is pending', async () => {
    const client = testClient()
    let finish: () => void = () => undefined
    const agent = (await client.getMcpAgents())[0]
    client.setupMcpAgent.mockImplementation(() => new Promise((resolve) => { finish = () => resolve({ state: 'configured', agent: { ...agent, configuration: 'configured' } }) }))
    renderMcp(client)
    const connect = await screen.findByRole('button', { name: 'Configurar Claude Code' })
    await userEvent.dblClick(connect)
    expect(client.setupMcpAgent).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Configurar Codex' })).toBeDisabled()
    finish()
    expect(await screen.findByText('Configuração adicionada. Recarregue o cliente para conectar.')).toBeInTheDocument()
  })

  it.each(['Cursor', 'Trae'])('leaves a %s import awaiting its client confirmation', async (name) => {
    renderMcp()
    await userEvent.click(await screen.findByRole('button', { name: `Configurar ${name}` }))
    expect(await screen.findByText('Importação aberta no cliente. Conclua a confirmação nele para conectar.')).toBeInTheDocument()
    expect(screen.queryByText('Configuração adicionada')).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Clientes conectados' })).not.toBeInTheDocument()
  })

  it('requires an explicit choice before replacing a conflicting client entry', async () => {
    const client = testClient()
    const agents = await client.getMcpAgents()
    client.getMcpAgents.mockResolvedValue(agents.map((agent) => agent.id === 'codex' ? { ...agent, configuration: 'conflict' } : agent))
    renderMcp(client)
    await userEvent.click(await screen.findByRole('button', { name: 'Configurar Codex' }))
    const first = await screen.findByRole('alertdialog')
    expect(first).toHaveTextContent('outra instalação ou pasta de dados do UnificaMail')
    expect(client.setupMcpAgent).not.toHaveBeenCalled()
    await userEvent.click(within(first).getByRole('button', { name: 'Cancelar' }))
    expect(client.setupMcpAgent).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Configurar Codex' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Substituir entrada do UnificaMail' }))
    await waitFor(() => expect(client.setupMcpAgent).toHaveBeenCalledWith('codex', true))
  })

  it('removes only the selected client configuration', async () => {
    const { client } = renderMcp()
    await userEvent.click(await screen.findByRole('button', { name: 'Configurar Claude Code' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Remover configuração de Claude Code' }))
    expect(client.removeMcpAgent).toHaveBeenCalledWith('claudeCode')
    expect(await screen.findByText('Configuração do UnificaMail removida. Recarregue o cliente para desconectar.')).toBeInTheDocument()
    expect(client.setMcpEnabled).not.toHaveBeenCalled()
  })

  it('checks the bridge without presenting the check as a live agent connection', async () => {
    const { client } = renderMcp()
    await userEvent.click(screen.getByRole('button', { name: 'Verificar conexão do UnificaMail' }))
    expect(await screen.findByText('O UnificaMail está pronto. Recarregue seu agente se ele não tiver conectado.')).toBeInTheDocument()
    expect(client.diagnoseMcp).toHaveBeenCalledOnce()
    expect(client.getEmail).not.toHaveBeenCalled()
    expect(client.listEmails).not.toHaveBeenCalled()
    expect(screen.queryByRole('list', { name: 'Clientes conectados' })).not.toBeInTheDocument()
  })

  it('gives the next step when the server is disabled and when setup fails', async () => {
    const client = testClient()
    client.diagnoseMcp.mockResolvedValue({ ok: false, code: 'disabled' })
    client.setupMcpAgent.mockRejectedValue(new Error('failed'))
    renderMcp(client)
    await userEvent.click(screen.getByRole('button', { name: 'Verificar conexão do UnificaMail' }))
    expect(await screen.findByText('Ative o servidor MCP acima e verifique novamente.')).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Configurar OpenCode' }))
    expect(await screen.findByText('Não foi possível concluir a configuração do MCP')).toBeInTheDocument()
    expect(screen.queryByText('Configuração adicionada')).not.toBeInTheDocument()
  })

  it('keeps an import failure on its client row and clears it while retrying', async () => {
    const client = testClient()
    const agent = (await client.getMcpAgents()).find((agent) => agent.id === 'cursor')!
    client.setupMcpAgent.mockResolvedValueOnce({ state: 'unavailable', agent })
    renderMcp(client)
    const connect = await screen.findByRole('button', { name: 'Configurar Cursor' })
    const row = connect.closest('[data-slot="field"]') as HTMLElement
    await userEvent.click(connect)
    expect(await within(row).findByRole('alert')).toHaveTextContent('A configuração automática está indisponível. Use a configuração copiada.')
    const otherRow = screen.getByRole('button', { name: 'Configurar Codex' }).closest('[data-slot="field"]') as HTMLElement
    expect(within(otherRow).queryByRole('alert')).not.toBeInTheDocument()

    let finish: () => void = () => undefined
    client.setupMcpAgent.mockImplementationOnce(() => new Promise((resolve) => { finish = () => resolve({ state: 'handoff', agent }) }))
    await userEvent.click(connect)
    expect(within(row).queryByRole('alert')).not.toBeInTheDocument()
    finish()
    expect(await within(row).findByText('Importação aberta no cliente. Conclua a confirmação nele para conectar.')).toBeInTheDocument()
    expect(within(row).queryByText(/^(?:Não configurado|Nenhum configurado)$/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Verificar configurações' }))
    await waitFor(() => expect(within(row).queryByText('Importação aberta no cliente. Conclua a confirmação nele para conectar.')).not.toBeInTheDocument())
  })

  it('keeps thrown diagnostics errors in the connection check group', async () => {
    const client = testClient()
    client.diagnoseMcp.mockRejectedValueOnce(new Error('diagnostic failed'))
    renderMcp(client)
    const check = screen.getByRole('button', { name: 'Verificar conexão do UnificaMail' })
    const group = check.closest('section') as HTMLElement
    await userEvent.click(check)
    expect(await within(group).findByRole('alert')).toBeInTheDocument()
    const agentGroup = (await screen.findByRole('button', { name: 'Configurar Cursor' })).closest('section') as HTMLElement
    expect(within(agentGroup).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('copies the selected client format instead of the generic JSON', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    renderMcp()
    await userEvent.click(await screen.findByRole('button', { name: 'Copiar configuração de Codex' }))
    expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining('[mcp_servers.unificamail]'))
    await userEvent.click(screen.getByRole('button', { name: 'Copiar configuração de OpenCode' }))
    expect(JSON.parse(writeText.mock.calls.at(-1)![0] as string)).toMatchObject({ mcp: { servers: { unificamail: { type: 'local', command: ['/opt/UnificaMail/unificamail-mcp', '--discovery', '/data/mcp-discovery.json'] } } } })
    await userEvent.click(screen.getByRole('button', { name: 'Copiar configuração de Hermes' }))
    expect(writeText).toHaveBeenLastCalledWith('mcp_servers:\n  unificamail:\n    command: "/opt/UnificaMail/unificamail-mcp"\n    args:\n      - "--discovery"\n      - "/data/mcp-discovery.json"\n')
    await userEvent.click(screen.getByRole('button', { name: 'Copiar configuração de Kimi Code' }))
    expect(JSON.parse(writeText.mock.calls.at(-1)![0] as string)).toEqual(JSON.parse(SNIPPET))
    await userEvent.click(screen.getByRole('button', { name: 'Copiar configuração de ZCode' }))
    expect(JSON.parse(writeText.mock.calls.at(-1)![0] as string)).toEqual({ mcp: { servers: { unificamail: { command: '/opt/UnificaMail/unificamail-mcp', args: ['--discovery', '/data/mcp-discovery.json'] } } } })
  })

  it('sets up and removes ZCode without claiming a live connection', async () => {
    const { client } = renderMcp()
    expect(await screen.findByText('Usa sua configuração de usuário do ZCode. Envie /reload em uma tarefa aberta do ZCode após a configuração.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Configurar ZCode' }))
    expect(client.setupMcpAgent).toHaveBeenCalledWith('zcode', false)
    expect(await screen.findByText('Configuração adicionada. Recarregue o cliente para conectar.')).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Status' })).toHaveTextContent('Desativado')
    await userEvent.click(screen.getByRole('button', { name: 'Remover configuração de ZCode' }))
    expect(client.removeMcpAgent).toHaveBeenCalledWith('zcode')
    expect(await screen.findByText('Configuração do UnificaMail removida. Recarregue o cliente para desconectar.')).toBeInTheDocument()

    const agents = await client.getMcpAgents()
    client.getMcpAgents.mockResolvedValueOnce(agents.map((agent) => agent.id === 'zcode' ? { ...agent, configuration: 'unavailable', available: false } : agent))
    await userEvent.click(screen.getByRole('button', { name: 'Verificar configurações' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Configurar ZCode' })).toBeDisabled())
    expect(screen.getByRole('button', { name: 'Copiar configuração de ZCode' })).toBeEnabled()
    expect(screen.getByText('A configuração automática está indisponível aqui. Copie a configuração para configurar o cliente manualmente.')).toBeInTheDocument()
    expect(screen.queryByText('Usa sua configuração de usuário do ZCode. Envie /reload em uma tarefa aberta do ZCode após a configuração.')).not.toBeInTheDocument()
  })

  it('sets up and removes Hermes and disables automatic setup when unavailable', async () => {
    const { client } = renderMcp()
    await userEvent.click(await screen.findByRole('button', { name: 'Configurar Hermes' }))
    expect(client.setupMcpAgent).toHaveBeenCalledWith('hermes', false)
    expect(await screen.findByText('Configuração adicionada. Recarregue o cliente para conectar.')).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Remover configuração de Hermes' }))
    expect(client.removeMcpAgent).toHaveBeenCalledWith('hermes')
    expect(await screen.findByText('Configuração do UnificaMail removida. Recarregue o cliente para desconectar.')).toBeInTheDocument()

    const agents = await client.getMcpAgents()
    client.getMcpAgents.mockResolvedValueOnce(agents.map((agent) => agent.id === 'hermes' ? { ...agent, configuration: 'unavailable', available: false } : agent))
    await userEvent.click(screen.getByRole('button', { name: 'Verificar configurações' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Configurar Hermes' })).toBeDisabled())
    expect(screen.getByRole('button', { name: 'Copiar configuração de Hermes' })).toBeEnabled()
  })

  it('sets up and removes Kimi Code and disables automatic setup when unavailable', async () => {
    const { client } = renderMcp()
    await userEvent.click(await screen.findByRole('button', { name: 'Configurar Kimi Code' }))
    expect(client.setupMcpAgent).toHaveBeenCalledWith('kimiCode', false)
    expect(await screen.findByText('Configuração adicionada. Recarregue o cliente para conectar.')).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Remover configuração de Kimi Code' }))
    expect(client.removeMcpAgent).toHaveBeenCalledWith('kimiCode')
    expect(await screen.findByText('Configuração do UnificaMail removida. Recarregue o cliente para desconectar.')).toBeInTheDocument()

    const agents = await client.getMcpAgents()
    client.getMcpAgents.mockResolvedValueOnce(agents.map((agent) => agent.id === 'kimiCode' ? { ...agent, configuration: 'unavailable', available: false } : agent))
    await userEvent.click(screen.getByRole('button', { name: 'Verificar configurações' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Configurar Kimi Code' })).toBeDisabled())
    expect(screen.getByRole('button', { name: 'Copiar configuração de Kimi Code' })).toBeEnabled()
  })

  it('asks for confirmation before turning the server on, and cancel keeps it off', async () => {
    const { client } = renderMcp()
    const toggle = await screen.findByRole('switch', { name: 'Ativar o servidor MCP' })
    await userEvent.click(toggle)
    const confirm = await screen.findByRole('alertdialog')
    expect(confirm).toHaveTextContent('ler e-mails e rascunhos de todas as contas')
    expect(confirm).toHaveTextContent('criar, editar e excluir rascunhos')
    expect(confirm).toHaveTextContent('enviar e-mails sem confirmação por mensagem')
    expect(confirm).toHaveTextContent('sincronizar sinalizadores de lido e com estrela')
    expect(confirm).toHaveTextContent('Mover e-mails atualiza a caixa de correio no servidor')
    expect(confirm).toHaveTextContent('O arquivamento permanece neste dispositivo')
    expect(confirm).toHaveTextContent('E-mails recebidos não podem ser excluídos')
    expect(confirm).toHaveTextContent('Programas em execução como seu usuário do sistema podem se conectar')
    expect(confirm).toHaveTextContent('ler arquivos locais para anexar')
    expect(confirm).toHaveTextContent('desativar aqui a qualquer momento')
    expect(client.setMcpEnabled).not.toHaveBeenCalled()
    await userEvent.click(within(confirm).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(client.setMcpEnabled).not.toHaveBeenCalled()
    expect(toggle).not.toBeChecked()
  })

  it('turns the server on after confirming and off again without asking', async () => {
    const { client } = renderMcp()
    const toggle = await screen.findByRole('switch', { name: 'Ativar o servidor MCP' })
    await userEvent.click(toggle)
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /^(?:Ativar|Ativado)$/ }))
    await waitFor(() => expect(client.setMcpEnabled).toHaveBeenCalledWith(true))
    await waitFor(() => expect(toggle).toBeChecked())
    await userEvent.click(toggle)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    await waitFor(() => expect(client.setMcpEnabled).toHaveBeenLastCalledWith(false))
    await waitFor(() => expect(toggle).not.toBeChecked())
  })

  it('shows a failed change and leaves the switch where it was', async () => {
    const client = testClient()
    client.setMcpEnabled.mockRejectedValue(new Error('boom'))
    renderMcp(client)
    const toggle = await screen.findByRole('switch', { name: 'Ativar o servidor MCP' })
    await userEvent.click(toggle)
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /^(?:Ativar|Ativado)$/ }))
    expect(await screen.findByText('Não foi possível alterar a configuração do servidor MCP')).toBeInTheDocument()
    expect(toggle).not.toBeChecked()
  })

  it('keeps Trash permission off by default, confirms before enabling, shows persistent notice, and turns off cleanly', async () => {
    const { client } = renderMcp()
    const mcpToggle = await screen.findByRole('switch', { name: 'Ativar o servidor MCP' })
    const trashToggle = screen.getByRole('switch', { name: 'Permitir que agentes externos movam e-mails para a Lixeira' })
    expect(trashToggle).not.toBeChecked()
    expect(trashToggle).toHaveAttribute('aria-disabled', 'true')

    await userEvent.click(mcpToggle)
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /^(?:Ativar|Ativado)$/ }))
    await waitFor(() => expect(trashToggle).not.toHaveAttribute('aria-disabled', 'true'))
    expect(screen.queryByRole('note')).not.toBeInTheDocument()

    await userEvent.click(trashToggle)
    const confirm = await screen.findByRole('alertdialog')
    expect(confirm).toHaveTextContent('para a pasta Lixeira de cada conta')
    expect(confirm).toHaveTextContent('Esvaziar a Lixeira, excluir permanentemente')
    expect(client.setMcpAllowTrash).not.toHaveBeenCalled()
    await userEvent.click(within(confirm).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(client.setMcpAllowTrash).not.toHaveBeenCalled()
    expect(trashToggle).not.toBeChecked()

    await userEvent.click(trashToggle)
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Permitir mover para a Lixeira' }))
    await waitFor(() => expect(client.setMcpAllowTrash).toHaveBeenCalledWith(true))
    await waitFor(() => expect(trashToggle).toBeChecked())
    expect(await screen.findByRole('note')).toHaveTextContent('Ferramentas externas conectadas podem atualmente mover mensagens para a Lixeira')

    await userEvent.click(trashToggle)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    await waitFor(() => expect(client.setMcpAllowTrash).toHaveBeenLastCalledWith(false))
    await waitFor(() => expect(trashToggle).not.toBeChecked())
    expect(screen.queryByRole('note')).not.toBeInTheDocument()

    // Turning the MCP server off clears allowTrash so re-enabling requires confirming again.
    await userEvent.click(trashToggle)
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Permitir mover para a Lixeira' }))
    await waitFor(() => expect(trashToggle).toBeChecked())
    await userEvent.click(mcpToggle)
    await waitFor(() => expect(client.setMcpEnabled).toHaveBeenLastCalledWith(false))
    await waitFor(() => expect(trashToggle).not.toBeChecked())
    expect(trashToggle).toHaveAttribute('aria-disabled', 'true')
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
    await userEvent.click(mcpToggle)
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /^(?:Ativar|Ativado)$/ }))
    await waitFor(() => expect(mcpToggle).toBeChecked())
    expect(trashToggle).not.toBeChecked()
  })

  it('allows turning off a lingering Trash permission even when the MCP server is off', async () => {
    const client = testClient()
    const base = await client.getSettings()
    let allowTrash = true
    let revision = base.revision
    client.getSettings.mockImplementation(async () => ({
      ...base,
      revision,
      settings: { ...base.settings, mcp: { enabled: false, allowTrash } },
    }))
    client.setMcpAllowTrash.mockImplementation(async (next) => {
      allowTrash = next
      revision += 1
      return { state: 'off' }
    })
    renderMcp(client)
    const mcpToggle = await screen.findByRole('switch', { name: 'Ativar o servidor MCP' })
    const trashToggle = screen.getByRole('switch', { name: 'Permitir que agentes externos movam e-mails para a Lixeira' })
    expect(mcpToggle).not.toBeChecked()
    expect(trashToggle).toBeChecked()
    expect(trashToggle).not.toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('note')).toBeInTheDocument()

    await userEvent.click(trashToggle)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    await waitFor(() => expect(client.setMcpAllowTrash).toHaveBeenCalledWith(false))
    await waitFor(() => expect(trashToggle).not.toBeChecked())
    expect(trashToggle).toHaveAttribute('aria-disabled', 'true')
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })

  it('shows a failed Trash permission change and keeps the switch off', async () => {
    const client = testClient()
    client.setMcpAllowTrash.mockRejectedValue(new Error('denied'))
    renderMcp(client)
    await userEvent.click(await screen.findByRole('switch', { name: 'Ativar o servidor MCP' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /^(?:Ativar|Ativado)$/ }))
    const trashToggle = screen.getByRole('switch', { name: 'Permitir que agentes externos movam e-mails para a Lixeira' })
    await waitFor(() => expect(trashToggle).not.toHaveAttribute('aria-disabled', 'true'))

    await userEvent.click(trashToggle)
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Permitir mover para a Lixeira' }))
    expect(await screen.findByText('Não foi possível alterar a permissão de Lixeira do MCP')).toBeInTheDocument()
    expect(trashToggle).not.toBeChecked()
  })

  it('renders off, running with the client name, and every failure reason', async () => {
    const { client, push } = pushableClient()
    renderMcp(client)
    expect(await screen.findByRole('status')).toHaveTextContent('Desativado')
    push({ state: 'running', clients: [] })
    expect(await screen.findByText('Em execução, 0 cliente conectado')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Clientes conectados' })).not.toBeInTheDocument()
    push({ state: 'running', clients: [{ label: 'Claude Code' }, { label: null }, { label: 'Claude Code' }, { label: 'Cursor' }] })
    expect(await screen.findByText('Em execução, 4 clientes conectados')).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Clientes conectados' })
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Claude Code ×2', 'Cliente desconhecido', 'Cursor'])
    expect(screen.queryByText(/Conexões recentes/)).not.toBeInTheDocument()
    const reasons = { endpointInUse: 'já está em uso', endpointCreateFailed: 'Não foi possível criar o endpoint local', permissionDenied: 'O sistema negou acesso', discoveryWriteFailed: 'Não foi possível gravar o arquivo de informações de conexão', tokenUnavailable: 'Não foi possível gerar um token seguro', acceptFailed: 'O listener parou durante a execução' }
    for (const [code, text] of Object.entries(reasons)) {
      push({ state: 'failed', code } as McpStatus)
      expect(await screen.findByText(new RegExp(`Falha ao iniciar: .*${text}`))).toBeInTheDocument()
    }
  })

  it('copies the exact mcpServers snippet with --discovery and shows the command path', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    renderMcp()
    await userEvent.click(screen.getByRole('button', { name: 'Copiar configuração do cliente' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(SNIPPET))
    expect(JSON.parse(writeText.mock.calls[0][0] as string)).toEqual({ mcpServers: { unificamail: { command: '/opt/UnificaMail/unificamail-mcp', args: ['--discovery', '/data/mcp-discovery.json'] } } })
    expect(await screen.findByText('Configuração do cliente copiada')).toBeInTheDocument()
  })

  it('keeps manual setup collapsed, shows shortened paths and copies full ones', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    renderMcp()
    const trigger = await screen.findByRole('button', { name: 'Configuração manual' })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByTestId('mcp-command-path')).not.toBeInTheDocument()
    await userEvent.click(trigger)
    expect(await screen.findByTestId('mcp-command-path')).toHaveTextContent('/opt/UnificaMail/unificamail-mcp')
    expect(screen.getByTestId('mcp-discovery-path')).toHaveTextContent('~/data/mcp-discovery.json')
    await userEvent.click(screen.getByRole('button', { name: 'Copiar Caminho do arquivo de informações de conexão' }))
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith('/data/mcp-discovery.json'))
    await userEvent.click(screen.getByRole('button', { name: 'Copiar Caminho do programa' }))
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith('/opt/UnificaMail/unificamail-mcp'))
  })
})
