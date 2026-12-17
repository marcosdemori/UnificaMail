import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { render, screen, waitFor } from '@/test/render'
import { testClient } from '@/features/accounts/test-fixtures'
import type { Signature, StagedSignatureImage } from '@/generated/accounts'
import editorCss from '@/features/composer/mail-body-editor.css?raw'
import { SignatureDialog } from './signature-dialog'

beforeAll(() => {
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
  document.elementFromPoint = () => null
})

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:signature-preview') as unknown as typeof URL.createObjectURL
  URL.revokeObjectURL = vi.fn() as unknown as typeof URL.revokeObjectURL
})

const staged: StagedSignatureImage = {
  id: 'img-1',
  fileName: 'logo.png',
  mediaType: 'image/png',
  size: 4,
  contentId: 'logo@unificamail.test',
  blobHash: 'a'.repeat(64),
}

describe('signature dialog images', () => {
  it('shows an inserted image and saves it referenced by its Content-ID', async () => {
    const client = testClient([])
    client.addSignatureImages.mockResolvedValue([staged])
    client.signatureImagePreview.mockResolvedValue(new ArrayBuffer(4))
    render(<SignatureDialog client={client} editing={null} onClose={() => undefined} />)

    await userEvent.type(screen.getByRole('textbox', { name: 'Nome' }), 'Assinatura de trabalho')
    await userEvent.click(screen.getByRole('button', { name: 'Inserir imagem' }))

    await waitFor(() => expect(document.querySelector('.mail-inline-image img')).toHaveAttribute('src', 'blob:signature-preview'))
    expect(screen.queryByRole('img', { name: 'Imagem ausente' })).toBeNull()
    expect(client.signatureImagePreview).toHaveBeenCalledWith(null, 'img-1')

    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.saveSignature).toHaveBeenCalled())
    const request = client.saveSignature.mock.calls[0][0]
    expect(request.bodyHtml).toContain('src="cid:logo@unificamail.test"')
    expect(request.stagedImages).toEqual([staged])
    // A new signature starts in visual mode and says so on save.
    expect(request.editorMode).toBe('visual')
  })
})

/** The declarations of every rule in the editor stylesheet whose selector matches the element. */
function matchedDeclarations(element: Element) {
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(editorCss)
  const style = new Map<string, string>()
  for (const rule of Array.from(sheet.cssRules)) {
    if (!(rule instanceof CSSStyleRule) || !element.matches(rule.selectorText)) continue
    for (const name of Array.from(rule.style)) style.set(name, rule.style.getPropertyValue(name).trim())
  }
  return style
}

describe('signature dialog text color', () => {
  const signature: Signature = {
    id: 'sig-1',
    name: 'Assinatura pessoal',
    bodyHtml: '<p>Best Regards,</p>',
    bodyText: 'Best Regards,',
    editorMode: 'visual',
    images: [],
    isDefault: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }

  it('shows the palette, colors the selected text and saves the color', async () => {
    const client = testClient([])
    render(<SignatureDialog client={client} editing={signature} onClose={() => undefined} />)

    const body = await screen.findByRole('textbox', { name: 'Conteúdo' })
    await userEvent.click(body)
    await userEvent.keyboard('{Control>}a{/Control}')
    await userEvent.click(screen.getByRole('button', { name: 'Cor do texto' }))
    const red = await screen.findByRole('menuitemradio', { name: 'Vermelho' })
    const swatch = red.querySelector('[data-swatch-color="red"]')!
    expect(swatch).not.toBeNull()
    expect(matchedDeclarations(swatch).get('background')).toBe('var(--mail-red)')
    expect(matchedDeclarations(document.documentElement).get('--mail-red')).toBeTruthy()
    await userEvent.click(red)

    const colored = await waitFor(() => {
      const span = body.querySelector('span[data-color="red"]')
      expect(span).not.toBeNull()
      return span as Element
    })
    expect(colored).toHaveTextContent('Best Regards,')
    expect(matchedDeclarations(colored).get('color')).toBe('var(--mail-red)')
    expect(screen.getByRole('button', { name: 'Cor do texto' }).querySelector('[data-color="red"]')).not.toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.saveSignature).toHaveBeenCalled())
    expect(client.saveSignature.mock.calls[0][0].bodyHtml).toBe('<p><span data-color="red">Best Regards,</span></p>')
  })

  it('supports font family and font size while keeping the compact signature preset', async () => {
    const client = testClient([])
    render(<SignatureDialog client={client} editing={signature} onClose={() => undefined} />)

    expect(screen.queryByRole('button', { name: /^Estilo de parágrafo: / })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Realce' })).toBeNull()

    const body = await screen.findByRole('textbox', { name: 'Conteúdo' })
    await userEvent.click(body)
    await userEvent.keyboard('{Control>}a{/Control}')
    await userEvent.click(screen.getByRole('button', { name: 'Fonte: Padrão' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Georgia' }))
    await userEvent.click(screen.getByRole('button', { name: 'Tamanho da fonte: Padrão' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: '12px' }))

    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.saveSignature).toHaveBeenCalled())
    const savedHtml = client.saveSignature.mock.calls[0][0].bodyHtml
    expect(savedHtml).toContain('data-font="georgia"')
    expect(savedHtml).toContain('data-size="12"')
  })
})

describe('signature dialog editor mode', () => {
  const sourceSignature: Signature = {
    id: 'sig-source',
    name: 'Assinatura HTML',
    bodyHtml: '<table border="1"><tbody><tr><td style="color:red">Olá</td></tr></tbody></table>',
    bodyText: 'Olá',
    editorMode: 'source',
    images: [],
    isDefault: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }

  it('opens a source signature in source mode and does not mount the rich editor', async () => {
    const client = testClient([])
    render(<SignatureDialog client={client} editing={sourceSignature} onClose={() => undefined} />)

    const source = await screen.findByRole('textbox', { name: 'Código HTML' })
    expect(source).toHaveValue(sourceSignature.bodyHtml)
    expect(screen.getByText('Escreva HTML diretamente. Tabelas, estilos em linha e imagens inseridas são mantidos.')).toBeInTheDocument()
    expect(screen.getByText('A edição visual mantém apenas formatação básica de texto. Edite tabelas, fontes e cores no código HTML.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Visual' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Código HTML' })).toHaveAttribute('aria-pressed', 'true')
    // Tiptap must never parse and silently rewrite a source signature.
    expect(screen.queryByRole('button', { name: 'Inserir imagem' })).toBeNull()
    expect(document.querySelector('[contenteditable="true"]')).toBeNull()
  })

  it('saves a source signature with editorMode source', async () => {
    const client = testClient([])
    render(<SignatureDialog client={client} editing={sourceSignature} onClose={() => undefined} />)

    const source = await screen.findByRole('textbox', { name: 'Código HTML' })
    await userEvent.clear(source)
    await userEvent.type(source, '<p>New</p>')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.saveSignature).toHaveBeenCalled())
    const request = client.saveSignature.mock.calls[0][0]
    expect(request.editorMode).toBe('source')
    expect(request.bodyHtml).toBe('<p>New</p>')
    expect(request.stagedImages).toEqual([])
  })

  it('saves an opened source signature unchanged without asking anything', async () => {
    const client = testClient([])
    render(<SignatureDialog client={client} editing={sourceSignature} onClose={() => undefined} />)

    await screen.findByRole('textbox', { name: 'Código HTML' })
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.saveSignature).toHaveBeenCalled())
    const request = client.saveSignature.mock.calls[0][0]
    expect(request.bodyHtml).toBe(sourceSignature.bodyHtml)
    expect(request.editorMode).toBe('source')
    expect(screen.queryByText('Os dois modos mantêm elementos diferentes')).toBeNull()
  })

  it('asks before switching a source signature to visual editing, and keeps the source on cancel', async () => {
    const client = testClient([])
    render(<SignatureDialog client={client} editing={sourceSignature} onClose={() => undefined} />)
    await screen.findByRole('textbox', { name: 'Código HTML' })

    await userEvent.click(screen.getByRole('button', { name: 'Visual' }))
    expect(await screen.findByText('Os dois modos mantêm elementos diferentes')).toBeInTheDocument()
    expect(screen.getByText('Esta assinatura usa tabelas ou estilos personalizados que a edição visual não consegue preservar. Permaneça no código HTML para mantê-los; converter para edição visual os removerá.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Manter código HTML' }))
    expect(screen.getByRole('textbox', { name: 'Código HTML' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Conteúdo' })).toBeNull()
    expect(document.querySelector('[contenteditable="true"]')).toBeNull()
  })

  it('switches a source signature to visual editing only after confirmation', async () => {
    const client = testClient([])
    render(<SignatureDialog client={client} editing={sourceSignature} onClose={() => undefined} />)
    await screen.findByRole('textbox', { name: 'Código HTML' })

    await userEvent.click(screen.getByRole('button', { name: 'Visual' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Converter para edição visual' }))

    expect(await screen.findByRole('textbox', { name: 'Conteúdo' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Código HTML' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.saveSignature).toHaveBeenCalled())
    expect(client.saveSignature.mock.calls[0][0].editorMode).toBe('visual')
  })

  it('does not warn when a new signature goes back to visual editing', async () => {
    const client = testClient([])
    render(<SignatureDialog client={client} editing={null} onClose={() => undefined} />)

    expect(await screen.findByRole('textbox', { name: 'Conteúdo' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Código HTML' }))
    await screen.findByRole('textbox', { name: 'Código HTML' })
    await userEvent.click(screen.getByRole('button', { name: 'Visual' }))

    expect(await screen.findByRole('textbox', { name: 'Conteúdo' })).toBeInTheDocument()
    expect(screen.queryByText('Os dois modos mantêm elementos diferentes')).toBeNull()
  })

  it('asks before discarding source typed into a new signature', async () => {
    const client = testClient([])
    render(<SignatureDialog client={client} editing={null} onClose={() => undefined} />)

    expect(await screen.findByRole('textbox', { name: 'Conteúdo' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Código HTML' }))
    const source = await screen.findByRole('textbox', { name: 'Código HTML' })
    await userEvent.clear(source)
    await userEvent.type(source, '<table border="1"><tbody><tr><td>Hi</td></tr></tbody></table>')

    await userEvent.click(screen.getByRole('button', { name: 'Visual' }))
    expect(await screen.findByText('Os dois modos mantêm elementos diferentes')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Manter código HTML' }))
    expect(screen.getByRole('textbox', { name: 'Código HTML' })).toHaveValue('<table border="1"><tbody><tr><td>Hi</td></tr></tbody></table>')
    expect(screen.queryByRole('textbox', { name: 'Conteúdo' })).toBeNull()
  })
})

describe('signature dialog mode changes keep staged images', () => {
  it('keeps a staged image when switching to source and back to visual', async () => {
    const client = testClient([])
    client.addSignatureImages.mockResolvedValue([staged])
    client.signatureImagePreview.mockResolvedValue(new ArrayBuffer(4))
    render(<SignatureDialog client={client} editing={null} onClose={() => undefined} />)

    await userEvent.type(screen.getByRole('textbox', { name: 'Nome' }), 'Assinatura de ida e volta')
    await userEvent.click(screen.getByRole('button', { name: 'Inserir imagem' }))
    await waitFor(() => expect(document.querySelector('.mail-inline-image img')).toHaveAttribute('src', 'blob:signature-preview'))

    await userEvent.click(screen.getByRole('button', { name: 'Código HTML' }))
    const source = await screen.findByRole('textbox', { name: 'Código HTML' })
    expect((source as HTMLTextAreaElement).value).toContain('cid:logo@unificamail.test')
    await userEvent.click(screen.getByRole('button', { name: 'Visual' }))
    await screen.findByRole('textbox', { name: 'Conteúdo' })

    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(client.saveSignature).toHaveBeenCalled())
    const request = client.saveSignature.mock.calls[0][0]
    expect(request.bodyHtml).toContain('cid:logo@unificamail.test')
    expect(request.stagedImages).toEqual([staged])
  })
})

describe('signature dialog clipboard boundary', () => {
  it('does not rebuild a pasted source signature block inside the rich editor', async () => {
    const client = testClient([])
    render(<SignatureDialog client={client} editing={null} onClose={() => undefined} />)
    const body = await screen.findByRole('textbox', { name: 'Conteúdo' })

    const html = '<div data-unificamail-signature="3f2b8c1e-9a4d-4e6f-8b1a-2c3d4e5f6a7b" data-unificamail-signature-mode="source"><table><tbody><tr><td>Table cell</td></tr></tbody></table></div>'
    const event = new Event('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'clipboardData', {
      value: { getData: (type: string) => (type === 'text/html' ? html : 'Table cell'), types: ['text/html', 'text/plain'] },
    })
    body.dispatchEvent(event)

    // The clipboard filter strips the signature attributes before the schema sees them, so no
    // read-only source block (whose innerHTML would be rebuilt verbatim) can be created by paste.
    await waitFor(() => expect(body.textContent).toContain('Table cell'))
    expect(body.querySelector('[data-unificamail-signature-mode="source"]')).toBeNull()
    expect(document.querySelector('[contenteditable="false"]')).toBeNull()
  })
})
