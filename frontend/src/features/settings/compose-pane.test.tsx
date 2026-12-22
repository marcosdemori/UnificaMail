import { describe, expect, it } from 'vitest'
import userEvent from '@testing-library/user-event'
import { render, screen, waitFor, within } from '@/test/render'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import { ComposePane } from './compose-pane'

describe('compose account choices', () => {
  it('uses display order for choices while retaining the saved default sender', async () => {
    const first = exampleAccount()
    const second = exampleAccount({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', displayName: 'Pessoal', emailAddress: 'home@example.com' })
    const client = testClient([first, second])
    await client.updateSettings({ compose: { defaultAccountId: first.id, undoSendSeconds: 0, openMode: 'window' }, layout: { accountOrder: [second.id, first.id] } })
    client.updateSettings.mockClear()
    render(<ComposePane client={client} />)
    const sender = await screen.findByRole('combobox', { name: /^(?:Remetente padrão|Conta de envio padrão)$/ })
    expect(sender).toHaveTextContent(first.emailAddress)
    await userEvent.click(sender)
    const options = await screen.findAllByRole('option')
    expect(options).toHaveLength(3)
    expect(options[1]).toHaveTextContent(second.emailAddress)
    expect(options[2]).toHaveTextContent(first.emailAddress)
    expect(client.updateSettings).not.toHaveBeenCalled()
  })

  it('offers where the composer opens and saves the choice', async () => {
    const client = testClient([exampleAccount()])
    render(<ComposePane client={client} />)
    const mode = await screen.findByRole('radiogroup', { name: 'Abrir editor em' })
    expect(within(mode).getAllByRole('radio').map((option) => option.textContent)).toEqual(['Nova janela', 'Flutuante', 'Painel de leitura'])
    expect(within(mode).getByRole('radio', { name: 'Nova janela' })).toBeChecked()
    await userEvent.click(within(mode).getByRole('radio', { name: 'Flutuante' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenCalledWith({ compose: expect.objectContaining({ openMode: 'floating' }) }))
    expect(within(mode).getByRole('radio', { name: 'Flutuante' })).toBeChecked()
    await userEvent.click(within(mode).getByRole('radio', { name: 'Painel de leitura' }))
    await waitFor(() => expect(client.updateSettings).toHaveBeenCalledWith({ compose: expect.objectContaining({ openMode: 'inline' }) }))
    expect(within(mode).getByRole('radio', { name: 'Painel de leitura' })).toBeChecked()
  })
})
