import { render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Toaster } from '@/components/ui/toast'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import type { Draft, Template, TemplatesState } from '@/generated/accounts'
import { Composer } from './composer'
import { untouchedFingerprint } from './draft-html'

// The real editing engine is covered by mail-body-editor and composer-rich-text tests.
const focusPendingVariable = vi.hoisted(() => vi.fn(() => true))
vi.mock('./mail-body-editor', async () => {
  const { useImperativeHandle } = await import('react')
  return {
    default: function MockBodyEditor({ value, onChange, readOnly, editorRef }: { value: string; onChange: (html: string) => void; readOnly?: boolean; editorRef?: React.Ref<unknown> }) {
      useImperativeHandle(editorRef, () => ({ focus: () => undefined, getSelection: () => null, setSelection: () => undefined, insertInlineImages: vi.fn(), dropTargetAt: () => null, focusPendingVariable }), [])
      return <textarea aria-label="Corpo da mensagem" value={value} disabled={readOnly} onChange={(event) => onChange(event.target.value)} />
    },
  }
})

const DRAFT_ID = '3f2b8c1e-9a4d-4e6f-8b1a-2c3d4e5f6a7b'
const account = exampleAccount()

function template(
  id: string,
  name: string,
  bodyHtml: string,
  subject = '',
  recipients: Partial<Pick<Template, 'to' | 'cc' | 'bcc'>> = {},
): Template {
  return {
    id, name, subject, to: recipients.to ?? [], cc: recipients.cc ?? [], bcc: recipients.bcc ?? [],
    bodyHtml, bodyText: bodyHtml.replace(/<[^>]+>/g, ''), images: [], attachments: [], variables: [], createdAt: 't', updatedAt: 't',
  }
}

const weekly = template('11111111-1111-4111-8111-111111111111', 'Relatório semanal', '<p>Concluído esta semana:</p>', 'Relatório semanal')
const thanks = template('22222222-2222-4222-8222-222222222222', 'Agradecimento', '<p>Muito obrigado!</p>')
const autoCc = template('33333333-3333-4333-8333-333333333333', 'Cc automático', '<p>Segue em anexo</p>', 'Relatório', {
  cc: [{ name: 'Sr. Silva', address: 'xie@corp.test' }],
  bcc: [{ name: null, address: 'audit@corp.test' }],
})
const state: TemplatesState = { templates: [weekly, thanks, autoCc], defaults: [], accountDefaults: [] }

function draft(overrides: Partial<Draft> = {}): Draft {
  const base: Draft = {
    id: DRAFT_ID, accountId: account.id, senderAddress: null, kind: 'new', origin: 'user', sourceEmailId: null, to: [], cc: [], bcc: [], subject: '', bodyText: '', bodyHtml: '<p></p>',
    inReplyTo: null, references: null, templateId: null, untouchedFingerprint: null, createdAt: 't', updatedAt: 't', revision: 1, attachments: [], ...overrides,
  }
  return { ...base, untouchedFingerprint: overrides.untouchedFingerprint ?? untouchedFingerprint(base.subject, base.bodyHtml) }
}

function setup(initial: Draft = draft()) {
  const client = testClient([account])
  let current = initial
  client.listTemplates.mockResolvedValue(state)
  client.getDraft.mockImplementation(async () => structuredClone(current))
  client.updateDraft.mockImplementation(async (request) => {
    current = { ...current, subject: request.subject, bodyHtml: request.bodyHtml, bodyText: request.bodyHtml.replace(/<[^>]+>/g, ''), revision: current.revision + 1 }
    return structuredClone(current)
  })
  client.applyDraftTemplate.mockImplementation(async ({ templateId }) => {
    const picked = state.templates.find((item) => item.id === templateId) ?? null
    const bodyHtml = picked?.bodyHtml ?? '<p></p>'
    const subject = picked?.subject ?? ''
    const cc = picked?.cc ?? []
    const bcc = picked?.bcc ?? []
    const to = picked?.to ?? []
    const templateRecipients = {
      to: to.map((item) => item.address.toLowerCase()),
      cc: cc.map((item) => item.address.toLowerCase()),
      bcc: bcc.map((item) => item.address.toLowerCase()),
    }
    const recipCount = templateRecipients.to.length + templateRecipients.cc.length + templateRecipients.bcc.length
    current = {
      ...current, to, cc, bcc, subject, bodyHtml, revision: current.revision + 1,
      templateId: picked?.id ?? null,
      templateRecipients: recipCount > 0 ? templateRecipients : undefined,
      untouchedFingerprint: untouchedFingerprint(subject, bodyHtml, 0, recipCount),
    }
    return structuredClone(current)
  })
  client.saveTemplateFromDraft.mockResolvedValue(state)
  const onDiscarded = vi.fn()
  render(
    <>
      <Toaster />
      <Composer client={client} draftId={DRAFT_ID} accounts={[account]} onSent={vi.fn()} onDiscarded={onDiscarded} />
    </>,
  )
  return { client, onDiscarded }
}

const body = () => screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Corpo da mensagem' })
const openMenu = async () => userEvent.click(await screen.findByRole('button', { name: 'Escolher um modelo' }))

describe('composer templates', () => {
  it('applies a template straight away while nothing is written', async () => {
    const { client } = setup()
    await body()
    await openMenu()
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Relatório semanal' }))
    await waitFor(() => expect(client.applyDraftTemplate).toHaveBeenCalledWith({ draftId: DRAFT_ID, expectedRevision: 1, templateId: weekly.id }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect((await body()).value).toBe('<p>Concluído esta semana:</p>')
    expect(screen.getByRole('textbox', { name: 'Assunto' })).toHaveValue('Relatório semanal')
    expect(screen.getByRole('button', { name: 'Modelo: Relatório semanal' })).toHaveTextContent('Relatório semanal')
  })

  it('asks before replacing what the user wrote', async () => {
    const { client } = setup()
    await userEvent.type(await body(), 'Texto meu')
    await openMenu()
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Agradecimento' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Substituir o que você escreveu?')
    expect(dialog).toHaveTextContent('Sua assinatura e a mensagem citada permanecem.')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(client.applyDraftTemplate).not.toHaveBeenCalled()

    await openMenu()
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Agradecimento' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Substituir' }))
    await waitFor(() => expect(client.applyDraftTemplate).toHaveBeenCalledWith(expect.objectContaining({ templateId: thanks.id })))
    // Pending typing was saved first, so the command names the saved revision.
    expect(client.updateDraft).toHaveBeenCalled()
  })

  it('treats an untouched template draft as blank when discarding', async () => {
    const { client, onDiscarded } = setup(draft({ subject: 'Relatório semanal', bodyHtml: '<p>Concluído esta semana:</p>', templateId: weekly.id }))
    await body()
    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    await waitFor(() => expect(client.deleteDraft).toHaveBeenCalledWith(DRAFT_ID))
    expect(onDiscarded).toHaveBeenCalled()
  })

  it('saves what the user wrote as a new template', async () => {
    const { client } = setup()
    await userEvent.type(await body(), 'Resposta frequente')
    await openMenu()
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Salvar como modelo…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Salvar como modelo' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Digite um nome para o modelo.')).toBeInTheDocument()
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nome do modelo' }), 'Frequente')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.saveTemplateFromDraft).toHaveBeenCalledWith({ draftId: DRAFT_ID, name: 'Frequente', includeAttachments: false, includeRecipients: false }))
    expect(client.updateDraft).toHaveBeenCalled()
    expect(await screen.findByText('Salvo como modelo “Frequente”')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Salvar como modelo' })).not.toBeInTheDocument())
  })

  it('counts a template\'s own files as untouched and tags them in the attachment bar', async () => {
    const file = { id: 'f1', fileName: 'modelo-relatorio.xlsx', mediaType: 'application/octet-stream', size: 2048, origin: 'user' as const, inline: false, contentId: null, fromTemplate: true }
    const bodyHtml = '<p>Concluído esta semana:</p>'
    const { client } = setup(draft({ subject: 'Relatório semanal', bodyHtml, templateId: weekly.id, attachments: [file], untouchedFingerprint: untouchedFingerprint('Relatório semanal', bodyHtml, 1) }))
    await body()
    expect(screen.getByRole('list', { name: 'Anexos' })).toHaveTextContent('modelo-relatorio.xlsxModelo')
    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    await waitFor(() => expect(client.deleteDraft).toHaveBeenCalledWith(DRAFT_ID))
  })

  it('reminds about variables still empty before sending and leads to them', async () => {
    const pending = '<p><span data-unificamail-var="recipientName" data-fallback="Prezados">Nome do destinatário</span>, olá</p>'
    const { client } = setup(draft({ cc: [{ name: null, address: 'li@example.org' }], subject: 'Relatório semanal', bodyHtml: pending }))
    await body()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    const reminder = await screen.findByRole('alert')
    expect(reminder).toHaveTextContent('1 variável ainda está vazia')
    await userEvent.click(within(reminder).getByRole('button', { name: 'Preencher' }))
    expect(focusPendingVariable).toHaveBeenCalled()
    expect(screen.queryByText('1 variável ainda está vazia')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    await userEvent.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Enviar mesmo assim' }))
    expect(await screen.findByRole('button', { name: /Confirmar envio/ })).toBeInTheDocument()
    expect(client.queueSend).not.toHaveBeenCalled()
  })

  it('offers to keep the draft\'s attachments in a new template', async () => {
    const file = { id: 'f1', fileName: 'report.pdf', mediaType: 'application/pdf', size: 1024, origin: 'user' as const, inline: false, contentId: null, fromTemplate: false }
    const { client } = setup(draft({ bodyHtml: '<p>Relatório em anexo</p>', attachments: [file] }))
    await body()
    await openMenu()
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Salvar como modelo…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Salvar como modelo' })
    const keep = within(dialog).getByRole('checkbox', { name: 'Incluir o anexo (1)' })
    expect(keep).toBeChecked()
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nome do modelo' }), 'Relatório')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.saveTemplateFromDraft).toHaveBeenCalledWith({ draftId: DRAFT_ID, name: 'Relatório', includeAttachments: true, includeRecipients: false }))
  })

  it('applies preset Cc and Bcc from a template, expands those rows, and treats untouched preset recipients as blank on discard', async () => {
    const { client, onDiscarded } = setup()
    await body()
    await openMenu()
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Cc automático' }))
    await waitFor(() => expect(client.applyDraftTemplate).toHaveBeenCalledWith({ draftId: DRAFT_ID, expectedRevision: 1, templateId: autoCc.id }))
    expect(await screen.findByRole('combobox', { name: 'Cc' })).toBeInTheDocument()
    expect(screen.getByText('Sr. Silva')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Cco' })).toBeInTheDocument()
    expect(screen.getByText('audit@corp.test')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    await waitFor(() => expect(client.deleteDraft).toHaveBeenCalledWith(DRAFT_ID))
    expect(onDiscarded).toHaveBeenCalled()
  })

  it('offers an opt-in checkbox (unchecked by default) to include recipients when saving a draft as template', async () => {
    const { client } = setup(draft({
      bodyHtml: '<p>Corpo do relatório</p>',
      cc: [{ name: 'Sr. Silva', address: 'xie@corp.test' }],
    }))
    await body()
    await openMenu()
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Salvar como modelo…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Salvar como modelo' })
    const keepRecips = within(dialog).getByRole('checkbox', { name: 'Incluir o destinatário (1)' })
    expect(keepRecips).not.toBeChecked()
    await userEvent.click(keepRecips)
    expect(keepRecips).toBeChecked()
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nome do modelo' }), 'Modelo com Cc')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.saveTemplateFromDraft).toHaveBeenCalledWith({
      draftId: DRAFT_ID,
      name: 'Modelo com Cc',
      includeAttachments: false,
      includeRecipients: true,
    }))
  })
})
