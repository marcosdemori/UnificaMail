import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { t } from '@/i18n'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { AnnotationPriority, EmailAiAnnotation } from '@/generated/accounts'
import type { UnificaMailClient } from '@/lib/unificamail-client'

export function EmailAnnotationBar({
  client,
  emailId,
  accountId,
}: {
  client: UnificaMailClient
  emailId: string
  accountId: string
}) {
  useTranslation()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [note, setNote] = useState('')
  const [priority, setPriority] = useState<AnnotationPriority>('normal')
  const [invoiceFeedback, setInvoiceFeedback] = useState<string | null>(null)

  const query = useQuery<EmailAiAnnotation | null>({
    queryKey: ['email-annotation', emailId],
    queryFn: async () => (client.getEmailAnnotation ? client.getEmailAnnotation(emailId) : null),
    enabled: Boolean(client.getEmailAnnotation && emailId),
    staleTime: 30_000,
  })

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!client.saveEmailAnnotation) throw new Error('unsupported')
      return client.saveEmailAnnotation({
        emailId,
        priority,
        summaryNote: note.trim(),
        categoryLabel: null,
        suggestedTags: [],
        modelId: 'local-triage',
      })
    },
    onSuccess: () => {
      setEditing(false)
      void queryClient.invalidateQueries({ queryKey: ['email-annotation', emailId] })
    },
  })

  const followUpMutation = useMutation({
    mutationFn: async () => {
      if (!client.upsertFollowUp) throw new Error('unsupported')
      return client.upsertFollowUp({
        emailId,
        kind: 'followUp',
        remindAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        note: null,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['follow-ups'] })
    },
  })

  const extractInvoiceMutation = useMutation({
    mutationFn: async () => {
      if (!client.extractEmailInvoice || !client.createInvoice) return null
      const candidate = await client.extractEmailInvoice(emailId)
      if (!candidate) return null
      return client.createInvoice({
        emailId,
        accountId,
        issuerName: candidate.issuerName,
        issuerDocument: candidate.issuerDocument,
        invoiceNumber: candidate.invoiceNumber,
        accessKey: candidate.accessKey,
        amountCents: candidate.amountCents,
        currency: candidate.currency,
        issuedAt: null,
        dueAt: candidate.dueAt,
        status: 'pending',
        notes: null,
      })
    },
    onSuccess: (created) => {
      if (created) {
        setInvoiceFeedback(t('mail:invoiceExtractedSaved'))
        void queryClient.invalidateQueries({ queryKey: ['invoices'] })
      } else {
        setInvoiceFeedback(t('mail:invoiceNotDetected'))
      }
    },
  })

  const annotation = query.data

  return (
    <div className="flex flex-col gap-1.5 px-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          size="xs"
          variant="outline"
          onClick={() => {
            setNote(annotation?.summaryNote ?? '')
            setPriority(annotation?.priority ?? 'normal')
            setEditing((v) => !v)
          }}
        >
          {annotation ? t('mail:annotationEdit') : t('mail:annotationAdd')}
        </Button>
        <Button
          size="xs"
          variant="outline"
          disabled={followUpMutation.isPending}
          onClick={() => followUpMutation.mutate()}
        >
          {followUpMutation.isSuccess ? t('mail:followUpAdded') : t('mail:followUpQuickAction')}
        </Button>
        <Button
          size="xs"
          variant="outline"
          disabled={extractInvoiceMutation.isPending}
          onClick={() => extractInvoiceMutation.mutate()}
        >
          {t('mail:invoiceExtractAction')}
        </Button>
        {invoiceFeedback && <span className="text-xs text-muted-foreground">{invoiceFeedback}</span>}
      </div>

      {annotation && !editing && (
        <div className="flex items-center gap-2 rounded-md border border-border/60 bg-muted/35 px-2.5 py-1.5 text-xs">
          <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-primary">
            {annotation.priority}
          </span>
          <span className="text-foreground/90">{annotation.summaryNote}</span>
        </div>
      )}

      {editing && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-border/70 bg-muted/30 p-2">
          <select
            aria-label={t('mail:annotationPriority')}
            value={priority}
            onChange={(e) => setPriority(e.target.value as AnnotationPriority)}
            className="h-7 rounded border border-input bg-background px-2 text-xs"
          >
            <option value="low">{t('mail:priorityLow')}</option>
            <option value="normal">{t('mail:priorityNormal')}</option>
            <option value="high">{t('mail:priorityHigh')}</option>
            <option value="urgent">{t('mail:priorityUrgent')}</option>
          </select>
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('mail:annotationPlaceholder')}
            className="h-7 min-w-[180px] flex-1 text-xs"
          />
          <Button
            size="xs"
            disabled={saveMutation.isPending || !note.trim()}
            onClick={() => saveMutation.mutate()}
          >
            {t('mail:save')}
          </Button>
        </div>
      )}
    </div>
  )
}
