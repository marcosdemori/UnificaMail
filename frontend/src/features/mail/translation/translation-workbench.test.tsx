import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createMockClient } from '@/lib/mock-client'
import { withTitleBar } from '@/test/title-bar'
import { Workbench } from '../workbench'

async function openFirstMessage(client = createMockClient()) {
  render(withTitleBar(<Workbench client={client} />))
  const list = await screen.findByRole('list', { name: 'Lista de mensagens' })
  await userEvent.click(await within(list).findByText('Revisão do roteiro de produto do 3º trimestre'))
  expect(await screen.findByRole('heading', { level: 2, name: 'Revisão do roteiro de produto do 3º trimestre' })).toBeInTheDocument()
  return client
}

describe('translation in the workbench', () => {
  it('sends "Abrir configurações" from the toolbar popover to the translation page of the settings', async () => {
    const client = createMockClient()
    const settings = (await client.getSettings()).settings.translation
    await client.updateSettings({ translation: { ...settings, provider: null } })
    await openFirstMessage(client)
    await userEvent.click(await screen.findByRole('button', { name: 'Traduzir' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir configurações' }))
    const dialog = await screen.findByRole('dialog', { name: 'Configurações' })
    expect(await within(dialog).findByRole('combobox', { name: /^(?:Serviços|Serviço)$/ })).toHaveTextContent('Não traduzir')
    expect(within(dialog).getByRole('heading', { level: 2, name: 'Traduzir' })).toBeInTheDocument()
  })

  it('offers the palette commands for the open message and flips between translation and original', async () => {
    const client = createMockClient()
    await client.setTranslationKey('deepl', 'key')
    const settings = (await client.getSettings()).settings.translation
    await client.updateSettings({ translation: { ...settings, provider: 'deepl', consentedProvider: 'deepl' } })
    await openFirstMessage(client)
    await userEvent.click(screen.getByRole('button', { name: 'Buscar mensagens' }))
    await userEvent.type(await screen.findByRole('combobox'), 'Tradução')
    await userEvent.click(await screen.findByRole('option', { name: 'Traduzir esta mensagem' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Traduzir' })).toHaveAttribute('aria-pressed', 'true'), { timeout: 3000 })
    expect(screen.getByRole('status', { name: 'Tradução' })).toHaveTextContent('Traduzido de chinês')
    await userEvent.click(screen.getByRole('button', { name: 'Buscar mensagens' }))
    await userEvent.type(await screen.findByRole('combobox'), 'original')
    await userEvent.click(await screen.findByRole('option', { name: 'Mostrar original' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Traduzir' })).toHaveAttribute('aria-pressed', 'false'))
  })

  it('translates out of the box: hint, consent, translated, without opening the settings', async () => {
    await openFirstMessage()
    expect(screen.queryByRole('dialog', { name: 'Configurações' })).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Traduzir' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Enviar esta mensagem para Microsoft Translate?')
    expect(dialog).toHaveTextContent('O assunto e o texto desta mensagem são enviados para Microsoft Translate')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Traduzir' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Traduzir' })).toHaveAttribute('aria-pressed', 'true'), { timeout: 3000 })
    expect(screen.queryByRole('dialog', { name: 'Configurações' })).not.toBeInTheDocument()
  })

  it('without a service the palette command goes to the settings instead', async () => {
    const client = createMockClient()
    const settings = (await client.getSettings()).settings.translation
    await client.updateSettings({ translation: { ...settings, provider: null } })
    await openFirstMessage(client)
    await userEvent.click(screen.getByRole('button', { name: 'Buscar mensagens' }))
    await userEvent.type(await screen.findByRole('combobox'), 'Tradução')
    await userEvent.click(await screen.findByRole('option', { name: 'Traduzir esta mensagem' }))
    const dialog = await screen.findByRole('dialog', { name: 'Configurações' })
    expect(await within(dialog).findByRole('combobox', { name: /^(?:Serviços|Serviço)$/ })).toBeInTheDocument()
  })
})
