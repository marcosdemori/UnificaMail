import { act, fireEvent, render, screen, waitFor, within } from '@/test/render'
import { invokeAppMenuCommand } from '@/features/app-menu/commands'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMockClient } from '@/lib/mock-client'
import type { UnificaMailClient } from '@/lib/unificamail-client'
import { withTitleBar } from '@/test/title-bar'
import { Workbench } from './workbench'

afterEach(() => localStorage.clear())

/** A mock client with a model to talk to and the consent given, as a configured assistant has. */
async function withAssistant(client: UnificaMailClient = createMockClient()) {
  const { connectionId } = await client.aiSaveConnection({ id: null, providerId: 'custom', name: 'Mock', protocol: 'openaiCompatible', baseUrl: 'https://example.test', useProxy: false, apiKey: 'k', verify: false })
  await client.aiSetDefaultModel({ connectionId, modelId: 'large-1', name: 'Large 1', contextLength: 200000, outputLength: 32000, toolCall: true })
  await client.assistantGrantConsent()
  return client
}

const capsule = () => screen.findByRole('button', { name: /^Pergunte sobre/ })
const island = () => screen.findByRole('complementary', { name: 'Assistente de IA' })
const list = () => document.querySelector('[data-slot="workbench-list"]')!

async function openFirstEmail() {
  const rows = await screen.findByRole('list', { name: 'Lista de mensagens' })
  await waitFor(() => expect(rows.querySelector('[data-email-id]')).not.toBeNull())
  await userEvent.click(rows.querySelector<HTMLElement>('[data-email-id]')!)
  await screen.findByRole('toolbar', { name: 'Ações da mensagem' })
}

describe('the assistant beside the mail', () => {
  it('uses the assistant shortcut from its input after menu opening and respects IME and handled keys', async () => {
    render(withTitleBar(<Workbench client={await withAssistant()} />))
    await capsule()
    act(() => { expect(invokeAppMenuCommand('toggleAssistant')).toBe(true) })
    const input = within(await island()).getByRole('textbox')
    await waitFor(() => expect(input).toHaveFocus())
    const shortcut = { code: 'KeyJ', key: 'j', metaKey: true }
    fireEvent.keyDown(input, { ...shortcut, isComposing: true })
    expect(input).toBeInTheDocument()
    input.addEventListener('keydown', (event) => event.preventDefault(), { once: true })
    fireEvent.keyDown(input, shortcut)
    expect(input).toBeInTheDocument()
    fireEvent.keyDown(input, shortcut)
    expect(input).not.toBeInTheDocument()
  })

  it('rises suggestions on hover and asks the one chosen about the open email', async () => {
    const client = await withAssistant()
    const start = vi.spyOn(client, 'assistantStart')
    render(withTitleBar(<Workbench client={client} />))
    await openFirstEmail()
    const button = await capsule()
    expect(button).toHaveAttribute('aria-expanded', 'false')
    await userEvent.hover(button)
    const group = await screen.findByRole('group', { name: 'Perguntas sugeridas' })
    expect(button).toHaveAttribute('aria-expanded', 'true')
    const picks = within(group).getAllByRole('button')
    expect(picks).toHaveLength(3)
    const chosen = picks[0].textContent!
    await userEvent.click(picks[0])
    await island()
    await waitFor(() => expect(start).toHaveBeenCalledWith({ kind: expect.objectContaining({ type: 'chat', message: chosen, context: expect.objectContaining({ type: 'email' }) }) }))
  })

  it('opens the suggestions from the keyboard too, and Esc folds them', async () => {
    render(withTitleBar(<Workbench client={await withAssistant()} />))
    const button = await capsule()
    act(() => button.focus())
    const group = await screen.findByRole('group', { name: 'Perguntas sugeridas' })
    fireEvent.keyDown(button, { key: 'ArrowUp' })
    expect(within(group).getAllByRole('button').at(-1)).toHaveFocus()
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Perguntas sugeridas' })).not.toBeInTheDocument())
    expect(button).toHaveFocus()
  })

  it('hides the capsule while the inline composer is open, and the shortcut still opens the assistant on the draft', async () => {
    const client = await withAssistant()
    const { settings } = await client.getSettings()
    await client.updateSettings({ compose: { ...settings.compose, openMode: 'inline' } })
    render(withTitleBar(<Workbench client={client} />))
    await capsule()
    await userEvent.click(screen.getAllByRole('button', { name: /^Escrever$/ })[0])
    await screen.findByRole('region', { name: /^Escrever$/ })
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Pergunte sobre/ })).not.toBeInTheDocument())
    act(() => { expect(invokeAppMenuCommand('toggleAssistant')).toBe(true) })
    expect(within(await island()).getByRole('textbox')).toHaveAttribute('placeholder', 'Pergunte sobre este rascunho')
  })

  it('has no capsule without a usable model', async () => {
    render(withTitleBar(<Workbench client={createMockClient()} />))
    await screen.findByRole('list', { name: 'Lista de mensagens' })
    expect(screen.queryByRole('button', { name: /^Pergunte sobre/ })).not.toBeInTheDocument()
  })

  it('opens beside the reader, shows one pane at a time and leaves the saved layout alone', async () => {
    const client = await withAssistant()
    render(withTitleBar(<Workbench client={client} />))
    expect(await capsule()).toHaveTextContent('Pergunte sobre seus e-mails')
    await openFirstEmail()
    await userEvent.click(await capsule())

    const aside = await island()
    // The reader stays in view and the list steps aside, as in single-pane reading.
    await waitFor(() => expect(list()).toHaveAttribute('aria-hidden', 'true'))
    const reader = document.querySelector<HTMLElement>('[data-slot="workbench-reader"]')!
    const subject = within(reader).getByRole('heading', { level: 2 }).textContent!
    expect(within(aside).getByText(subject)).toBeInTheDocument()
    await waitFor(() => expect(within(aside).getByRole('textbox')).toHaveFocus())
    expect(screen.queryByRole('button', { name: /^Pergunte sobre/ })).not.toBeInTheDocument()

    await userEvent.click(within(aside).getByRole('button', { name: 'Fechar o assistente de IA' }))
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Assistente de IA' })).not.toBeInTheDocument())
    expect(list()).not.toHaveAttribute('aria-hidden')
    expect((await client.getSettings()).settings.layout.readingMode).toBe('split')
  })

  it('sends what is on screen with the message, unless that is dropped', async () => {
    const client = await withAssistant()
    const start = vi.spyOn(client, 'assistantStart')
    render(withTitleBar(<Workbench client={client} />))
    await openFirstEmail()
    await userEvent.click(await capsule())
    const aside = await island()
    const field = within(aside).getByRole('textbox')
    await userEvent.type(field, 'O que esta mensagem diz{Enter}')
    await waitFor(() => expect(start).toHaveBeenCalled())
    const first = start.mock.calls.at(-1)![0].kind
    expect(first).toMatchObject({ type: 'chat', message: 'O que esta mensagem diz', context: { type: 'email' } })
    await waitFor(() => expect(within(aside).getByRole('textbox')).not.toHaveAttribute('readonly'), { timeout: 8000 })

    await userEvent.click(within(aside).getByRole('button', { name: 'Deixar isso de fora' }))
    await userEvent.type(within(aside).getByRole('textbox'), 'Há mais alguma coisa{Enter}')
    await waitFor(() => expect(start.mock.calls.at(-1)![0].kind).toMatchObject({ message: 'Há mais alguma coisa' }))
    expect(start.mock.calls.at(-1)![0].kind).not.toHaveProperty('context')
  }, 15000)

  it('toggles with Cmd/Ctrl+J and hands the conversation to the Now page', async () => {
    const client = await withAssistant()
    render(withTitleBar(<Workbench client={client} />))
    await capsule()
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', code: 'KeyJ', ctrlKey: true, bubbles: true })) })
    const aside = await island()
    await userEvent.type(within(aside).getByRole('textbox'), 'Olá{Enter}')
    await within(aside).findByText('Olá')

    const nav = within(screen.getByRole('navigation', { name: 'Navegação de caixas de correio' }))
    await userEvent.click(nav.getByRole('button', { name: 'Agora' }))
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Assistente de IA' })).not.toBeInTheDocument())
    // The Now page opens on the same conversation, not on its overview.
    expect(await screen.findByRole('button', { name: 'Voltar' })).toBeInTheDocument()
    expect(screen.getByRole('log')).toHaveTextContent('Olá')

    await userEvent.click(nav.getByRole('button', { name: 'Caixa de entrada' }))
    expect(await capsule()).toBeInTheDocument()
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', code: 'KeyJ', metaKey: true, bubbles: true })) })
    await island()
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', code: 'KeyJ', metaKey: true, bubbles: true })) })
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Assistente de IA' })).not.toBeInTheDocument())
  }, 15000)

  it('keeps single keys and Esc inside the island from acting on the mail', async () => {
    const client = await withAssistant()
    render(withTitleBar(<Workbench client={client} />))
    await openFirstEmail()
    await userEvent.click(await capsule())
    const aside = await island()
    within(aside).getByRole('button', { name: 'Nova conversa' }).focus()
    await userEvent.keyboard('e{Escape}')
    // Still open: neither archived (e) nor closed (Esc).
    expect(screen.getByRole('toolbar', { name: 'Ações da mensagem' })).toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: 'Assistente de IA' })).toBeInTheDocument()
  })
})
