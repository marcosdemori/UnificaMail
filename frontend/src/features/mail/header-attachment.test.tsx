import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { AttachmentSummary, EmailDetail, OpenPgpDecryptedMessage } from '@/generated/accounts'
import { exampleAccount, testClient } from '@/features/accounts/test-fixtures'
import { HeaderAttachmentButton } from './attachment-list'
import { createBodyDownloadQueue } from './body-download-queue'
import { ConversationView } from './conversation-view'
import { EmailView } from './email-view'

const headerFault = vi.hoisted(() => ({ active: false }))

vi.mock('./attachment-list', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./attachment-list')>()
  return {
    ...actual,
    HeaderAttachmentButton: (props: Parameters<typeof actual.HeaderAttachmentButton>[0]) => {
      if (headerFault.active) throw new Error('synthetic header attachment failure')
      return <actual.HeaderAttachmentButton {...props} />
    },
  }
})

const REPORT: AttachmentSummary = {
  id: 'mail-1:2',
  filename: 'relatorio-trimestral.pdf',
  mimeType: 'application/pdf',
  size: 1_258_291,
  isInline: false,
}

const PHOTO: AttachmentSummary = {
  id: 'mail-1:3',
  filename: 'photo.png',
  mimeType: 'image/png',
  size: 2048,
  isInline: false,
}

const INLINE_SIG: AttachmentSummary = {
  id: 'mail-1:4',
  filename: 'sig.png',
  mimeType: 'image/png',
  size: 512,
  isInline: true,
}

function sampleEmail(overrides: Partial<EmailDetail> = {}): EmailDetail {
  const account = exampleAccount()
  return {
    summary: {
      senderGroup: null,
      id: 'mail-1',
      accountId: account.id,
      folderId: 'inbox',
      subject: 'Relatório do projeto',
      from: { name: 'Lin', address: 'lin@example.com' },
      receivedAt: '2026-12-08T08:00:00Z',
      isRead: true,
      isStarred: false,
      pendingChanges: false,
      matchSnippet: null,
      to: { addresses: [{ name: 'Me', address: 'me@example.com' }], total: 1 },
      localOnly: false,
      archived: false,
      hasAttachment: true,
      bodyState: 'ready',
      previewState: 'ready',
      offlineState: 'offlineReady',
      preview: 'Segue em anexo.',
    },
    to: [{ name: 'Me', address: 'me@example.com' }],
    cc: [],
    replyTo: [],
    receivedAs: null,
    bodyFailure: null,
    attachments: [REPORT, PHOTO, INLINE_SIG],
    body: { text: 'Segue em anexo o relatório e as imagens.', hasHtml: false, truncated: false, remoteImagesBlocked: 0 },
    ...overrides,
  }
}

afterEach(() => {
  headerFault.active = false
  vi.restoreAllMocks()
})

describe('HeaderAttachmentButton', () => {
  it('hides when there are no regular attachments or only inline parts', () => {
    const client = testClient()
    const { container, rerender } = render(
      <HeaderAttachmentButton client={client} emailId="mail-1" attachments={[]} />,
    )
    expect(container).toBeEmptyDOMElement()

    rerender(<HeaderAttachmentButton client={client} emailId="mail-1" attachments={[INLINE_SIG]} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('opens the attachment popover directly, saves files and ZIP, and keeps ImageLightbox mounted on preview', async () => {
    const client = testClient()
    client.attachmentImagePreview.mockResolvedValue(new Uint8Array([137, 80, 78, 71]).buffer)
    render(
      <HeaderAttachmentButton
        client={client}
        emailId="mail-1"
        attachments={[REPORT, PHOTO, INLINE_SIG]}
      />,
    )

    const trigger = screen.getByRole('button', { name: '2 anexos · 1.2 MB no total' })
    expect(trigger).toHaveTextContent('2')

    await userEvent.click(trigger)
    const popover = await screen.findByRole('dialog', { name: /^Anexos$/ })
    expect(within(popover).getByText('relatorio-trimestral.pdf')).toBeInTheDocument()
    expect(within(popover).getByText('photo.png')).toBeInTheDocument()
    expect(within(popover).queryByText('sig.png')).not.toBeInTheDocument()

    // Save one attachment from the popover.
    await userEvent.click(within(popover).getByRole('button', { name: 'Salvar anexo relatorio-trimestral.pdf' }))
    expect(client.saveAttachment).toHaveBeenCalledWith('mail-1', REPORT.id)

    // Pack all non-inline attachments into a ZIP.
    await userEvent.click(within(popover).getByRole('button', { name: 'Salvar ZIP' }))
    expect(client.saveAttachmentArchive).toHaveBeenCalledWith('mail-1', [REPORT.id, PHOTO.id])

    // Clicking preview closes the popover while keeping the ImageLightbox open.
    await userEvent.click(within(popover).getByRole('button', { name: 'Visualizar anexo photo.png' }))
    expect(await screen.findByRole('dialog', { name: 'photo.png' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: /^Anexos$/ })).not.toBeInTheDocument()
    await waitFor(() => {
      expect(client.attachmentImagePreview).toHaveBeenCalledWith('mail-1', PHOTO.id)
    })
  })

  it('supports right-click context menu actions inside the header attachment popover including risky open confirmation', async () => {
    const openAttachment = vi.fn()
      .mockResolvedValueOnce({
        status: 'confirmationRequired',
        fileName: 'setup.exe',
        mimeType: 'application/x-msdownload',
        risk: 'binary',
        decrypted: false,
      })
      .mockResolvedValueOnce({ status: 'opened', fileName: 'setup.exe' })
    const setup: AttachmentSummary = {
      id: 'mail-1:exe',
      filename: 'setup.exe',
      mimeType: 'application/x-msdownload',
      size: 2048,
      isInline: false,
    }
    const client = { ...testClient(), openAttachment }
    render(<HeaderAttachmentButton client={client} emailId="mail-1" attachments={[setup, PHOTO]} />)

    await userEvent.click(screen.getByRole('button', { name: /2 anexos/ }))
    const popover = await screen.findByRole('dialog', { name: 'Anexos' })

    // Pressing Escape with the context menu open closes only the menu, keeping the popover open.
    fireEvent.contextMenu(within(popover).getByText('setup.exe'))
    await screen.findByRole('menu', { name: 'Anexos' })
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('menu', { name: 'Anexos' })).not.toBeInTheDocument())
    expect(screen.getByRole('dialog', { name: 'Anexos' })).toBeInTheDocument()

    // Right-click risky file inside popover -> Open -> confirmation dialog stays mounted and works.
    fireEvent.contextMenu(within(popover).getByText('setup.exe'))
    const menu = await screen.findByRole('menu', { name: 'Anexos' })
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Abrir' }))
    const alertDialog = await screen.findByRole('alertdialog')
    expect(within(alertDialog).getByText('Abrir este anexo?')).toBeInTheDocument()
    await userEvent.click(within(alertDialog).getByRole('button', { name: 'Abrir mesmo assim' }))
    await waitFor(() => expect(openAttachment).toHaveBeenCalledWith('mail-1', setup.id, { confirm: true }))

    // Right-click image inside popover -> Preview image closes popover and opens lightbox.
    fireEvent.contextMenu(within(popover).getByText('photo.png'))
    const imgMenu = await screen.findByRole('menu', { name: 'Anexos' })
    await userEvent.click(within(imgMenu).getByRole('menuitem', { name: 'Visualização de imagem' }))
    expect(await screen.findByRole('dialog', { name: 'photo.png' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Anexos' })).not.toBeInTheDocument()
  })
})

describe('header attachment button in EmailView and ConversationView', () => {
  it('shows the header attachment button in EmailView even when bottom list is compact, and keeps bottom list intact', async () => {
    const client = testClient([exampleAccount()])
    render(
      <TooltipProvider>
        <EmailView
          client={client}
          email={sampleEmail()}
          attachmentDisplay="compact"
          providerId={null}
          loading={false}
          error={null}
          downloading={false}
          onDownload={vi.fn()}
          onFlag={vi.fn()}
          onClose={vi.fn()}
          onRespond={vi.fn()}
        />
      </TooltipProvider>,
    )

    // Bottom AttachmentList is preserved in compact mode (files collapsed at bottom).
    expect(screen.getByRole('region', { name: /^Anexos$/ })).toBeInTheDocument()
    expect(screen.queryByText('relatorio-trimestral.pdf')).not.toBeInTheDocument()

    // Header capsule button opens files directly without scrolling or expanding the bottom section.
    const trigger = screen.getByRole('button', { name: '2 anexos · 1.2 MB no total' })
    await userEvent.click(trigger)
    const popover = await screen.findByRole('dialog', { name: /^Anexos$/ })
    expect(within(popover).getByText('relatorio-trimestral.pdf')).toBeInTheDocument()
    expect(within(popover).getByText('photo.png')).toBeInTheDocument()
  })

  it('shows decrypted attachments in EmailView header and saves via saveOpenPgpAttachment', async () => {
    const client = testClient([exampleAccount()])
    const decrypted: OpenPgpDecryptedMessage = {
      encryption: 'pgpMime',
      decryptedWith: 'A'.repeat(40),
      subject: 'Relatório criptografado',
      text: 'Conteúdo descriptografado do corpo.',
      hasHtml: false,
      hasUnencryptedText: false,
      truncated: false,
      attachments: [{ index: 3, fileName: 'secret.txt', mimeType: 'text/plain', size: 15 }],
      signature: {
        kind: 'verified',
        fingerprint: 'B'.repeat(40),
        signer: 'Lin <lin@example.com>',
        keyStatus: 'valid',
        signerAddresses: ['lin@example.com'],
        matchesSender: true,
      },
    }
    client.decryptOpenPgpMessage.mockResolvedValue({ status: 'decrypted', message: decrypted })

    const pgpEmail = sampleEmail({
      attachments: [
        { id: 'pgp:1', filename: '', mimeType: 'application/pgp-encrypted', size: 10, isInline: false },
        { id: 'pgp:2', filename: 'encrypted.asc', mimeType: 'application/octet-stream', size: 900, isInline: true },
      ],
      body: { text: null, hasHtml: false, truncated: false, remoteImagesBlocked: 0 },
    })

    render(
      <TooltipProvider>
        <EmailView
          client={client}
          email={pgpEmail}
          providerId={null}
          loading={false}
          error={null}
          downloading={false}
          onDownload={vi.fn()}
          onFlag={vi.fn()}
          onClose={vi.fn()}
          onRespond={vi.fn()}
        />
      </TooltipProvider>,
    )

    const trigger = await screen.findByRole('button', { name: '1 anexo · 15 B no total' })
    await userEvent.click(trigger)
    const popover = await screen.findByRole('dialog', { name: /^Anexos$/ })
    await userEvent.click(within(popover).getByRole('button', { name: 'Salvar anexo secret.txt' }))
    expect(client.saveOpenPgpAttachment).toHaveBeenCalledWith('mail-1', 3, undefined)
  })

  it('opens the attachment popover in an expanded ConversationView card without collapsing the card', async () => {
    const client = testClient([exampleAccount()])
    const first = sampleEmail()
    const second = sampleEmail({
      summary: {
        ...sampleEmail().summary,
        id: 'mail-2',
        from: { name: 'Me', address: 'me@example.com' },
        receivedAt: '2026-12-08T09:00:00Z',
        hasAttachment: false,
      },
      attachments: [],
      body: { text: 'Recebido, obrigado!', hasHtml: false, truncated: false, remoteImagesBlocked: 0 },
    })
    client.getEmail.mockImplementation(async (id) => (id === 'mail-2' ? second : first))

    render(
      <ConversationView
        page={{ messages: [first.summary, second.summary], possiblyIncomplete: false }}
        entryId="mail-1"
        activeMessageId="mail-1"
        activeBody={{
          email: first,
          loading: false,
          error: null,
          downloading: false,
          onDownload: vi.fn(),
          onRetryDetail: vi.fn(),
        }}
        identity="acc-1:thread-1"
        selfAddress="me@example.com"
        providerId={null}
        folders={[]}
        client={client}
        downloadQueue={createBodyDownloadQueue()}
        threadOrder="oldestFirst"
        onModeChange={vi.fn()}
        onActivate={vi.fn()}
        onClose={vi.fn()}
        onFlag={vi.fn()}
        onMarkRead={vi.fn()}
        onRespond={vi.fn()}
        onRequestPreviews={vi.fn()}
      />,
    )

    const trigger = await screen.findByRole('button', { name: '2 anexos · 1.2 MB no total' })
    await userEvent.click(trigger)
    const popover = await screen.findByRole('dialog', { name: /^Anexos$/ })
    expect(within(popover).getByText('relatorio-trimestral.pdf')).toBeInTheDocument()
    // Card body and bottom attachment region remain expanded and readable.
    expect(screen.getByText('Segue em anexo o relatório e as imagens.')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: /^Anexos$/ })).toBeInTheDocument()
  })

  it('keeps header, body, and bottom attachments readable when HeaderAttachmentButton throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    headerFault.active = true
    const client = testClient([exampleAccount()])

    render(
      <TooltipProvider>
        <EmailView
          client={client}
          email={sampleEmail()}
          providerId={null}
          loading={false}
          error={null}
          downloading={false}
          onDownload={vi.fn()}
          onFlag={vi.fn()}
          onClose={vi.fn()}
          onRespond={vi.fn()}
        />
      </TooltipProvider>,
    )

    expect(screen.getByRole('heading', { name: 'Relatório do projeto' })).toBeInTheDocument()
    expect(screen.getByText('Lin')).toBeInTheDocument()
    expect(screen.getByText('Segue em anexo o relatório e as imagens.')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: /^Anexos$/ })).toBeInTheDocument()
    expect(screen.getByText('relatorio-trimestral.pdf')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '2 anexos · 1.2 MB no total' })).not.toBeInTheDocument()

    await waitFor(() => {
      expect(client.reportUiFailure).toHaveBeenCalledWith('readingPane')
    })
  })

  it('places AttachmentList above the body and hides HeaderAttachmentButton when attachmentPosition is top in EmailView and ConversationView', async () => {
    const client = testClient([exampleAccount()])
    const first = sampleEmail()
    const second = sampleEmail({
      summary: {
        ...sampleEmail().summary,
        id: 'mail-2',
        from: { name: 'Me', address: 'me@example.com' },
        receivedAt: '2026-12-08T09:00:00Z',
        hasAttachment: false,
      },
      attachments: [],
      body: { text: 'Recebido, obrigado!', hasHtml: false, truncated: false, remoteImagesBlocked: 0 },
    })
    client.getEmail.mockImplementation(async (id) => (id === 'mail-2' ? second : first))

    const { unmount } = render(
      <TooltipProvider>
        <EmailView
          client={client}
          email={first}
          attachmentPosition="top"
          providerId={null}
          loading={false}
          error={null}
          downloading={false}
          onDownload={vi.fn()}
          onFlag={vi.fn()}
          onClose={vi.fn()}
          onRespond={vi.fn()}
        />
      </TooltipProvider>,
    )

    // Header attachment popover button is suppressed because the attachment list sits right below the header.
    expect(screen.queryByRole('button', { name: '2 anexos · 1.2 MB no total' })).not.toBeInTheDocument()
    const region = screen.getByRole('region', { name: /^Anexos$/ })
    const bodyText = screen.getByText('Segue em anexo o relatório e as imagens.')
    expect(region.compareDocumentPosition(bodyText) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    unmount()

    render(
      <ConversationView
        page={{ messages: [first.summary, second.summary], possiblyIncomplete: false }}
        entryId="mail-1"
        activeMessageId="mail-1"
        activeBody={{
          email: first,
          loading: false,
          error: null,
          downloading: false,
          onDownload: vi.fn(),
          onRetryDetail: vi.fn(),
        }}
        identity="acc-1:thread-top"
        selfAddress="me@example.com"
        providerId={null}
        folders={[]}
        client={client}
        downloadQueue={createBodyDownloadQueue()}
        attachmentPosition="top"
        threadOrder="oldestFirst"
        onModeChange={vi.fn()}
        onActivate={vi.fn()}
        onClose={vi.fn()}
        onFlag={vi.fn()}
        onMarkRead={vi.fn()}
        onRespond={vi.fn()}
        onRequestPreviews={vi.fn()}
      />,
    )

    const threadBody = await screen.findByText('Segue em anexo o relatório e as imagens.')
    const threadRegion = screen.getByRole('region', { name: /^Anexos$/ })
    expect(screen.queryByRole('button', { name: '2 anexos · 1.2 MB no total' })).not.toBeInTheDocument()
    expect(threadRegion.compareDocumentPosition(threadBody) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('places decrypted OpenPGP attachments above decrypted body and hides HeaderAttachmentButton when attachmentPosition is top', async () => {
    const client = testClient([exampleAccount()])
    const decrypted: OpenPgpDecryptedMessage = {
      encryption: 'pgpMime',
      decryptedWith: 'A'.repeat(40),
      subject: 'Relatório criptografado',
      text: 'Conteúdo confidencial do corpo',
      hasHtml: false,
      hasUnencryptedText: false,
      truncated: false,
      attachments: [{ index: 3, fileName: 'secret.txt', mimeType: 'text/plain', size: 15 }],
      signature: {
        kind: 'verified',
        fingerprint: 'B'.repeat(40),
        signer: 'Lin <lin@example.com>',
        keyStatus: 'valid',
        signerAddresses: ['lin@example.com'],
        matchesSender: true,
      },
    }
    client.decryptOpenPgpMessage.mockResolvedValue({ status: 'decrypted', message: decrypted })
    const encrypted = sampleEmail({
      attachments: [
        { id: 'pgp:1', filename: '', mimeType: 'application/pgp-encrypted', size: 10, isInline: false },
        { id: 'pgp:2', filename: 'encrypted.asc', mimeType: 'application/octet-stream', size: 900, isInline: true },
      ],
      body: { text: null, hasHtml: false, truncated: false, remoteImagesBlocked: 0 },
    })

    render(
      <TooltipProvider>
        <EmailView
          client={client}
          email={encrypted}
          attachmentPosition="top"
          providerId={null}
          loading={false}
          error={null}
          downloading={false}
          onDownload={vi.fn()}
          onFlag={vi.fn()}
          onClose={vi.fn()}
          onRespond={vi.fn()}
        />
      </TooltipProvider>,
    )

    const decryptedText = await screen.findByText('Conteúdo confidencial do corpo')
    const region = screen.getByRole('region', { name: /^Anexos$/ })
    expect(within(region).getByText('secret.txt')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /1 anexo/ })).not.toBeInTheDocument()
    expect(region.compareDocumentPosition(decryptedText) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
