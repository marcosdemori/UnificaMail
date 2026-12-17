import { describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { render, screen } from '@/test/render'
import type { ConfirmationRequest } from '@/generated/accounts'
import { ConfirmCard } from './confirm-card'

const SEND: ConfirmationRequest = {
  action: 'send', tool: 'outbox_send',
  details: {
    type: 'send', accountName: 'Trabalho', accountAddress: 'me@example.com',
    to: [{ name: 'Jordan', address: 'wang@example.com' }], cc: [{ name: null, address: 'cc@example.com' }], bcc: [],
    subject: 'Relatório semanal', bodyPreview: 'Esta semana concluímos três coisas…', attachments: [{ fileName: 'relatorio-semanal.pdf', size: 2048 }],
    warnings: ['newRecipient', 'notInConversation', 'hasAttachments'],
  },
}
const ORGANIZE: ConfirmationRequest = {
  action: 'organize', tool: 'mail_archive',
  details: { type: 'organize', change: { type: 'archive' }, count: 7, subjects: ['Fatura', 'Notificações'] },
}

describe('ConfirmCard', () => {
  it('lists what would be sent and the plain-worded warnings, with Cancelar focused first', () => {
    render(<ConfirmCard request={SEND} status="waiting" onRespond={vi.fn()} />)
    const card = screen.getByRole('group', { name: 'Enviar este e-mail?' })
    expect(card).toHaveTextContent('Trabalho <me@example.com>')
    expect(card).toHaveTextContent('Jordan <wang@example.com>')
    expect(card).toHaveTextContent('cc@example.com')
    expect(card).toHaveTextContent('Relatório semanal')
    expect(card).toHaveTextContent('Esta semana concluímos três coisas')
    expect(card).toHaveTextContent('relatorio-semanal.pdf (2 KB)')
    for (const warning of ['Primeira vez escrevendo para este endereço', 'Este destinatário não apareceu nesta conversa', 'Possui anexos']) expect(card).toHaveTextContent(warning)
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    expect(screen.getByRole('button', { name: /^(?:Enviar|Envio)$/ })).toBeInTheDocument()
  })

  it('names the action and the emails for an organize request', () => {
    render(<ConfirmCard request={ORGANIZE} status="waiting" onRespond={vi.fn()} />)
    const card = screen.getByRole('group', { name: 'Arquivar estes e-mails?' })
    expect(card).toHaveTextContent('7 e-mails')
    expect(card).toHaveTextContent('Fatura')
    expect(screen.getByRole('button', { name: /^(?:Arquivar|Arquivo)$/ })).toBeInTheDocument()
  })

  it('describes a draft change from the host data', () => {
    render(<ConfirmCard request={{ action: 'userDraft', tool: 'draft_update', details: { type: 'draft', subject: 'Plano', origin: 'user', change: { type: 'update', fields: ['subject', 'bodyHtml'] } } }} status="waiting" onRespond={vi.fn()} />)
    expect(screen.getByRole('group', { name: 'Alterar este rascunho?' })).toHaveTextContent('Alterar assunto, mensagem')
  })

  it('answers yes or no once, and gives the focus back', async () => {
    const respond = vi.fn()
    const answered = vi.fn()
    render(<ConfirmCard request={SEND} status="waiting" onRespond={respond} onAnswered={answered} />)
    await userEvent.click(screen.getByRole('button', { name: /^(?:Enviar|Envio)$/ }))
    expect(respond).toHaveBeenCalledWith(true)
    expect(answered).toHaveBeenCalledTimes(1)
    respond.mockClear()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(respond).toHaveBeenCalledWith(false)
  })

  it('does not take the focus from the field the user is typing in', () => {
    render(<textarea aria-label="field" autoFocus />)
    expect(screen.getByLabelText('field')).toHaveFocus()
    render(<ConfirmCard request={SEND} status="waiting" onRespond={vi.fn()} />)
    expect(screen.getByLabelText('field')).toHaveFocus()
  })

  it('folds to one line once answered', () => {
    const { rerender } = render(<ConfirmCard request={SEND} status="waiting" onRespond={vi.fn()} />)
    rerender(<ConfirmCard request={SEND} status="approved" onRespond={vi.fn()} />)
    expect(screen.getByRole('status')).toHaveTextContent('Aprovado · na fila para envio')
    // The details are still in the page for the fold to animate, but unreachable.
    expect(screen.getByRole('button', { name: 'Cancelar', hidden: true }).closest('[inert]')).not.toBeNull()
    rerender(<ConfirmCard request={SEND} status="denied" onRespond={vi.fn()} />)
    expect(screen.getByRole('status')).toHaveTextContent('Cancelado')
    rerender(<ConfirmCard request={SEND} status="closed" onRespond={vi.fn()} />)
    expect(screen.getByRole('status')).toHaveTextContent('Cancelado')
  })
})
