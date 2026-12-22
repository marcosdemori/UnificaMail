import { act, fireEvent, render, screen, waitFor } from '@/test/render'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from '@/components/ui/toast'
import type { EmailSummary } from '@/generated/accounts'
import { testClient } from '@/features/accounts/test-fixtures'
import { AssistantChatProvider } from '@/features/ai/assistant-chat-provider'
import { AssistantIsland } from '@/features/ai/assistant-island'

vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => true, convertFileSrc: () => 'unificamail-body://localhost/' }))

import { BodyDocument } from './body-document'
import { PlainBodySurface } from './body-context-menu'
import { BodyMenuActionsContext, type BodyMenuActions } from './body-context-menu-context'

const SUMMARY: EmailSummary = {
  id: 'one',
  accountId: 'acc-1',
  folderId: 'folder-inbox',
  subject: 'Ata da revisão do 4º trimestre',
  from: { name: 'Alice', address: 'alice@example.com' },
  receivedAt: '2026-12-10T08:00:00Z',
  preview: 'conclusões',
  bodyState: 'ready',
  previewState: 'ready',
  offlineState: 'offlineReady',
  isRead: true,
  isStarred: false,
  hasAttachment: false,
  pendingChanges: false,
  matchSnippet: null,
  senderGroup: null,
  to: { addresses: [{ name: 'Bob', address: 'bob@example.com' }], total: 1 },
  localOnly: false,
  archived: false,
}

function makeMailActions(overrides: Partial<BodyMenuActions> = {}): BodyMenuActions {
  return {
    summary: SUMMARY,
    onRespond: vi.fn(),
    onFlag: vi.fn(),
    onArchive: vi.fn(),
    canArchive: true,
    onSnooze: vi.fn(),
    onOpenCustomSnooze: vi.fn(),
    canSnooze: true,
    moving: {
      canMove: () => true,
      canMoveToInbox: () => false,
      onMove: vi.fn(),
      onMoveToInbox: vi.fn(),
      canSaveToLocal: () => true,
      onSaveToLocal: vi.fn(),
      canExportLocal: () => true,
      onExportLocal: vi.fn(),
    },
    tags: [{
      id: 'tag-1',
      name: 'Importante',
      color: 'blue',
      sortOrder: 0,
      unreadCount: 1,
      totalCount: 1,
      createdAt: '2026-12-10T08:00:00Z',
      updatedAt: '2026-12-10T08:00:00Z',
    }],
    onToggleTag: vi.fn(),
    onOpenTagPicker: vi.fn(),
    onDelete: vi.fn(),
    translation: {
      available: true,
      configured: true,
      status: null,
      translationVisible: false,
      toggle: vi.fn(),
      openSettings: vi.fn(),
    } as unknown as NonNullable<BodyMenuActions['translation']>,
    lightPreview: { active: false, onToggle: vi.fn() },
    onRefetchBody: vi.fn(),
    refetchingBody: false,
    onSearchSelection: vi.fn(),
    onAskAiSelection: vi.fn(),
    ...overrides,
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('BodyContextMenu and PlainBodySurface', () => {
  it('offers selection actions (quote reply with Shift support, search, ask AI assistant) and streamlines bottom mail actions', async () => {
    const client = testClient()
    client.prepareBody.mockResolvedValue({ documentToken: 'token-1' })
    const actions = makeMailActions()

    render(
      <BodyMenuActionsContext value={actions}>
        <BodyDocument client={client} emailId="one" />
      </BodyMenuActionsContext>,
    )
    const iframe = await screen.findByTitle('Corpo HTML da mensagem') as HTMLIFrameElement

    const dispatchSelectionMenu = () => {
      act(() => {
        window.dispatchEvent(new MessageEvent('message', {
          origin: 'null',
          source: iframe.contentWindow,
          data: {
            type: 'unificamail:body-context-menu',
            x: 40,
            y: 48,
            selection: 'conclusões',
            link: null,
            image: null,
            blockedRemoteIndex: null,
          },
        }))
      })
    }

    dispatchSelectionMenu()
    expect(await screen.findByRole('menuitem', { name: 'Copiar' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Selecionar tudo' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Responder citando a seleção' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Buscar “conclusões” nos e-mails' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Perguntar ao assistente de IA' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /Agora/ })).not.toBeInTheDocument()

    // Streamlined mail actions: Respond only, omitting archive/move/delete on object right-clicks.
    expect(screen.getByRole('menuitem', { name: 'Responder' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Responder a todos' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Encaminhar' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Editar como novo' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /^Arquivar$/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Mover para…' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Excluir' })).not.toBeInTheDocument()

    // Clicking "Responder citando a seleção" passes quotedText without flip.
    fireEvent.click(screen.getByRole('menuitem', { name: 'Responder citando a seleção' }))
    expect(actions.onRespond).toHaveBeenCalledWith('reply', { quotedText: 'conclusões' })
    await waitFor(() => expect(screen.queryByRole('menu', { name: 'Menu do corpo da mensagem' })).not.toBeInTheDocument())

    // Shift-clicking "Responder citando a seleção" passes flip: true.
    dispatchSelectionMenu()
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Responder citando a seleção' }), { shiftKey: true, detail: 1 })
    expect(actions.onRespond).toHaveBeenLastCalledWith('reply', { flip: true, quotedText: 'conclusões' })
    await waitFor(() => expect(screen.queryByRole('menu', { name: 'Menu do corpo da mensagem' })).not.toBeInTheDocument())

    // Clicking "Buscar nos e-mails" forwards normalized query.
    dispatchSelectionMenu()
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Buscar “conclusões” nos e-mails' }))
    expect(actions.onSearchSelection).toHaveBeenCalledWith('conclusões')
    await waitFor(() => expect(screen.queryByRole('menu', { name: 'Menu do corpo da mensagem' })).not.toBeInTheDocument())

    // Clicking "Perguntar ao assistente de IA" forwards selection.
    dispatchSelectionMenu()
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Perguntar ao assistente de IA' }))
    expect(actions.onAskAiSelection).toHaveBeenCalledWith('conclusões')
    await waitFor(() => expect(screen.queryByRole('menu', { name: 'Menu do corpo da mensagem' })).not.toBeInTheDocument())

    // "Editar como novo" sits at the end of the respond group and works with a selection open.
    dispatchSelectionMenu()
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Editar como novo' }))
    expect(actions.onRespond).toHaveBeenLastCalledWith('editAsNew', undefined)
  })

  it('handles remote, part, data, and blocked remote image actions while keeping image URL copy strictly remote-only', async () => {
    const client = testClient()
    client.prepareBody.mockResolvedValue({ documentToken: 'token-1' })
    const copyBodyImage = vi.fn().mockResolvedValue(undefined)
    const copyBodyImageUrl = vi.fn().mockResolvedValue(undefined)
    const saveBodyImage = vi.fn().mockResolvedValue({
      status: 'saved',
      revealToken: 'rev-1',
      usedDefaultDirectory: false,
      fallbackFromMissingDirectory: false,
    })
    client.copyBodyImage = copyBodyImage
    client.copyBodyImageUrl = copyBodyImageUrl
    client.saveBodyImage = saveBodyImage

    const successToast = vi.spyOn(toast, 'success').mockImplementation(() => '')

    render(<BodyDocument client={client} emailId="one" hasRemoteImages />)
    let iframe = await screen.findByTitle('Corpo HTML da mensagem') as HTMLIFrameElement

    // 1. Blocked remote image placeholder shows Load remote images & Copy image URL without fetching remote images.
    act(() => {
      window.dispatchEvent(new MessageEvent('message', {
        origin: 'null',
        source: iframe.contentWindow,
        data: {
          type: 'unificamail:body-context-menu',
          x: 20,
          y: 20,
          selection: '',
          link: null,
          image: null,
          blockedRemoteIndex: 2,
        },
      }))
    })
    expect(await screen.findByRole('menuitem', { name: 'Carregar imagens' })).toBeInTheDocument()
    const copyBlockedUrl = screen.getByRole('menuitem', { name: 'Copiar link da imagem' })
    fireEvent.click(copyBlockedUrl)
    await waitFor(() => expect(copyBodyImageUrl).toHaveBeenCalledWith({
      emailId: 'one',
      documentToken: 'token-1',
      index: 2,
    }))
    expect(client.prepareBody).not.toHaveBeenCalledWith('one', true)
    await waitFor(() => expect(screen.queryByRole('menu', { name: 'Menu do corpo da mensagem' })).not.toBeInTheDocument())

    // Clicking Load images grants remote images via prepareBody({ allowRemoteImages: true }) and remounts the body frame.
    act(() => {
      window.dispatchEvent(new MessageEvent('message', {
        origin: 'null',
        source: iframe.contentWindow,
        data: {
          type: 'unificamail:body-context-menu',
          x: 20,
          y: 20,
          selection: '',
          link: null,
          image: null,
          blockedRemoteIndex: 2,
        },
      }))
    })
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Carregar imagens' }))
    await waitFor(() => expect(client.prepareBody).toHaveBeenCalledWith('one', true))
    iframe = await screen.findByTitle('Corpo HTML da mensagem') as HTMLIFrameElement

    // 2. Loaded remote image shows View, Copy image, Save image as, and Copy image URL.
    const openRemoteImageMenu = () => {
      act(() => {
        window.dispatchEvent(new MessageEvent('message', {
          origin: 'null',
          source: iframe.contentWindow,
          data: {
            type: 'unificamail:body-context-menu',
            x: 30,
            y: 30,
            selection: '',
            link: null,
            image: { kind: 'remote', index: 1, alt: 'Hero', loaded: true, gallery: null, activeIndex: 0 },
            blockedRemoteIndex: null,
          },
        }))
      })
    }

    openRemoteImageMenu()
    expect(await screen.findByRole('menuitem', { name: 'Ver imagem' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Copiar imagem' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Salvar imagem como…' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Copiar link da imagem' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('menuitem', { name: 'Copiar imagem' }))
    await waitFor(() => expect(copyBodyImage).toHaveBeenCalledWith({
      emailId: 'one',
      documentToken: 'token-1',
      source: { kind: 'remote', index: 1 },
    }))

    openRemoteImageMenu()
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Copiar link da imagem' }))
    await waitFor(() => expect(copyBodyImageUrl).toHaveBeenLastCalledWith({
      emailId: 'one',
      documentToken: 'token-1',
      index: 1,
    }))

    openRemoteImageMenu()
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Salvar imagem como…' }))
    await waitFor(() => expect(saveBodyImage).toHaveBeenCalledWith({
      emailId: 'one',
      documentToken: 'token-1',
      source: { kind: 'remote', index: 1 },
    }))
    await waitFor(() => expect(successToast).toHaveBeenCalledWith(
      'Imagem salva',
      expect.objectContaining({
        action: expect.objectContaining({ label: 'Mostrar na pasta' }),
      }),
    ))
    const toastCall = successToast.mock.calls.find(([msg]) => msg === 'Imagem salva')
    const action = (toastCall?.[1] as { action?: { onClick: () => void } } | undefined)?.action
    action?.onClick()
    expect(client.revealSavedAttachment).toHaveBeenCalledWith('rev-1')

    // 3. Inline CID part image and data:image/* image omit Copy image URL.
    for (const image of [
      { kind: 'part', cid: 'logo', alt: '', loaded: true, gallery: null, activeIndex: 0 },
      { kind: 'data', index: 0, alt: '', loaded: true, gallery: null, activeIndex: 0 },
    ]) {
      act(() => {
        window.dispatchEvent(new MessageEvent('message', {
          origin: 'null',
          source: iframe.contentWindow,
          data: {
            type: 'unificamail:body-context-menu',
            x: 30,
            y: 30,
            selection: '',
            link: null,
            image,
            blockedRemoteIndex: null,
          },
        }))
      })
      expect(await screen.findByRole('menuitem', { name: 'Ver imagem' })).toBeInTheDocument()
      expect(screen.getByRole('menuitem', { name: 'Copiar imagem' })).toBeInTheDocument()
      expect(screen.getByRole('menuitem', { name: 'Salvar imagem como…' })).toBeInTheDocument()
      expect(screen.queryByRole('menuitem', { name: 'Copiar link da imagem' })).not.toBeInTheDocument()
    }
  })

  it('shows full common mail actions on blank PlainBodySurface and omits received-mail actions in draft previews', async () => {
    const client = testClient()
    const actions = makeMailActions()

    const { rerender } = render(
      <BodyMenuActionsContext value={actions}>
        <PlainBodySurface client={client} resetKey="plain-mail">
          <pre>Corpo do e-mail em texto simples</pre>
        </PlainBodySurface>
      </BodyMenuActionsContext>,
    )

    fireEvent.contextMenu(screen.getByText('Corpo do e-mail em texto simples'), { clientX: 50, clientY: 60 })
    expect(await screen.findByRole('menuitem', { name: 'Selecionar tudo' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /^(?:Tradução|Traduzir)$/ })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Ver mensagem no modo claro' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Recarregar conteúdo da mensagem' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Responder' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Responder a todos' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Encaminhar' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /^Marcar como não lida$/ })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Adicionar estrela' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /^Arquivar$/ })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Adiar' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Etiquetas' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Mover para…' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Salvar em pasta local…' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Salvar como .eml…' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Excluir' })).toBeInTheDocument()

    // Clicking "Recarregar conteúdo da mensagem" invokes onRefetchBody.
    fireEvent.click(screen.getByRole('menuitem', { name: 'Recarregar conteúdo da mensagem' }))
    expect(actions.onRefetchBody).toHaveBeenCalledOnce()

    // Without BodyMenuActionsContext (e.g. DraftBodyPreview), zero received-mail actions appear.
    rerender(
      <PlainBodySurface client={client} resetKey="draft-preview">
        <pre>Prévia do corpo do rascunho</pre>
      </PlainBodySurface>,
    )
    fireEvent.contextMenu(screen.getByText('Prévia do corpo do rascunho'), { clientX: 50, clientY: 60 })
    expect(await screen.findByRole('menuitem', { name: 'Selecionar tudo' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Responder' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /^Arquivar$/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Excluir' })).not.toBeInTheDocument()
  })

  it('prefills AssistantIsland composer textarea with a quoted excerpt without auto-sending', async () => {
    const client = testClient()
    render(
      <AssistantChatProvider client={client}>
        <AssistantIsland
          client={client}
          service="Test AI"
          view={{ context: { type: 'email', emailId: 'one' }, label: 'Ata da revisão do 4º trimestre' }}
          width={360}
          overlay={false}
          onWidthCommit={vi.fn()}
          onClose={vi.fn()}
          onOpenEmail={vi.fn()}
          onOpenDraft={vi.fn()}
          accounts={[]}
          folders={[]}
          onSelectMailbox={vi.fn()}
          focusToken={1}
          prefill={{ text: '> primeira linha\n> segunda linha\n\n', key: 1 }}
        />
      </AssistantChatProvider>,
    )

    const textarea = await screen.findByRole('textbox')
    expect(textarea).toHaveValue('> primeira linha\n> segunda linha\n\n')
    expect(client.assistantStart).not.toHaveBeenCalled()
  })

  it('clears prefill after consumption so closing and reopening AssistantIsland does not re-inject the stale quote', async () => {
    const client = testClient()
    let currentPrefill: { text: string; key: number } | null = { text: '> trecho desatualizado\n\n', key: 7 }
    const onPrefillConsumed = vi.fn((key: number) => {
      if (currentPrefill?.key === key) currentPrefill = null
    })

    const renderIsland = () => (
      <AssistantChatProvider client={client}>
        <AssistantIsland
          client={client}
          service="Test AI"
          view={{ context: { type: 'email', emailId: 'one' }, label: 'Ata da revisão do 4º trimestre' }}
          width={360}
          overlay={false}
          onWidthCommit={vi.fn()}
          onClose={vi.fn()}
          onOpenEmail={vi.fn()}
          onOpenDraft={vi.fn()}
          accounts={[]}
          folders={[]}
          onSelectMailbox={vi.fn()}
          focusToken={1}
          prefill={currentPrefill}
          onPrefillConsumed={onPrefillConsumed}
        />
      </AssistantChatProvider>
    )

    const first = render(renderIsland())
    expect(await screen.findByRole('textbox')).toHaveValue('> trecho desatualizado\n\n')
    await waitFor(() => expect(onPrefillConsumed).toHaveBeenCalledWith(7))
    expect(currentPrefill).toBeNull()
    first.unmount()

    render(renderIsland())
    expect(await screen.findByRole('textbox')).toHaveValue('')
  })

  it('falls back to blank-body utilities and full mail actions when right-clicking an unloaded inline image, and reports image copy/save error & cancel paths', async () => {
    const client = testClient()
    client.prepareBody.mockResolvedValue({ documentToken: 'token-1' })
    const copyBodyImage = vi.fn().mockRejectedValue(new Error('clipboard busy'))
    const saveBodyImage = vi.fn().mockResolvedValue({ status: 'cancelled' })
    client.copyBodyImage = copyBodyImage
    client.saveBodyImage = saveBodyImage

    const successToast = vi.spyOn(toast, 'success').mockImplementation(() => '')
    const errorToast = vi.spyOn(toast, 'error').mockImplementation(() => '')
    const actions = makeMailActions()

    render(
      <BodyMenuActionsContext value={actions}>
        <BodyDocument client={client} emailId="one" />
      </BodyMenuActionsContext>,
    )
    const iframe = await screen.findByTitle('Corpo HTML da mensagem') as HTMLIFrameElement

    // Unloaded inline CID image renders 0 image items -> falls back to blank-body utilities + full mail actions.
    act(() => {
      window.dispatchEvent(new MessageEvent('message', {
        origin: 'null',
        source: iframe.contentWindow,
        data: {
          type: 'unificamail:body-context-menu',
          x: 24,
          y: 24,
          selection: '',
          link: null,
          image: { kind: 'part', cid: 'loading', alt: '', loaded: false, gallery: null, activeIndex: 0 },
          blockedRemoteIndex: null,
        },
      }))
    })
    expect(await screen.findByRole('menuitem', { name: 'Selecionar tudo' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /^Arquivar$/ })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Excluir' })).toBeInTheDocument()

    // Cancelled saveBodyImage emits no toast; failed copyBodyImage reports an error toast.
    act(() => {
      window.dispatchEvent(new MessageEvent('message', {
        origin: 'null',
        source: iframe.contentWindow,
        data: {
          type: 'unificamail:body-context-menu',
          x: 24,
          y: 24,
          selection: '',
          link: null,
          image: { kind: 'part', cid: 'ready', alt: '', loaded: true, gallery: null, activeIndex: 0 },
          blockedRemoteIndex: null,
        },
      }))
    })
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Salvar imagem como…' }))
    await waitFor(() => expect(saveBodyImage).toHaveBeenCalledOnce())
    expect(successToast).not.toHaveBeenCalled()

    act(() => {
      window.dispatchEvent(new MessageEvent('message', {
        origin: 'null',
        source: iframe.contentWindow,
        data: {
          type: 'unificamail:body-context-menu',
          x: 24,
          y: 24,
          selection: '',
          link: null,
          image: { kind: 'part', cid: 'ready', alt: '', loaded: true, gallery: null, activeIndex: 0 },
          blockedRemoteIndex: null,
        },
      }))
    })
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Copiar imagem' }))
    await waitFor(() => expect(errorToast).toHaveBeenCalledWith(
      'Não foi possível copiar esta imagem.',
      expect.objectContaining({ description: expect.any(String) }),
    ))
  })
})
