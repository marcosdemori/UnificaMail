import { render, screen } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { testClient } from '@/features/accounts/test-fixtures'
import { withTitleBar } from '@/test/title-bar'
import { ThemeToggle } from './theme-toggle'

describe('ThemeToggle', () => {
  it('cycles system, light, dark and saves each step', async () => {
    const client = testClient()
    render(withTitleBar(<ThemeToggle client={client} />))
    await userEvent.click(await screen.findByRole('button', { name: 'Aparência: Seguir o sistema. Mudar para Claro' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Aparência: Claro. Mudar para Escuro' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Aparência: Escuro. Mudar para Seguir o sistema' }))
    expect(client.updateSettings.mock.calls.map(([patch]) => patch.appearance?.theme)).toEqual(['light', 'dark', 'system'])
  })
})
