import { beforeAll, describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { render, screen, waitFor, within } from '@/test/render'
import { testClient } from '@/features/accounts/test-fixtures'
import type { Template } from '@/generated/accounts'
import { TemplateDialog } from './template-dialog'

beforeAll(() => {
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
  document.elementFromPoint = () => null
})

const existing: Template = {
  id: '11111111-1111-4111-8111-111111111111', name: 'Relatório semanal', subject: '{{today}} Relatório semanal',
  to: [], cc: [], bcc: [],
  bodyHtml: '<p><span data-unificamail-var="recipientName" data-fallback="Todos">Nome do destinatário</span>, olá</p>', bodyText: 'Todos, olá',
  images: [], attachments: [{ id: 'a1', fileName: 'anexo-antigo.pdf', mediaType: 'application/pdf', size: 1024 }],
  variables: ['today', 'recipientName'], createdAt: 't', updatedAt: 't',
}

describe('template dialog', () => {
  it('shows stored variables in words and saves them as keys', async () => {
    const client = testClient([])
    render(<TemplateDialog client={client} editing={existing} onClose={() => undefined} />)
    const subject = screen.getByRole('textbox', { name: /^(?:Assunto|assunto)$/ })
    expect(subject).toHaveValue('{Data de hoje} Relatório semanal')
    const body = screen.getByRole('textbox', { name: /^(?:mensagem|Corpo|Corpo da mensagem|Mensagem)$/ })
    expect(within(body).getByLabelText('Variável: Nome do destinatário, ou “Todos” quando desconhecido')).toBeInTheDocument()

    // `{{` in the subject offers only what a subject can use.
    await userEvent.type(subject, ' {{{{')
    const menu = await screen.findByRole('menu', { name: 'Variáveis' })
    expect(within(menu).queryByRole('menuitem', { name: /Nome do destinatário/ })).not.toBeInTheDocument()
    await userEvent.click(within(menu).getByRole('menuitem', { name: /Meu nome/ }))
    expect(subject).toHaveValue('{Data de hoje} Relatório semanal {Meu nome}')

    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.saveTemplate).toHaveBeenCalledWith(expect.objectContaining({
      subject: '{{today}} Relatório semanal {{myName}}',
      keptAttachments: ['a1'],
      stagedAttachments: [],
    })))
    expect(client.saveTemplate.mock.calls[0][0].bodyHtml).toContain('data-unificamail-var="recipientName"')
  })

  it('inserts variables from the toolbar and edits a chip\'s fallback', async () => {
    const client = testClient([])
    render(<TemplateDialog client={client} editing={null} onClose={() => undefined} />)
    await userEvent.type(screen.getByRole('textbox', { name: 'Nome' }), 'Agradecimento')
    await userEvent.click(screen.getByRole('button', { name: 'Inserir variável' }))
    await userEvent.click(within(await screen.findByRole('menu', { name: 'Variáveis' })).getByRole('menuitem', { name: /Remetente original/ }))
    const chip = await within(screen.getByRole('textbox', { name: /^(?:mensagem|Corpo|Corpo da mensagem|Mensagem)$/ })).findByLabelText('Variável: Remetente original')
    await userEvent.click(chip)
    const popover = await screen.findByRole('dialog', { name: 'Texto padrão para Remetente original' })
    await userEvent.type(within(popover).getByRole('textbox', { name: 'Quando desconhecido, usar' }), 'Prezado')
    await userEvent.click(within(popover).getByRole('button', { name: /^(?:Aplicar|Aplicativo)$/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.saveTemplate).toHaveBeenCalled())
    expect(client.saveTemplate.mock.calls[0][0].bodyHtml).toMatch(/data-unificamail-var="originalSender"[^>]*data-fallback="Prezado"|data-fallback="Prezado"[^>]*data-unificamail-var="originalSender"/)
  })

  it('adds and removes template attachments', async () => {
    const client = testClient([])
    client.addTemplateAttachments.mockResolvedValue([{ id: 'b2', fileName: 'anexo-novo.xlsx', mediaType: 'application/octet-stream', size: 2048, blobHash: 'h'.repeat(64) }])
    render(<TemplateDialog client={client} editing={existing} onClose={() => undefined} />)
    await userEvent.click(screen.getByRole('button', { name: /^(?:Adicionar anexo|Anexar arquivos)$/ }))
    const list = await screen.findByRole('list', { name: 'Anexos do modelo' })
    expect(list).toHaveTextContent('anexo-antigo.pdf')
    expect(list).toHaveTextContent('anexo-novo.xlsx')
    await userEvent.click(within(list).getByRole('button', { name: /anexo-antigo\.pdf/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.saveTemplate).toHaveBeenCalledWith(expect.objectContaining({
      keptAttachments: [],
      stagedAttachments: [expect.objectContaining({ id: 'b2' })],
    })))
  })

  it('supports font family, font size and paragraph styles in the template editor', async () => {
    const client = testClient([])
    const simple: Template = { ...existing, bodyHtml: '<p>Resumo semanal</p>', attachments: [], variables: [] }
    render(<TemplateDialog client={client} editing={simple} onClose={() => undefined} />)
    const body = await screen.findByRole('textbox', { name: /^(?:mensagem|Corpo|Corpo da mensagem|Mensagem)$/ })
    await userEvent.click(body)
    await userEvent.keyboard('{Control>}a{/Control}')

    await userEvent.click(screen.getByRole('button', { name: /^(?:Estilo de parágrafo: mensagem|Estilo de parágrafo: Corpo da mensagem)$/ }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Título 2' }))
    await userEvent.click(screen.getByRole('button', { name: 'Fonte: Padrão' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'KaiTi' }))
    await userEvent.click(screen.getByRole('button', { name: 'Tamanho da fonte: Padrão' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: '18px' }))

    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.saveTemplate).toHaveBeenCalled())
    const savedHtml = client.saveTemplate.mock.calls[0][0].bodyHtml
    expect(savedHtml).toContain('<h2>')
    expect(savedHtml).toContain('data-font="kai"')
    expect(savedHtml).toContain('data-size="18"')
  })

  it('closes only the format menu on Escape without dismissing the template dialog', async () => {
    const client = testClient([])
    const onClose = vi.fn()
    render(<TemplateDialog client={client} editing={null} onClose={onClose} />)

    await userEvent.click(screen.getByRole('button', { name: 'Fonte: Padrão' }))
    expect(screen.getByRole('menu', { name: 'Fonte' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('menu', { name: 'Fonte' })).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })
})
