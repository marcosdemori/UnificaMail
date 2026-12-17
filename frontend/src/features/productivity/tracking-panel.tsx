import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { t } from '@/i18n'
import type { TrackedMessageSummary } from '@/generated/accounts'
import type { UnificaMailClient } from '@/lib/unificamail-client'

export function TrackingPanel({
  client,
  accountId,
}: {
  client: UnificaMailClient
  accountId?: string | null
}) {
  useTranslation()
  const listQuery = useQuery<TrackedMessageSummary[]>({
    queryKey: ['tracked-messages', accountId ?? 'all'],
    queryFn: async () =>
      client.listTrackedMessages ? client.listTrackedMessages(accountId ?? undefined) : [],
    enabled: Boolean(client.listTrackedMessages),
  })

  const items = listQuery.data ?? []

  return (
    <div className="flex flex-col gap-3">
      <p className="rounded-lg border border-border/70 bg-muted/30 p-3 text-xs text-muted-foreground">
        {t('mail:trackingLocalFirstNotice')}
      </p>
      {items.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">{t('mail:trackingEmpty')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-card p-3"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{item.subject || t('mail:noSubject')}</p>
                <p className="truncate text-xs text-muted-foreground">{item.recipientSummary}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2 text-xs">
                <span className="rounded bg-muted px-2 py-0.5">
                  {t('mail:trackingOpens', { count: item.openCount })}
                </span>
                <span className="rounded bg-muted px-2 py-0.5">
                  {t('mail:trackingClicks', { count: item.clickCount })}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
