import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { t } from '@/i18n'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import type { EmailSecurityInspection, PhishingReason } from '@/generated/accounts'
import type { UnificaMailClient } from '@/lib/unificamail-client'

function formatReason(reason: PhishingReason): string {
  switch (reason.kind) {
    case 'linkTextDomainMismatch':
      return t('mail:phishingReasonLinkMismatch', {
        displayed: reason.displayedDomain,
        target: reason.targetDomain,
      })
    case 'punycodeDomain':
      return t('mail:phishingReasonPunycode', { domain: reason.domain })
    case 'ipAddressLink':
      return t('mail:phishingReasonIpLink', { host: reason.host })
    case 'displayNameEmailSpoofing':
      return t('mail:phishingReasonDisplaySpoofing', {
        claimed: reason.claimedDomain,
        sender: reason.senderDomain,
      })
    case 'suspiciousReplyTo':
      return t('mail:phishingReasonReplyTo', {
        from: reason.fromDomain,
        replyTo: reason.replyToDomain,
      })
  }
}

export function EmailSecurityBanner({
  client,
  emailId,
}: {
  client: UnificaMailClient
  emailId: string
}) {
  useTranslation()
  const inspect = client.inspectEmailSecurity
  const query = useQuery<EmailSecurityInspection | null>({
    queryKey: ['email-security', emailId],
    queryFn: async () => (inspect ? inspect(emailId) : null),
    enabled: Boolean(inspect && emailId),
    staleTime: 60_000,
    retry: false,
  })

  const data = query.data
  if (!data) return null
  const hasPhishing = Boolean(data.phishing && data.phishing.reasons.length > 0)
  const hasTrackers = data.trackingPixelsRemoved > 0
  if (!hasPhishing && !hasTrackers) return null

  return (
    <div className="flex flex-col gap-1.5 px-4">
      {hasPhishing && data.phishing && (
        <Alert variant="destructive" className="border-destructive/40 bg-destructive/10 py-2">
          <AlertTitle className="text-xs font-semibold">
            {data.phishing.severity === 'high'
              ? t('mail:phishingAlertTitleHigh')
              : t('mail:phishingAlertTitle')}
          </AlertTitle>
          <AlertDescription className="text-xs">
            <ul className="list-disc pl-4">
              {data.phishing.reasons.map((reason, idx) => (
                <li key={`${reason.kind}-${idx}`}>{formatReason(reason)}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      {hasTrackers && (
        <div
          role="status"
          className="inline-flex w-fit items-center gap-1.5 rounded-md border border-border/70 bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground"
          title={data.trackerDomains.join(', ')}
        >
          <span>
            {t('mail:trackingPixelsRemoved', { count: data.trackingPixelsRemoved })}
          </span>
        </div>
      )}
    </div>
  )
}
