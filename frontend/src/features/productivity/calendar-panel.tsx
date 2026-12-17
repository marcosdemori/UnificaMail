import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { t } from '@/i18n'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { CalendarEventRecord, CalendarRsvpStatus } from '@/generated/accounts'
import type { UnificaMailClient } from '@/lib/unificamail-client'

export function CalendarPanel({
  client,
  defaultAccountId,
}: {
  client: UnificaMailClient
  defaultAccountId?: string | null
}) {
  useTranslation()
  const queryClient = useQueryClient()
  const [title, setTitle] = useState('')
  const [startsAt, setStartsAt] = useState('')
  const [location, setLocation] = useState('')

  const listQuery = useQuery<CalendarEventRecord[]>({
    queryKey: ['calendar-events'],
    queryFn: async () =>
      client.listCalendarEvents
        ? client.listCalendarEvents({ accountId: null, from: null, to: null })
        : [],
    enabled: Boolean(client.listCalendarEvents),
  })

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['calendar-events'] })

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!client.upsertCalendarEvent || !defaultAccountId) throw new Error('missingAccount')
      return client.upsertCalendarEvent({
        id: null,
        accountId: defaultAccountId,
        emailId: null,
        uid: null,
        title: title.trim(),
        description: null,
        location: location.trim() || null,
        startsAt: startsAt || new Date().toISOString(),
        endsAt: null,
        allDay: false,
        rsvpStatus: 'accepted',
        organizer: null,
      })
    },
    onSuccess: () => {
      setTitle('')
      setStartsAt('')
      setLocation('')
      invalidate()
    },
  })

  const rsvpMutation = useMutation({
    mutationFn: async (vars: { event: CalendarEventRecord; rsvpStatus: CalendarRsvpStatus }) => {
      if (!client.upsertCalendarEvent) throw new Error('unsupported')
      return client.upsertCalendarEvent({
        id: vars.event.id,
        accountId: vars.event.accountId,
        emailId: vars.event.emailId,
        uid: vars.event.uid,
        title: vars.event.title,
        description: vars.event.description,
        location: vars.event.location,
        startsAt: vars.event.startsAt,
        endsAt: vars.event.endsAt,
        allDay: vars.event.allDay,
        rsvpStatus: vars.rsvpStatus,
        organizer: vars.event.organizer,
      })
    },
    onSuccess: invalidate,
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!client.deleteCalendarEvent) throw new Error('unsupported')
      return client.deleteCalendarEvent(id)
    },
    onSuccess: invalidate,
  })

  const items = listQuery.data ?? []

  return (
    <div className="flex flex-col gap-3">
      {defaultAccountId && (
        <div className="grid grid-cols-1 gap-2 rounded-lg border border-border/70 bg-muted/30 p-3 sm:grid-cols-4">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('mail:calendarTitlePlaceholder')}
            className="h-8 text-xs sm:col-span-2"
          />
          <Input
            type="datetime-local"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
            className="h-8 text-xs"
          />
          <Button
            size="sm"
            disabled={createMutation.isPending || !title.trim()}
            onClick={() => createMutation.mutate()}
          >
            {t('mail:calendarAddEvent')}
          </Button>
          <Input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder={t('mail:calendarLocationPlaceholder')}
            className="h-8 text-xs sm:col-span-4"
          />
        </div>
      )}

      {items.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">{t('mail:calendarEmpty')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((ev) => (
            <li
              key={ev.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-card p-3"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{ev.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {new Date(ev.startsAt).toLocaleString()}
                  {ev.location ? ` · ${ev.location}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {(['accepted', 'tentative', 'declined'] as const).map((status) => (
                  <Button
                    key={status}
                    size="xs"
                    variant={ev.rsvpStatus === status ? 'default' : 'outline'}
                    onClick={() => rsvpMutation.mutate({ event: ev, rsvpStatus: status })}
                  >
                    {t(`mail:calendarRsvp_${status}`)}
                  </Button>
                ))}
                <Button size="xs" variant="ghost" onClick={() => deleteMutation.mutate(ev.id)}>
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
