import { render, screen, within } from '@/test/render'
import { describe, expect, it, vi } from 'vitest'
import type { EmailSummary, PreviewLines } from '@/generated/accounts'
import { errorText } from '@/i18n/errors'
import { UnificaMailClientError } from '@/lib/unificamail-client'
import { EmailList } from './email-list'

function email(id: string, overrides: Partial<EmailSummary> = {}): EmailSummary {
  return {
    senderGroup: null,
    id, accountId: 'work', folderId: 'inbox', subject: `Assunto ${id}`,
    from: { name: 'GitHub', address: 'notifications@github.com' }, preview: `Prévia ${id}`, receivedAt: '2026-10-20T00:00:00Z',
    isRead: true, isStarred: false, hasAttachment: false, bodyState: 'ready', previewState: 'ready', offlineState: 'offlineReady', pendingChanges: false, matchSnippet: null, to: { addresses: [], total: 0 }, localOnly: false, archived: false, ...overrides,
  }
}

function renderList(
  emails: EmailSummary[],
  search: string,
  indexedBodies = 0,
  windowCapped = false,
  sentView = false,
  previewLines: PreviewLines = 'two',
) {
  render(
    <EmailList
      title="Todas as caixas de entrada" sentView={sentView} emails={emails} accounts={null} loading={false}
      syncStatus={{ phase: 'idle', failure: null, windowCapped }}
      hasMore={false} loadingMore={false} refreshing={false} stale={false} loadMoreError={null} error={null}
      filter="all" search={search} indexedBodies={indexedBodies} selectedId={null} previewLines={previewLines}
      onFilterChange={vi.fn()} onSelect={vi.fn()} onLoadMore={vi.fn()}
    />,
  )
  return within(screen.getByRole('list', { name: 'Lista de mensagens' })).getAllByRole('listitem')
}

describe('search snippets in the list', () => {
  it('shows the snippet in place of the preview, marking hits as text', () => {
    const [row] = renderList([email('a', {
      matchSnippet: [{ text: '…contrato', hit: false }, { text: '<img src=x onerror=alert(1)>', hit: true }, { text: 'assinado', hit: false }],
    })], 'contrato')
    expect(within(row).queryByText('Prévia a')).not.toBeInTheDocument()
    const mark = row.querySelector('mark')!
    expect(mark.textContent).toBe('<img src=x onerror=alert(1)>')
    expect(mark).not.toHaveClass('border')
    expect(row.querySelector('img')).toBeNull()
    expect(row.textContent).toContain('…contrato<img src=x onerror=alert(1)>assinado')
  })

  it('keeps the preview when there is no snippet while highlighting matched subject terms', () => {
    const [row] = renderList([email('a')], 'Assunto')
    const preview = within(row).getByText('Prévia a')
    expect(preview).toBeInTheDocument()
    expect(preview.querySelector('mark')).toBeNull()
    const marks = [...row.querySelectorAll('mark')].map((node) => node.textContent)
    expect(marks).toEqual(['Assunto'])
  })

  it('highlights keywords across sender, subject, and ready preview even when the full body is not cached', () => {
    const [row] = renderList([email('a', {
      from: { name: 'Alice Chen', address: 'alice@example.com' },
      subject: 'Q4 confirmação da fatura',
      preview: 'Segue o Q4 do projeto andamento e a fatura eletrônica',
      bodyState: 'missing',
      previewState: 'ready',
      matchSnippet: null,
    })], 'Ｑ４ "projeto andamento" alice fatura')
    const marks = [...row.querySelectorAll('mark')]
    expect(marks.map((node) => node.textContent)).toEqual(['Alice', 'Q4', 'fatura', 'Q4', 'projeto andamento', 'fatura'])
    for (const mark of marks) expect(mark).not.toHaveClass('border')
  })

  it('highlights recipient names in sent view without highlighting localized chrome or fallback placeholders', () => {
    const [sentRow, fallbackRow, idleRow] = renderList([
      email('sent', {
        subject: 'Agradecimento para todos',
        preview: 'Conteúdo',
        to: { addresses: [{ name: 'Bob', address: 'bob@example.com' }], total: 2 },
      }),
      email('empty', {
        subject: '',
        preview: '',
        bodyState: 'missing',
        previewState: 'missing',
        to: { addresses: [], total: 0 },
      }),
      email('idle', { subject: 'Assunto comum', preview: 'Prévia comum' }),
    ], 'para Assunto Prévia bob destinatários', 0, false, true)

    // "Para" in "Para: Bob e mais 1" is localized chrome and must NOT be highlighted, while "Bob" and the subject word "para" ARE highlighted.
    expect([...sentRow.querySelectorAll('mark')].map((node) => node.textContent)).toEqual(['Bob', 'para'])
    // Fallback placeholders ("(Sem assunto)", "(sem destinatários)", "(Carregando…)") must never be highlighted.
    expect(fallbackRow.querySelector('mark')).toBeNull()
    expect(idleRow.querySelectorAll('mark').length).toBeGreaterThan(0)
  })

  it('renders zero marks when search is empty', () => {
    const [row] = renderList([email('a')], '')
    expect(row.querySelector('mark')).toBeNull()
  })

  it('trims overly long leading preview context in one-line mode so the first hit stays visible while keeping subjects intact', () => {
    const longPrefix = 'x'.repeat(40)
    const [snippetRow, previewRow] = renderList([
      email('snippet', {
        subject: 'Este é um título muito longo para confirmar que o início do título nunca é cortado lembrete de assinatura',
        matchSnippet: [
          { text: `…${longPrefix}`, hit: false },
          { text: 'Newsletters', hit: true },
          { text: 'ok', hit: false },
        ],
      }),
      email('preview', {
        subject: 'Este é um título muito longo para confirmar que o início do título nunca é cortado lembrete de assinatura',
        preview: `${'Prezado usuário, obrigado pelo apoio de longa data aos nossos serviços. '.repeat(2)}Sua assinatura das Newsletters vence em breve`,
        bodyState: 'missing',
        previewState: 'ready',
        matchSnippet: null,
      }),
    ], 'Newsletters', 2, false, false, 'one')

    const snippetPreview = snippetRow.querySelector('p')!
    expect(snippetPreview.textContent).toBe(`…${'x'.repeat(16)}Newslettersok`)
    expect(snippetPreview.querySelector('mark')?.textContent).toBe('Newsletters')

    const fallbackPreview = previewRow.querySelector('p')!
    expect(fallbackPreview.textContent?.startsWith('…')).toBe(true)
    expect(fallbackPreview.querySelector('mark')?.textContent).toBe('Newsletters')
    // Subject keeps its original start rather than being front-trimmed.
    expect(previewRow.textContent).toContain('Este é um título muito longo para confirmar que o início do título nunca é cortado lembrete de assinatura')
  })
})

describe('search coverage hint', () => {
  it('is shown only while searching, with the indexed count', () => {
    renderList([email('a')], 'contrato', 12)
    expect(screen.getByText('Buscou no corpo de 12 mensagens indexadas neste dispositivo')).toBeInTheDocument()
  })

  it('is absent without search text', () => {
    renderList([email('a')], '', 12)
    expect(screen.queryByText(/Buscou no corpo de/)).not.toBeInTheDocument()
  })

  it('shares one line with the sync window notice instead of stacking two', () => {
    renderList([email('a')], 'contrato', 3, true)
    expect(screen.getAllByText(/A cobertura de sincronização é limitada/)).toHaveLength(1)
    expect(screen.getByText(/Buscou no corpo de 3 mensagens indexadas neste dispositivo.*A cobertura de sincronização é limitada/)).toBeInTheDocument()
  })
})

describe('search validation error', () => {
  it('names the limits instead of a generic error', () => {
    const error = new UnificaMailClientError({ code: 'validation', message: 'x', field: 'text' })
    expect(errorText(error)).toBe('O texto da busca é muito longo ou tem muitos termos: máximo de 16 termos e 256 caracteres.')
  })
})
