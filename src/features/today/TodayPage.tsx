import { format, isSameDay } from 'date-fns'
import { es } from 'date-fns/locale'
import { Link } from 'react-router'
import { useAuth } from '../../app/auth'
import { FlameIcon, SearchIcon } from '../../components/icons'
import { PageHeader } from '../../components/PageHeader'
import { ProgressRing } from '../../components/ProgressRing'
import { isoWeekday, toISODate } from '../../lib/dates'
import { greetingFor, nameFromEmail } from '../../lib/greeting'
import { useNow } from '../../lib/useNow'
import { QuickCaptureCard } from '../capture/QuickCaptureCard'
import { DocumentsTodayCard } from '../documents/DocumentsTodayCard'
import { MoneyTodayCard } from '../finance/MoneyTodayCard'
import { PeopleTodayCard } from '../people/PeopleTodayCard'
import { MailTodayCard } from '../mail/MailTodayCard'
import { LevelCard } from '../gamification/LevelCard'
import { HeroTodayCard } from '../hero/HeroTodayCard'
import { useProfile } from '../gamification/useProfile'
import { useRoutines, useWorkouts } from '../gym/api'
import { useHealthLogs } from '../health/api'
import { isCompleteCheckIn } from '../health/healthLogic'
import { StepsCard } from '../health/StepsCard'
import { countsByHabit, useHabitLogs, useHabits } from '../habits/api'
import { habitColor } from '../habits/colors'
import { HabitCheckButton } from '../habits/HabitCheckButton'
import { computeStreak, isDoneOn, isScheduledOn } from '../habits/habitLogic'
import { useSetHabitDay } from '../habits/useHabitActions'
import { useTasks } from '../tasks/api'
import { todaysTasks } from '../tasks/taskLogic'
import { TaskRow } from '../tasks/TaskRow'
import { WeatherCard } from '../weather/WeatherCard'
import { phraseOfTheDay } from './motivation'

const EMPTY = new Map<string, number>()

export function TodayPage() {
  const { session } = useAuth()
  const { data: profile } = useProfile()
  const now = useNow()
  const todayIso = toISODate(now)
  const name = profile?.display_name || nameFromEmail(session?.user.email)
  const date = format(now, "EEEE d 'de' MMMM", { locale: es })

  const habits = useHabits()
  const logs = useHabitLogs()
  const tasks = useTasks()
  const workouts = useWorkouts()
  const routines = useRoutines()
  const health = useHealthLogs()
  const setDay = useSetHabitDay()

  const counts = countsByHabit(logs.data)
  const scheduled = (habits.data ?? []).filter((h) => isScheduledOn(h, todayIso))
  const habitsDone = scheduled.filter((h) => isDoneOn(h, counts.get(h.id) ?? EMPTY, todayIso)).length
  const { open: openTasks, doneToday } = todaysTasks(tasks.data ?? [], todayIso)
  const tasksTotal = openTasks.length + doneToday.length
  const streaks = (habits.data ?? [])
    .map((h) => ({ habit: h, current: computeStreak(h, counts.get(h.id) ?? EMPTY, todayIso).current }))
    .filter((s) => s.current > 1)
    .sort((a, b) => b.current - a.current)
    .slice(0, 3)
  const trainedToday = (workouts.data ?? []).some((w) => w.ended_at && isSameDay(new Date(w.started_at), now))
  const gymPlanned = (routines.data ?? []).some((r) => r.days_of_week.includes(isoWeekday(now)))
  const gymTotal = trainedToday || gymPlanned ? 1 : 0
  const checkedIn = isCompleteCheckIn(health.data?.find((l) => l.date === todayIso))
  const loading = habits.isPending || logs.isPending || tasks.isPending

  return (
    <>
      <PageHeader
        eyebrow={date}
        title={name ? `${greetingFor(now)}, ${name}` : greetingFor(now)}
        action={
          <Link to="/buscar" aria-label="Buscar" className="mb-1 rounded-full border border-line bg-surface p-2.5 text-muted active:bg-surface-2">
            <SearchIcon className="h-5 w-5" />
          </Link>
        }
      />

      <div className="space-y-4">
        <p className="mx-5 -mt-2 text-sm text-muted italic">“{phraseOfTheDay(now)}”</p>

        {profile?.main_goal && (
          <p className="mx-5 rounded-2xl border border-cyan/30 bg-cyan/5 px-4 py-3 text-sm">
            <span className="font-semibold text-cyan">Tu objetivo:</span> {profile.main_goal}
          </p>
        )}

        <LevelCard />
        <HeroTodayCard />

        <QuickCaptureCard />

        <WeatherCard />

        <section aria-label="Resumen de hoy" className="mx-5 grid grid-cols-2 gap-3">
          <SummaryRing
            label="Misiones"
            done={habitsDone}
            total={scheduled.length}
            color="var(--color-lime)"
            to="/habitos"
            loading={loading}
          />
          <SummaryRing
            label="Encargos"
            done={doneToday.length}
            total={tasksTotal}
            color="var(--color-cyan)"
            to="/habitos?vista=tareas"
            loading={loading}
          />
          <SummaryRing
            label="Forja"
            done={trainedToday ? 1 : 0}
            total={gymTotal}
            color="var(--color-flame)"
            to="/gym"
            loading={workouts.isPending}
            emptyLabel="Día de descanso"
          />
          <SummaryRing
            label="Vitalidad"
            done={checkedIn ? 1 : 0}
            total={1}
            color="var(--color-pink)"
            to="/salud"
            loading={health.isPending}
            pendingLabel="Haz tu check-in"
          />
        </section>

        <Link
          to="/resumen"
          className="mx-5 flex items-center gap-3 rounded-3xl border border-line bg-surface px-4 py-3 active:bg-surface-2"
        >
          <span className="text-2xl" aria-hidden="true">📊</span>
          <span className="flex-1">
            <span className="block font-semibold">Tu semana</span>
            <span className="text-xs text-muted">Hábitos, entrenos, sueño, gasto y XP de un vistazo</span>
          </span>
          <span className="text-muted" aria-hidden="true">›</span>
        </Link>

        <PeopleTodayCard />
        <DocumentsTodayCard />

        <StepsCard />
        <MoneyTodayCard />
        <MailTodayCard />

        {!loading && (
          <>
            <section className="mx-5 rounded-3xl border border-line bg-surface p-4">
              <SectionTitle title="Hábitos de hoy" to="/habitos" />
              {scheduled.length === 0 ? (
                <p className="py-2 text-sm text-muted">
                  {habits.data?.length ? 'Hoy no toca ningún hábito. ¡Día libre!' : 'Aún no tienes hábitos. '}
                  {!habits.data?.length && (
                    <Link to="/habitos" className="font-semibold text-cyan">
                      Crea el primero
                    </Link>
                  )}
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {scheduled.map((h) => {
                    const c = counts.get(h.id) ?? EMPTY
                    return (
                      <li key={h.id} className="flex items-center gap-3 py-2.5">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg"
                          style={{ background: `color-mix(in srgb, ${habitColor(h.color)} 16%, transparent)` }}
                          aria-hidden="true"
                        >
                          {h.icon}
                        </span>
                        <span className="min-w-0 flex-1 truncate">{h.name}</span>
                        <HabitCheckButton
                          habit={h}
                          count={c.get(todayIso) ?? 0}
                          size={36}
                          onChange={(next) => setDay(h, c, todayIso, next)}
                        />
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>

            <section className="mx-5 rounded-3xl border border-line bg-surface p-4">
              <SectionTitle title="Tareas para hoy" to="/habitos?vista=tareas" />
              {openTasks.length === 0 ? (
                <p className="py-2 text-sm text-muted">
                  {doneToday.length ? '¡Todo hecho por hoy! 🎉' : 'Nada para hoy.'}{' '}
                  <Link to="/habitos?vista=tareas" className="font-semibold text-cyan">
                    Añadir tarea
                  </Link>
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {openTasks.slice(0, 6).map((t) => (
                    <TaskRow key={t.id} task={t} todayIso={todayIso} showDelete={false} />
                  ))}
                </ul>
              )}
            </section>

            {streaks.length > 0 && (
              <section className="mx-5 rounded-3xl border border-line bg-surface p-4">
                <SectionTitle title="Rachas activas" />
                <ul className="mt-1 space-y-2">
                  {streaks.map(({ habit, current }) => (
                    <li key={habit.id} className="flex items-center gap-3">
                      <span aria-hidden="true">{habit.icon}</span>
                      <span className="flex-1 truncate">{habit.name}</span>
                      <span className="flex items-center gap-1 font-bold text-flame">
                        <FlameIcon className="h-4 w-4" />
                        {current} días
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </>
  )
}

function SummaryRing(props: {
  label: string
  done: number
  total: number
  color: string
  to: string
  loading: boolean
  emptyLabel?: string
  pendingLabel?: string
}) {
  const { label, done, total, color, to, loading, emptyLabel = 'Nada hoy', pendingLabel } = props
  return (
    <Link to={to} className="flex items-center gap-3 rounded-3xl border border-line bg-surface p-3 active:bg-surface-2">
      <ProgressRing value={loading || total === 0 ? 0 : done / total} size={56} stroke={6} color={color} label={label}>
        <span className="text-sm font-bold">{loading ? '–' : `${done}/${total}`}</span>
      </ProgressRing>
      <span>
        <span className="block font-semibold">{label}</span>
        <span className="text-xs text-muted">
          {loading ? 'Cargando…' : total === 0 ? emptyLabel : done === total ? '¡Completo!' : (pendingLabel ?? `${total - done} pendientes`)}
        </span>
      </span>
    </Link>
  )
}

function SectionTitle({ title, to }: { title: string; to?: string }) {
  return (
    <div className="mb-1 flex items-center justify-between">
      <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">{title}</h2>
      {to && (
        <Link to={to} className="text-xs font-semibold text-cyan">
          Ver todo
        </Link>
      )}
    </div>
  )
}
