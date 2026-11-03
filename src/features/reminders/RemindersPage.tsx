import { useState } from 'react'
import { Link } from 'react-router'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { useNow } from '../../lib/useNow'
import { useDeleteReminder, useReminders, useSaveReminder, type Reminder } from './api'
import { NotificationsCard } from './NotificationsCard'
import { ReminderSheet } from './ReminderSheet'
import { describeNext, describeSchedule } from './schedule'

export function RemindersPage() {
  const reminders = useReminders()
  const save = useSaveReminder()
  const remove = useDeleteReminder()
  const now = useNow()
  const [sheet, setSheet] = useState<{ open: boolean; reminder: Reminder | null }>({ open: false, reminder: null })
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  const toggle = (r: Reminder) =>
    save.mutate({
      id: r.id,
      isNew: false,
      title: r.title,
      body: r.body,
      url: r.url,
      kind: r.kind,
      time_of_day: r.time_of_day,
      days_of_week: r.days_of_week,
      day_of_month: r.day_of_month,
      fire_at: r.fire_at,
      timezone: r.timezone,
      active: !r.active,
    })

  return (
    <>
      <header className="flex items-end justify-between gap-3 px-5 pt-6 pb-4">
        <div>
          <Link to="/perfil" className="text-xs font-semibold tracking-wider text-muted uppercase">
            ‹ Perfil
          </Link>
          <h1 className="font-display text-3xl font-bold tracking-tight">Recordatorios</h1>
        </div>
        <button
          type="button"
          onClick={() => setSheet({ open: true, reminder: null })}
          className="rounded-full bg-lime px-4 py-2 text-sm font-semibold text-bg shadow-glow-lime"
        >
          + Nuevo
        </button>
      </header>

      <div className="space-y-4">
        <NotificationsCard />

        {reminders.isPending ? (
          <ListSkeleton />
        ) : reminders.isError ? (
          <LoadError onRetry={() => void reminders.refetch()} />
        ) : reminders.data.length === 0 ? (
          <p className="mx-5 rounded-3xl border border-dashed border-line p-8 text-center text-sm text-muted">
            Crea recordatorios para el gimnasio, tu check-in, facturas… Te llegarán como notificación.
          </p>
        ) : (
          <ul className="mx-5 space-y-3">
            {reminders.data.map((r) => (
              <li key={r.id} className={`rounded-3xl border border-line bg-surface p-4 ${r.active ? '' : 'opacity-60'}`}>
                <div className="flex items-start gap-3">
                  <button type="button" onClick={() => setSheet({ open: true, reminder: r })} className="min-w-0 flex-1 text-left">
                    <span className="block truncate font-semibold">{r.title}</span>
                    <span className="block text-xs text-muted">{describeSchedule(r)}</span>
                    <span className={`mt-1 block text-xs font-semibold ${r.active ? 'text-cyan' : 'text-muted'}`}>
                      {r.active ? describeNext(r.next_fire_at ? new Date(r.next_fire_at) : null, now) : 'En pausa'}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={r.active}
                    aria-label={`${r.active ? 'Pausar' : 'Activar'} «${r.title}»`}
                    onClick={() => toggle(r)}
                    className={`relative mt-1 h-7 w-12 shrink-0 rounded-full transition-colors ${r.active ? 'bg-lime' : 'bg-surface-2'}`}
                  >
                    <span
                      className={`absolute top-0.5 h-6 w-6 rounded-full bg-ink shadow transition-all ${r.active ? 'left-[22px]' : 'left-0.5'}`}
                    />
                  </button>
                </div>
                <div className="mt-2 text-right">
                  <button
                    type="button"
                    onClick={() => {
                      if (confirmDelete !== r.id) return setConfirmDelete(r.id)
                      remove.mutate({ id: r.id })
                      setConfirmDelete(null)
                    }}
                    className="text-xs font-medium text-danger"
                  >
                    {confirmDelete === r.id ? 'Toca otra vez para borrar' : 'Borrar'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ReminderSheet open={sheet.open} reminder={sheet.reminder} onClose={() => setSheet((s) => ({ ...s, open: false }))} />
    </>
  )
}
