import { useState } from 'react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@/test/render'
import { CommandDialog } from '@/components/ui/command'
import type { DateSearchFilter } from './date-search'
import { DateSearchCalendar } from './date-search-calendar'

async function openCalendar(date: DateSearchFilter = { kind: 'day', day: '2026-10-15' }) {
  const apply = vi.fn()
  function Dialog() {
    const [calendar, setCalendar] = useState(false)
    const [open, setOpen] = useState(true)
    return (
      <CommandDialog open={open} onOpenChange={setOpen}>
        {calendar ? (
          <DateSearchCalendar date={date} weekStartsOn="sunday" onBack={() => setCalendar(false)} onApply={(chosen) => { apply(chosen); setOpen(false) }} />
        ) : <button onClick={() => setCalendar(true)}>Escolher data</button>}
      </CommandDialog>
    )
  }
  render(<Dialog />)
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Escolher data' }))
  return { user, apply }
}

const button = (name: string) => screen.getByRole('button', { name })

describe('date search calendar', () => {
  it('opens on the active date, follows the first weekday setting, and goes back on Escape', async () => {
    const { user, apply } = await openCalendar()
    expect(button('15 de outubro de 2026')).toHaveFocus()
    expect(screen.getByText('dom.').nextElementSibling).toHaveTextContent('seg.')
    await user.keyboard('{Escape}')
    expect(button('Escolher data')).toBeInTheDocument()
    expect(apply).not.toHaveBeenCalled()
  })

  it('applies a single day immediately', async () => {
    const { user, apply } = await openCalendar()
    await user.click(button('1 de outubro de 2026'))
    expect(apply).toHaveBeenCalledExactlyOnceWith({ kind: 'day', day: '2026-10-01' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('extends an existing date with Shift-click', async () => {
    const { user, apply } = await openCalendar()
    await user.keyboard('{Shift>}')
    await user.click(button('3 de outubro de 2026'))
    await user.keyboard('{/Shift}')
    expect(apply).toHaveBeenCalledExactlyOnceWith({ kind: 'range', startDay: '2026-10-03', endDay: '2026-10-15' })
  })

  it('previews a reverse drag and applies the closed range on release', async () => {
    const { user, apply } = await openCalendar()
    await user.pointer([
      { keys: '[MouseLeft>]', target: button('3 de outubro de 2026') },
      { target: button('1 de outubro de 2026') },
    ])
    expect(button('2 de outubro de 2026')).toHaveAttribute('aria-pressed', 'true')
    expect(apply).not.toHaveBeenCalled()
    await user.pointer('[/MouseLeft]')
    expect(apply).toHaveBeenCalledExactlyOnceWith({ kind: 'range', startDay: '2026-10-01', endDay: '2026-10-03' })
  })

  it('moves and extends across a month boundary with the keyboard', async () => {
    const { user, apply } = await openCalendar({ kind: 'day', day: '2026-10-30' })
    await user.keyboard('{ArrowRight}{Shift>}{ArrowDown}{/Shift}')
    expect(button('7 de novembro de 2026')).toHaveFocus()
    expect(button('4 de novembro de 2026')).toHaveAttribute('aria-pressed', 'true')
    await user.keyboard('{Enter}')
    expect(apply).toHaveBeenCalledExactlyOnceWith({ kind: 'range', startDay: '2026-10-31', endDay: '2026-11-07' })
  })

  it('zooms out and immediately applies an entire month', async () => {
    const { user, apply } = await openCalendar()
    await user.click(button('Página anterior'))
    await user.click(button('setembro de 2026'))
    await user.click(button('mar.'))
    expect(apply).toHaveBeenCalledExactlyOnceWith({ kind: 'month', month: '2026-03' })
  })

  it('pages through twelve years and immediately applies one', async () => {
    const { user, apply } = await openCalendar()
    await user.click(button('outubro de 2026'))
    await user.click(button('2026'))
    await user.click(button('Página anterior'))
    await user.click(button('2014'))
    expect(apply).toHaveBeenCalledExactlyOnceWith({ kind: 'year', year: '2014' })
  })

  it('moves through the three-column month grid across years and applies the focused month', async () => {
    const { user, apply } = await openCalendar({ kind: 'month', month: '2026-12' })
    await user.click(button('dezembro de 2026'))
    expect(button('dez.')).toHaveFocus()
    expect(button('dez.')).toHaveAttribute('aria-pressed', 'true')
    await user.keyboard('{ArrowRight}')
    expect(button('2027')).toBeInTheDocument()
    expect(button('jan.')).toHaveFocus()
    expect(button('jan.')).toHaveAttribute('aria-pressed', 'false')
    await user.keyboard('{ArrowDown}')
    expect(button('abr.')).toHaveFocus()
    await user.keyboard('{ArrowUp}{ArrowLeft}')
    expect(button('dez.')).toHaveFocus()
    await user.keyboard('{ArrowUp}{Enter}')
    expect(apply).toHaveBeenCalledExactlyOnceWith({ kind: 'month', month: '2026-09' })
  })

  it('moves through the three-column year grid across pages and applies the focused year', async () => {
    const { user, apply } = await openCalendar({ kind: 'year', year: '2027' })
    await user.click(button('janeiro de 2027'))
    await user.click(button('2027'))
    expect(button('2027')).toHaveAttribute('aria-pressed', 'true')
    await user.keyboard('{ArrowRight}')
    expect(button('2028')).toHaveFocus()
    expect(button('2028')).toHaveAttribute('aria-pressed', 'false')
    await user.keyboard('{ArrowLeft}{ArrowDown}')
    expect(button('2030')).toHaveFocus()
    await user.keyboard('{ArrowUp}{Enter}')
    expect(apply).toHaveBeenCalledExactlyOnceWith({ kind: 'year', year: '2027' })
  })

  it('marks the current month and year independently of the selection and returns one level per Escape', async () => {
    const now = new Date()
    const { user, apply } = await openCalendar({ kind: 'today' })
    const monthTitle = now.toLocaleDateString('pt-BR', { year: 'numeric', month: 'long' })
    const shortMonth = now.toLocaleDateString('pt-BR', { month: 'short' })
    const year = String(now.getFullYear())
    await user.click(button(monthTitle))
    expect(button(shortMonth)).toHaveAttribute('aria-current', 'date')
    expect(button(shortMonth)).toHaveAttribute('aria-pressed', 'false')
    await user.click(button(year))
    expect(button(year)).toHaveAttribute('aria-current', 'date')
    expect(button(year)).toHaveAttribute('aria-pressed', 'false')
    await user.keyboard('{Escape}')
    expect(button(shortMonth)).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(button(now.toLocaleDateString('pt-BR', { dateStyle: 'long' }))).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(button('Escolher data')).toBeInTheDocument()
    expect(apply).not.toHaveBeenCalled()
  })

  it('returns directly to search with the back button from the year grid', async () => {
    const { user, apply } = await openCalendar()
    await user.click(button('outubro de 2026'))
    await user.click(button('2026'))
    await user.click(button('Voltar à busca'))
    expect(button('Escolher data')).toBeInTheDocument()
    expect(apply).not.toHaveBeenCalled()
  })

  it('applies a rolling preset as a rule', async () => {
    const { user, apply } = await openCalendar()
    await user.click(button('Últimos 30 dias'))
    expect(apply).toHaveBeenCalledExactlyOnceWith({ kind: 'lastDays', days: 30 })
  })

  it.each([
    ['0000-01-01', '{ArrowLeft}'],
    ['9999-12-31', '{ArrowRight}'],
  ])('keeps focus at the four-digit calendar limit %s', async (day, arrow) => {
    const { user, apply } = await openCalendar({ kind: 'day', day })
    const focused = document.activeElement
    expect(focused).toHaveAttribute('data-day', day)
    await user.keyboard(arrow)
    expect(focused).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(apply).toHaveBeenCalledExactlyOnceWith({ kind: 'day', day })
  })

  it('uses the last representable local day as the Shift-click anchor', async () => {
    const { user, apply } = await openCalendar({ kind: 'day', day: '9999-12-31' })
    await user.keyboard('{Shift>}')
    await user.click(button('29 de dezembro de 9999'))
    await user.keyboard('{/Shift}')
    expect(apply).toHaveBeenCalledExactlyOnceWith({ kind: 'range', startDay: '9999-12-29', endDay: '9999-12-31' })
  })
})
