import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { testClient } from '@/features/accounts/test-fixtures'
import type { DetectedActionItem, EmailSummary } from '@/generated/accounts'
import { ActionItemDialog } from './action-item-dialog'
import { ActionItemsBar, ActionItemsPromptBanner } from './action-items-bar'
import type { EmailActionItemsState } from './use-email-action-items'

afterEach(() => {
  cleanup()
})

const SAMPLE_SUMMARY: EmailSummary = {
  id: 'email-1',
  accountId: 'acc-1',
  folderId: 'folder-1',
  from: { name: 'Alice', address: 'alice@example.com' },
  to: { addresses: [], total: 0 },
  subject: 'Q4 Review',
  preview: 'Let us meet tomorrow',
  previewState: 'ready',
  receivedAt: '2026-11-28T02:00:00Z',
  isRead: true,
  isStarred: false,
  archived: false,
  hasAttachment: false,
  bodyState: 'ready',
  offlineState: 'offlineReady',
  pendingChanges: false,
  localOnly: false,
  matchSnippet: null,
  senderGroup: null,
}

function makeItem(overrides: Partial<DetectedActionItem> = {}): DetectedActionItem {
  return {
    id: 'ai:event:2026-12-03:abc',
    kind: 'event',
    source: 'ai',
    status: 'pending',
    title: 'Q4 Product Review',
    startAt: '2026-12-03T14:30:00+08:00',
    endAt: '2026-12-03T15:30:00+08:00',
    allDay: false,
    rrule: null,
    cancelled: false,
    location: 'Room 302',
    url: 'https://meet.example.com/q4',
    notes: 'Bring Q4 slides',
    matchedText: 'Dec 3 at 2:30 PM',
    ...overrides,
  }
}

function makeState(overrides: Partial<EmailActionItemsState> = {}): EmailActionItemsState {
  return {
    aiAvailable: true,
    phase: 'done',
    error: null,
    service: 'OpenAI',
    icsItems: [],
    aiItems: [],
    l1Items: [],
    visibleItems: [],
    showPromptBanner: false,
    showEmptyNotice: false,
    autoExtract: false,
    editingItem: null,
    setL1Items: vi.fn(),
    openItem: vi.fn(),
    closeDialog: vi.fn(),
    extract: vi.fn(),
    stop: vi.fn(),
    resume: vi.fn(),
    dismissEmptyNotice: vi.fn(),
    setAutoExtract: vi.fn(),
    enableAutoFromBanner: vi.fn(),
    dismissPromptForever: vi.fn(),
    closePromptForSession: vi.fn(),
    markStatus: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('ActionItems UI', () => {
  it('shows the first-hit guidance banner and wires Enable / Never / Close actions', async () => {
    const state = makeState({ showPromptBanner: true, phase: 'idle' })
    render(<ActionItemsPromptBanner state={state} />)
    await userEvent.click(screen.getByRole('button', { name: 'Ativar' }))
    expect(state.enableAutoFromBanner).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('button', { name: /^(?:Não perguntar novamente|Dispensar)$/ }))
    expect(state.dismissPromptForever).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('button', { name: /^(?:Dispensar notificação|Dispensar aviso|Fechar aviso)$/ }))
    expect(state.closePromptForSession).toHaveBeenCalledOnce()
  })

  it('merges L0 and L2 items, folds extras beyond two, and opens/dismisses items', async () => {
    const client = testClient()
    const items = [
      makeItem({ id: 'ics:1', source: 'ics', title: 'Kickoff' }),
      makeItem({ id: 'ai:1', source: 'ai', title: 'Design Sync' }),
      makeItem({ id: 'ai:2', source: 'ai', kind: 'task', title: 'Sign NDA', startAt: null }),
    ]
    const state = makeState({ visibleItems: items })
    render(<ActionItemsBar state={state} client={client} onOpenSettings={vi.fn()} />)
    expect(screen.getByText('Kickoff')).toBeInTheDocument()
    expect(screen.getByText('Design Sync')).toBeInTheDocument()
    expect(screen.queryByText('Sign NDA')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Mostrar todos/ }))
    expect(screen.getByText('Sign NDA')).toBeInTheDocument()

    await userEvent.click(screen.getAllByRole('button', { name: 'Adicionar' })[0])
    expect(state.openItem).toHaveBeenCalledWith(items[0])
  })

  it('allows switching between Event and Task in the confirmation dialog and calls client', async () => {
    const client = testClient()
    const onAdded = vi.fn()
    const onClose = vi.fn()
    render(
      <ActionItemDialog
        client={client}
        emailSummary={SAMPLE_SUMMARY}
        item={makeItem()}
        onClose={onClose}
        onAdded={onAdded}
      />,
    )
    expect(screen.getByRole('button', { name: 'Adicionar ao calendário do sistema' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Salvar .ics' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Tarefa' }))
    await userEvent.click(screen.getByRole('button', { name: 'Copiar texto da tarefa' }))
    expect(client.copyActionItemText).toHaveBeenCalledOnce()
    expect(onAdded).toHaveBeenCalledWith('ai:event:2026-12-03:abc')
  })

  it('shows a gentle empty-result notice with re-extract and close actions', async () => {
    const client = testClient()
    const state = makeState({ showEmptyNotice: true, visibleItems: [] })
    render(<ActionItemsBar state={state} client={client} onOpenSettings={vi.fn()} />)
    expect(screen.getByText('Nenhum evento de calendário ou tarefa encontrado neste e-mail.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Extrair novamente' }))
    expect(state.extract).toHaveBeenCalledWith(true)
    await userEvent.click(screen.getByRole('button', { name: /^(?:Dispensar notificação|Dispensar aviso|Fechar aviso)$/ }))
    expect(state.dismissEmptyNotice).toHaveBeenCalledOnce()
  })

  it('uses native EventKit on macOS and shows permission guidance with fallback when denied', async () => {
    const client = testClient()
    client.getActionItemCapabilities.mockResolvedValue({ calendarWrite: true, remindersWrite: true })
    client.addActionItemNative.mockResolvedValueOnce('permissionDenied')
    const onAdded = vi.fn()
    render(
      <ActionItemDialog
        client={client}
        emailSummary={SAMPLE_SUMMARY}
        item={makeItem()}
        onClose={vi.fn()}
        onAdded={onAdded}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar ao calendário do sistema' }))
    expect(client.addActionItemNative).toHaveBeenCalledOnce()
    expect(await screen.findByText('Permissão de escrita no calendário não concedida.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Abrir Ajustes do Sistema' }))
    expect(client.openCalendarPrivacySettings).toHaveBeenCalledWith('event')

    await userEvent.click(screen.getByRole('button', { name: 'Abrir via .ics' }))
    expect(client.openActionItemCalendar).toHaveBeenCalledOnce()
    expect(onAdded).toHaveBeenCalledWith('ai:event:2026-12-03:abc')
  })
})
