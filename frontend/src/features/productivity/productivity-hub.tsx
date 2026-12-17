import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { t } from '@/i18n'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { TitleBarActions } from '@/features/window-chrome/title-bar'
import type { UnificaMailClient } from '@/lib/unificamail-client'
import { CalendarPanel } from './calendar-panel'
import { FollowUpsPanel } from './follow-ups-panel'
import { InvoicesPanel } from './invoices-panel'
import { TrackingPanel } from './tracking-panel'

export type ProductivityTab = 'followUps' | 'invoices' | 'calendar' | 'tracking'

export function ProductivityHubDialog({
  client,
  open,
  onOpenChange,
  initialTab = 'followUps',
  defaultAccountId,
  activeEmailId,
  onOpenEmail,
}: {
  client: UnificaMailClient
  open: boolean
  onOpenChange: (open: boolean) => void
  initialTab?: ProductivityTab
  defaultAccountId?: string | null
  activeEmailId?: string | null
  onOpenEmail?: (emailId: string) => void
}) {
  useTranslation()
  const [tab, setTab] = useState<ProductivityTab>(initialTab)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[82vh] max-w-3xl overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>{t('mail:productivityHubTitle')}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-wrap gap-1.5 border-b border-border/70 pb-2">
          {(['followUps', 'invoices', 'calendar', 'tracking'] as const).map((item) => (
            <Button
              key={item}
              size="sm"
              variant={tab === item ? 'default' : 'ghost'}
              onClick={() => setTab(item)}
            >
              {t(`mail:productivityTab_${item}`)}
            </Button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pt-2">
          {tab === 'followUps' && (
            <FollowUpsPanel
              client={client}
              activeEmailId={activeEmailId}
              onOpenEmail={(id) => {
                onOpenEmail?.(id)
                onOpenChange(false)
              }}
            />
          )}
          {tab === 'invoices' && (
            <InvoicesPanel client={client} defaultAccountId={defaultAccountId} />
          )}
          {tab === 'calendar' && (
            <CalendarPanel client={client} defaultAccountId={defaultAccountId} />
          )}
          {tab === 'tracking' && (
            <TrackingPanel client={client} accountId={defaultAccountId} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function ProductivityTitleButton({
  client,
  defaultAccountId,
  activeEmailId,
}: {
  client: UnificaMailClient
  defaultAccountId?: string | null
  activeEmailId?: string | null
}) {
  useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <>
      <TitleBarActions side="trailing">
        <Button
          size="xs"
          variant="ghost"
          onClick={() => setOpen(true)}
          aria-label={t('mail:productivityHubTitle')}
        >
          {t('mail:productivityHubShort')}
        </Button>
      </TitleBarActions>
      {open && (
        <ProductivityHubDialog
          client={client}
          open={open}
          onOpenChange={setOpen}
          defaultAccountId={defaultAccountId}
          activeEmailId={activeEmailId}
        />
      )}
    </>
  )
}
