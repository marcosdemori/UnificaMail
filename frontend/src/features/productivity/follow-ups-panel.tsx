import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { t } from '@/i18n'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { FollowUpItem, FollowUpKind } from '@/generated/accounts'
import type { UnificaMailClient } from '@/lib/unificamail-client'

function plusHoursIso(hours: number): string {
  return new Date(Date.now() + hours * 3600 * 1000).toISOString()
}

export function FollowUpsPanel({
  client,
  activeEmailId,
  onOpenEmail,
}: {
  client: UnificaMailClient
  activeEmailId?: string | null
  onOpenEmail?: (emailId: string) => void
}) {
  useTranslation()
  const queryClient = useQueryClient()
  const [filterKind, setFilterKind] = useState<'all' | FollowUpKind>('all')
  const [showCompleted, setShowCompleted] = useState(false)
  const [note, setNote] = useState('')

  const listQuery = useQuery<FollowUpItem[]>({
    queryKey: ['follow-ups', filterKind, showCompleted],
    queryFn: async () =>
      client.listFollowUps
        ? client.listFollowUps({
            accountId: null,
            kind: filterKind === 'all' ? null : filterKind,
            includeCompleted: showCompleted,
          })
        : [],
    enabled: Boolean(client.listFollowUps),
  })

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['follow-ups'] })

  const createMutation = useMutation({
    mutationFn: async (vars: { emailId: string; kind: FollowUpKind; remindAt: string | null; note: string | null }) => {
      if (!client.upsertFollowUp) throw new Error('unsupported')
      return client.upsertFollowUp(vars)
    },
    onSuccess: () => {
      setNote('')
      invalidate()
    },
  })

  const statusMutation = useMutation({
    mutationFn: async (vars: { id: string; status: 'completed' | 'cancelled' }) => {
      if (!client.setFollowUpStatus) throw new Error('unsupported')
      return client.setFollowUpStatus(vars.id, vars.status)
    },
    onSuccess: invalidate,
  })

  const items = listQuery.data ?? []

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {(['all', 'followUp', 'replyReminder'] as const).map((kind) => (
            <Button
              key={kind}
              size="sm"
              variant={filterKind === kind ? 'default' : 'outline'}
              onClick={() => setFilterKind(kind)}
            >
              {kind === 'all'
                ? t('mail:followUpFilterAll')
                : kind === 'followUp'
                  ? t('mail:followUpKindFollowUp')
                  : t('mail:followUpKindReplyReminder')}
            </Button>
          ))}
        </div>
        <Button size="sm" variant="ghost" onClick={() => setShowCompleted((v) => !v)}>
          {showCompleted ? t('mail:followUpHideCompleted') : t('mail:followUpShowCompleted')}
        </Button>
      </div>

      {activeEmailId && (
        <div className="flex flex-col gap-2 rounded-lg border border-border/70 bg-muted/30 p-3">
          <p className="text-xs font-medium text-muted-foreground">{t('mail:followUpQuickAdd')}</p>
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('mail:followUpNotePlaceholder')}
            className="h-8 text-xs"
          />
          <div className="flex flex-wrap gap-1.5">
            <Button
              size="sm"
              variant="secondary"
              disabled={createMutation.isPending}
              onClick={() =>
                createMutation.mutate({
                  emailId: activeEmailId,
                  kind: 'followUp',
                  remindAt: plusHoursIso(24),
                  note: note.trim() || null,
                })
              }
            >
              {t('mail:followUpIn1Day')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={createMutation.isPending}
              onClick={() =>
                createMutation.mutate({
                  emailId: activeEmailId,
                  kind: 'replyReminder',
                  remindAt: plusHoursIso(72),
                  note: note.trim() || null,
                })
              }
            >
              {t('mail:replyReminderIn3Days')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={createMutation.isPending}
              onClick={() =>
                createMutation.mutate({
                  emailId: activeEmailId,
                  kind: 'replyReminder',
                  remindAt: plusHoursIso(168),
                  note: note.trim() || null,
                })
              }
            >
              {t('mail:replyReminderIn7Days')}
            </Button>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">{t('mail:followUpEmpty')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-start justify-between gap-3 rounded-lg border border-border/70 bg-card p-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
                    {item.kind === 'followUp'
                      ? t('mail:followUpKindFollowUp')
                      : t('mail:followUpKindReplyReminder')}
                  </span>
                  {item.status === 'due' && (
                    <span className="rounded bg-destructive/15 px-1.5 py-0.5 text-[10px] font-semibold text-destructive">
                      {t('mail:followUpDueBadge')}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenEmail?.(item.emailId)}
                  className="mt-1 block truncate text-left text-sm font-medium hover:underline"
                >
                  {item.subject || t('mail:noSubject')}
                </button>
                <p className="truncate text-xs text-muted-foreground">
                  {item.fromName || item.fromAddress}
                  {item.remindAt ? ` · ${new Date(item.remindAt).toLocaleString()}` : ''}
                </p>
                {item.note && <p className="mt-1 text-xs text-foreground/80">{item.note}</p>}
              </div>
              {item.status !== 'completed' && item.status !== 'cancelled' && (
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => statusMutation.mutate({ id: item.id, status: 'completed' })}
                  >
                    {t('mail:followUpMarkDone')}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
