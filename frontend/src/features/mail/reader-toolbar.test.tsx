import { act, fireEvent, render, screen } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { EmailSummary } from '@/generated/accounts'
import { i18n } from '@/i18n'
import { ReaderToolbar } from './reader-toolbar'
import { labelTextPx, labelledSlotPx, pickLabelMode } from './reader-toolbar-metrics'
import type { EmailSummaryState } from './summary/use-email-summary'
import type { EmailTranslation } from './translation/use-email-translation'

const resizeCallbacks: ResizeObserverCallback[] = []

class FakeResizeObserver {
  private cb: ResizeObserverCallback
  constructor(cb: ResizeObserverCallback) {
    this.cb = cb
    resizeCallbacks.push(cb)
  }
  observe() {}
  unobserve() {}
  disconnect() {
    const idx = resizeCallbacks.indexOf(this.cb)
    if (idx !== -1) resizeCallbacks.splice(idx, 1)
  }
}

function sampleSummary(overrides: Partial<EmailSummary> = {}): EmailSummary {
  return {
    id: 'msg-1',
    accountId: 'acc-1',
    folderId: 'inbox-1',
    subject: 'Weekly Sync',
    from: { name: 'Alice', address: 'alice@example.com' },
    to: { addresses: [], total: 0 },
    preview: 'See you tomorrow',
    receivedAt: '2026-10-20T09:00:00.000Z',
    isRead: false,
    isStarred: false,
    hasAttachment: false,
    bodyState: 'ready',
    previewState: 'ready',
    offlineState: 'offlineReady',
    pendingChanges: false,
    localOnly: false,
    archived: false,
    matchSnippet: null,
    senderGroup: null,
    ...overrides,
  }
}

function fireToolbarWidth(width: number) {
  if (resizeCallbacks.length === 0) throw new Error('ResizeObserver was not registered')
  act(() => {
    for (const cb of [...resizeCallbacks]) {
      cb([{ contentRect: { width } } as ResizeObserverEntry], {} as ResizeObserver)
    }
  })
}

describe('ReaderToolbar responsive overflow', () => {
  const originalRO = globalThis.ResizeObserver

  beforeEach(() => {
    resizeCallbacks.length = 0
    globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver
  })

  afterEach(() => {
    globalThis.ResizeObserver = originalRO
  })

  it('keeps Close and Single/Thread tabs pinned while folding lower-priority buttons into the overflow menu at narrow widths', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    const onFlag = vi.fn()
    const onRespond = vi.fn()
    const onArchive = vi.fn()
    const onSnooze = vi.fn()
    const onDelete = vi.fn()
    const onToggleExpandAll = vi.fn()

    render(
      <TooltipProvider>
        <ReaderToolbar
          summary={sampleSummary()}
          onClose={onClose}
          onFlag={onFlag}
          onRespond={onRespond}
          onArchive={onArchive}
          onSnooze={onSnooze}
          onDelete={onDelete}
          threadControls={{
            canExpandAll: true,
            allExpanded: false,
            onToggleExpandAll,
          }}
          pinnedRight={(
            <Tabs value="thread">
              <TabsList aria-label="Modo de leitura">
                <TabsTrigger value="single">Individual</TabsTrigger>
                <TabsTrigger value="thread">Conversa</TabsTrigger>
              </TabsList>
            </Tabs>
          )}
          report={vi.fn()}
        />
      </TooltipProvider>,
    )

    // Default (width 0 in jsdom): all buttons inline. The more menu stays for
    // "Edit as New", which received mail offers only there.
    expect(screen.getByRole('button', { name: 'Mais ações' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Arquivar' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Adiar' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Adicionar estrela' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Expandir tudo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fechar mensagem' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mais ações' }))
    expect(await screen.findByRole('menuitem', { name: 'Editar como novo' })).toBeInTheDocument()
    await user.keyboard('{Escape}')

    // Shrink available action width to 210px: Tier 4 (Arquivar, Adiar, Excluir, Responder) stays inline,
    // lower tiers fold into `···`, while Close and Single/Thread tabs stay pinned.
    fireToolbarWidth(210)
    expect(screen.getByRole('button', { name: 'Fechar mensagem' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Conversa' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Arquivar$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Adiar' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Adicionar estrela' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Expandir tudo' })).not.toBeInTheDocument()

    const more = screen.getByRole('button', { name: 'Mais ações' })
    await user.click(more)
    const starItem = await screen.findByRole('menuitem', { name: 'Adicionar estrela' })
    await user.click(starItem)
    expect(onFlag).toHaveBeenCalledWith(expect.objectContaining({ id: 'msg-1' }), 'starred', true)

    await user.click(screen.getByRole('button', { name: 'Fechar mensagem' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('isolates a failing translation or summary addon inside FailureBoundary both inline and inside the collapsed overflow menu', async () => {
    const user = userEvent.setup()
    const report = vi.fn()
    const onFlag = vi.fn()
    const brokenSummary = {
      available: true,
      get preferredStyle(): never {
        throw new Error('summary boom')
      },
      get shown(): never {
        throw new Error('summary shown boom')
      },
    } as unknown as EmailSummaryState
    const brokenTranslation = {
      available: true,
      get translationVisible(): never {
        throw new Error('translation boom')
      },
    } as unknown as EmailTranslation

    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      render(
        <TooltipProvider>
          <ReaderToolbar
            summary={sampleSummary()}
            onClose={vi.fn()}
            onFlag={onFlag}
            onRespond={vi.fn()}
            onArchive={vi.fn()}
            onSnooze={vi.fn()}
            onDelete={vi.fn()}
            aiSummary={brokenSummary}
            translation={brokenTranslation}
            report={report}
          />
        </TooltipProvider>,
      )

      // Inline mode: core reader buttons remain usable even though both addons threw.
      expect(screen.getByRole('button', { name: /^Arquivar$/ })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Adiar' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Responder' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Fechar mensagem' })).toBeInTheDocument()
      expect(report).toHaveBeenCalled()

      // Narrow width: Tier 1 folds into `···`; opening the overflow menu must NOT crash
      // even though translation.translationVisible throws inside the collapsed menu item.
      fireToolbarWidth(210)
      const more = screen.getByRole('button', { name: 'Mais ações' })
      await user.click(more)
      const starItem = await screen.findByRole('menuitem', { name: 'Adicionar estrela' })
      await user.click(starItem)
      expect(onFlag).toHaveBeenCalledWith(expect.objectContaining({ id: 'msg-1' }), 'starred', true)
      expect(screen.getByRole('button', { name: 'Fechar mensagem' })).toBeInTheDocument()
    } finally {
      spy.mockRestore()
    }
  })

  it('exposes reload message content inside the more menu at wide widths and hides it for local-only copies', async () => {
    const user = userEvent.setup()
    const onRefetchBody = vi.fn()
    const { rerender } = render(
      <TooltipProvider>
        <ReaderToolbar
          summary={sampleSummary()}
          onClose={vi.fn()}
          onFlag={vi.fn()}
          onRespond={vi.fn()}
          onRefetchBody={onRefetchBody}
          report={vi.fn()}
        />
      </TooltipProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Mais ações' }))
    const reloadItem = await screen.findByRole('menuitem', { name: 'Recarregar conteúdo da mensagem' })
    await user.click(reloadItem)
    expect(onRefetchBody).toHaveBeenCalledTimes(1)

    rerender(
      <TooltipProvider>
        <ReaderToolbar
          summary={sampleSummary()}
          onClose={vi.fn()}
          onFlag={vi.fn()}
          onRespond={vi.fn()}
          onRefetchBody={onRefetchBody}
          refetchingBody
          report={vi.fn()}
        />
      </TooltipProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Mais ações' }))
    expect(await screen.findByRole('menuitem', { name: 'Recarregando conteúdo…' })).toHaveAttribute('aria-disabled', 'true')

    rerender(
      <TooltipProvider>
        <ReaderToolbar
          summary={sampleSummary({ localOnly: true })}
          onClose={vi.fn()}
          onFlag={vi.fn()}
          onRespond={vi.fn()}
          onRefetchBody={onRefetchBody}
          report={vi.fn()}
        />
      </TooltipProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Mais ações' }))
    expect(screen.queryByRole('menuitem', { name: 'Recarregar conteúdo da mensagem' })).not.toBeInTheDocument()
    expect(await screen.findByRole('menuitem', { name: 'Editar como novo' })).toBeInTheDocument()
  })

  it('offers Edit as New inline for sent-like mail and inside the more menu for other mail', async () => {
    const user = userEvent.setup()
    const onRespond = vi.fn()
    const { rerender } = render(
      <TooltipProvider>
        <ReaderToolbar
          summary={sampleSummary()}
          onClose={vi.fn()}
          onFlag={vi.fn()}
          onRespond={onRespond}
          report={vi.fn()}
        />
      </TooltipProvider>,
    )
    // Received mail: no inline button, only the more menu.
    expect(screen.queryByRole('button', { name: 'Editar como novo' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mais ações' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Editar como novo' }))
    expect(onRespond).toHaveBeenCalledWith('editAsNew', undefined)

    // Shift-click inside the more menu flips the compose open mode.
    await user.click(screen.getByRole('button', { name: 'Mais ações' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Editar como novo' }), { shiftKey: true, detail: 1 })
    expect(onRespond).toHaveBeenLastCalledWith('editAsNew', { flip: true })

    rerender(
      <TooltipProvider>
        <ReaderToolbar
          summary={sampleSummary({ localOnly: true })}
          onClose={vi.fn()}
          onFlag={vi.fn()}
          onRespond={onRespond}
          editAsNewProminent
          report={vi.fn()}
        />
      </TooltipProvider>,
    )
    const inline = screen.getByRole('button', { name: 'Editar como novo' })
    await user.click(inline)
    expect(onRespond).toHaveBeenLastCalledWith('editAsNew', undefined)
  })


  it('labels only the reply group once the row is wide enough, keeping triage actions icon-only', () => {
    const onRespond = vi.fn()
    render(
      <TooltipProvider>
        <ReaderToolbar
          summary={sampleSummary()}
          onClose={vi.fn()}
          onFlag={vi.fn()}
          onRespond={onRespond}
          onArchive={vi.fn()}
          onSnooze={vi.fn()}
          onDelete={vi.fn()}
          threadControls={{
            canExpandAll: true,
            allExpanded: false,
            onToggleExpandAll: vi.fn(),
          }}
          report={vi.fn()}
        />
      </TooltipProvider>,
    )
    const text = (name: string) => screen.getByRole('button', { name }).textContent

    // Width 0 (before layout / jsdom): icons only.
    expect(text('Responder')).toBe('')
    expect(text('Arquivar')).toBe('')

    // 588px of icons + reply labels plus the 40px `···` trigger: reply / reply all /
    // forward carry names, everything else stays icon-only.
    fireToolbarWidth(628)
    expect(text('Responder')).toBe('Responder')
    expect(text('Responder a todos')).toBe('Responder a todos')
    expect(text('Encaminhar')).toBe('Encaminhar')
    expect(text('Arquivar')).toBe('')
    expect(text('Excluir')).toBe('')

    // A far wider row still names only the reply group: the triage group keeps
    // pure icons so long or state-dependent labels never resize the row.
    fireToolbarWidth(2000)
    expect(text('Responder')).toBe('Responder')
    expect(text('Arquivar')).toBe('')
    expect(text('Adiar')).toBe('')
    expect(text('Excluir')).toBe('')
    expect(text('Adicionar estrela')).toBe('')

    // Back to a narrow row: labels go away before any tier folds.
    fireToolbarWidth(400)
    expect(text('Responder')).toBe('')
    expect(text('Arquivar')).toBe('')
  })

  it('re-measures the reply names when the interface language changes', async () => {
    render(
      <TooltipProvider>
        <ReaderToolbar
          summary={sampleSummary()}
          onClose={vi.fn()}
          onFlag={vi.fn()}
          onRespond={vi.fn()}
          onArchive={vi.fn()}
          onSnooze={vi.fn()}
          onDelete={vi.fn()}
          threadControls={{ canExpandAll: true, allExpanded: false, onToggleExpandAll: vi.fn() }}
          report={vi.fn()}
        />
      </TooltipProvider>,
    )

    // Portuguese names are longer (588px of content plus the 40px `···` trigger),
    // so at 534px the mounted toolbar keeps icons only.
    fireToolbarWidth(534)
    expect(screen.getByRole('button', { name: 'Responder' }).textContent).toBe('')
    expect(screen.getByRole('button', { name: 'Encaminhar' }).textContent).toBe('')

    // English names are shorter (494px of content against a 494px budget), so
    // the already-mounted toolbar has to unfold the names after the language change.
    await act(async () => {
      await i18n.changeLanguage('en')
    })
    expect(screen.getByRole('button', { name: 'Reply' }).textContent).toBe('Reply')
    expect(screen.getByRole('button', { name: 'Reply all' }).textContent).toBe('Reply all')

    await act(async () => {
      await i18n.changeLanguage('pt-BR')
    })
    expect(screen.getByRole('button', { name: 'Responder' }).textContent).toBe('')
  })

  it('reserves overflow trigger width for received mail even without refetchBody', () => {
    render(
      <TooltipProvider>
        <ReaderToolbar
          summary={sampleSummary()}
          onClose={vi.fn()}
          onFlag={vi.fn()}
          onRespond={vi.fn()}
          threadControls={{
            canExpandAll: true,
            allExpanded: false,
            onToggleExpandAll: vi.fn(),
          }}
          report={vi.fn()}
        />
      </TooltipProvider>,
    )
    // Total inline tiers = t4 (156) + t3 (72) + t2 (84) + t1 (36) = 348px.
    // Because received mail always renders the 40px `···` trigger for "Edit as New",
    // width 360px has budget 320px < 348px and must fold Tier 1 instead of clipping.
    fireToolbarWidth(360)
    expect(screen.queryByRole('button', { name: 'Expandir tudo' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mais ações' })).toBeInTheDocument()

    // Once width reaches 388px (budget 348px >= 348px), Tier 1 fits inline alongside `···`.
    fireToolbarWidth(388)
    expect(screen.getByRole('button', { name: 'Expandir tudo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mais ações' })).toBeInTheDocument()
  })
})

describe('ReaderToolbar label metrics', () => {
  it('measures CJK names at full width and Latin names at about half', () => {
    expect(labelTextPx('\u8fd4\u4fe1')).toBe(24)
    expect(labelTextPx('Reply')).toBe(Math.ceil(5 * 6.3))
    expect(labelledSlotPx('\u8fd4\u4fe1')).toBe(36 + 4 + 24)
  })

  it('picks the label mode from the room the row has, keeping the overflow trigger in the budget', () => {
    const widths = {
      none: { 1: 36, 2: 84, 3: 72, 4: 156 },
      respond: { 1: 36, 2: 84, 3: 152, 4: 184 },
    }
    expect(pickLabelMode(0, widths)).toBe('none')
    expect(pickLabelMode(455, widths)).toBe('none')
    expect(pickLabelMode(456, widths)).toBe('respond')
    // There is no wider mode: extra room never labels anything beyond the reply group.
    expect(pickLabelMode(4000, widths)).toBe('respond')
    // With the overflow trigger always present, 40px of the width is reserved for it.
    expect(pickLabelMode(495, widths, true)).toBe('none')
    expect(pickLabelMode(496, widths, true)).toBe('respond')
  })
})
