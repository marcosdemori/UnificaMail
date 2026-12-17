import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { t } from '@/i18n'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { InvoiceRecord, InvoiceStatus } from '@/generated/accounts'
import type { UnificaMailClient } from '@/lib/unificamail-client'

function formatAmount(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(cents / 100)
  } catch {
    return `${currency} ${(cents / 100).toFixed(2)}`
  }
}

export function InvoicesPanel({
  client,
  defaultAccountId,
}: {
  client: UnificaMailClient
  defaultAccountId?: string | null
}) {
  useTranslation()
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState<'all' | InvoiceStatus>('all')
  const [search, setSearch] = useState('')
  const [issuerName, setIssuerName] = useState('')
  const [issuerDocument, setIssuerDocument] = useState('')
  const [amountInput, setAmountInput] = useState('')
  const [dueAt, setDueAt] = useState('')

  const listQuery = useQuery<InvoiceRecord[]>({
    queryKey: ['invoices', statusFilter, search],
    queryFn: async () =>
      client.listInvoices
        ? client.listInvoices({
            accountId: null,
            status: statusFilter === 'all' ? null : statusFilter,
            search: search.trim() || null,
          })
        : [],
    enabled: Boolean(client.listInvoices),
  })

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['invoices'] })

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!client.createInvoice || !defaultAccountId) throw new Error('missingAccount')
      const parsed = Number.parseFloat(amountInput.replace(',', '.'))
      const amountCents = Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) : 0
      return client.createInvoice({
        emailId: null,
        accountId: defaultAccountId,
        issuerName: issuerName.trim(),
        issuerDocument: issuerDocument.trim() || null,
        invoiceNumber: null,
        accessKey: null,
        amountCents,
        currency: 'BRL',
        issuedAt: null,
        dueAt: dueAt.trim() || null,
        status: 'pending',
        notes: null,
      })
    },
    onSuccess: () => {
      setIssuerName('')
      setIssuerDocument('')
      setAmountInput('')
      setDueAt('')
      invalidate()
    },
  })

  const statusMutation = useMutation({
    mutationFn: async (vars: { id: string; status: InvoiceStatus }) => {
      if (!client.setInvoiceStatus) throw new Error('unsupported')
      return client.setInvoiceStatus(vars.id, vars.status)
    },
    onSuccess: invalidate,
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!client.deleteInvoice) throw new Error('unsupported')
      return client.deleteInvoice(id)
    },
    onSuccess: invalidate,
  })

  const items = listQuery.data ?? []
  const pendingTotal = items
    .filter((i) => i.status === 'pending' && i.currency === 'BRL')
    .reduce((sum, i) => sum + i.amountCents, 0)

  const exportCsv = () => {
    const header = 'Emissor,CNPJ,Numero,Valor,Moeda,Vencimento,Status\n'
    const rows = items
      .map((i) =>
        [
          `"${i.issuerName.replace(/"/g, '""')}"`,
          `"${(i.issuerDocument ?? '').replace(/"/g, '""')}"`,
          `"${(i.invoiceNumber ?? '').replace(/"/g, '""')}"`,
          (i.amountCents / 100).toFixed(2),
          i.currency,
          i.dueAt ?? '',
          i.status,
        ].join(','),
      )
      .join('\n')
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'unificamail-notas-fiscais.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {(['all', 'pending', 'paid', 'archived'] as const).map((status) => (
            <Button
              key={status}
              size="sm"
              variant={statusFilter === status ? 'default' : 'outline'}
              onClick={() => setStatusFilter(status)}
            >
              {t(`mail:invoiceStatus_${status}`)}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            {t('mail:invoicePendingTotal', { total: formatAmount(pendingTotal, 'BRL') })}
          </span>
          <Button size="sm" variant="outline" disabled={items.length === 0} onClick={exportCsv}>
            {t('mail:invoiceExportCsv')}
          </Button>
        </div>
      </div>

      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={t('mail:invoiceSearchPlaceholder')}
        className="h-8 text-xs"
      />

      {defaultAccountId && (
        <div className="grid grid-cols-1 gap-2 rounded-lg border border-border/70 bg-muted/30 p-3 sm:grid-cols-5">
          <Input
            value={issuerName}
            onChange={(e) => setIssuerName(e.target.value)}
            placeholder={t('mail:invoiceIssuerPlaceholder')}
            className="h-8 text-xs sm:col-span-2"
          />
          <Input
            value={issuerDocument}
            onChange={(e) => setIssuerDocument(e.target.value)}
            placeholder="CNPJ / Doc"
            className="h-8 text-xs"
          />
          <Input
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder="0,00"
            className="h-8 text-xs"
          />
          <Button
            size="sm"
            disabled={createMutation.isPending || !issuerName.trim()}
            onClick={() => createMutation.mutate()}
          >
            {t('mail:invoiceAdd')}
          </Button>
        </div>
      )}

      {items.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">{t('mail:invoiceEmpty')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-card p-3"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{item.issuerName}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {formatAmount(item.amountCents, item.currency)}
                  {item.issuerDocument ? ` · ${item.issuerDocument}` : ''}
                  {item.invoiceNumber ? ` · #${item.invoiceNumber}` : ''}
                  {item.dueAt ? ` · ${item.dueAt}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {item.status !== 'paid' && (
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => statusMutation.mutate({ id: item.id, status: 'paid' })}
                  >
                    {t('mail:invoiceMarkPaid')}
                  </Button>
                )}
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => deleteMutation.mutate(item.id)}
                >
                  {t('mail:delete')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
