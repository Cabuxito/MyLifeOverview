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
import { HeroTodayCard } from '../hero/HeroTodayCard'
import { useProfile } from '../gamification/useProfile'
import { useRoutines, useWorkouts } from '../gym/api'
import { useHealthLogs } from '../health/api'
import { isCompleteCheckIn } from '../health/healthLogic'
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
const VISIBLE_TASKS = 3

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
  // Habit id → current streak, shown as a flame next to the habit once it's longer than a day.
  const streaks = new Map(
    scheduled
      .map((h) => [h.id, computeStreak(h, counts.get(h.id) ?? EMPTY, todayIso).current] as const)
      .filter(([, current]) => current > 1),
  )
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
        {profile?.main_goal ? (
          <p className="mx-5 -mt-2 text-sm">
            <span className="font-semibold text-cyan">🎯 Tu objetivo:</span> {profile.main_goal}
          </p>
        ) : (
          <p className="mx-5 -mt-2 text-sm text-muted italic">“{phraseOfTheDay(now)}”</p>
        )}

        <HeroTodayCard />

        <section aria-label="Resumen de hoy" className="mx-5 grid grid-cols-4 gap-2">
          <SummaryRing label="Misiones" done={habitsDone} total={scheduled.length} color="var(--color-lime)" to="/habitos" loading={loading} />
          <SummaryRing label="Encargos" done={doneToday.length} total={tasksTotal} color="var(--color-cyan)" to="/habitos?vista=tareas" loading={loading} />
          <SummaryRing label="Forja" done={trainedToday ? 1 : 0} total={gymTotal} color="var(--color-flame)" to="/gym" loading={workouts.isPending} />
          <SummaryRing label="Vitalidad" done={checkedIn ? 1 : 0} total={1} color="var(--color-pink)" to="/salud" loading={health.isPending} />
        </section>

        {!loading && (
          <>
            <section className="mx-5 rounded-3xl border border-line bg-surface p-4">
              <SectionTitle title="Misiones de hoy" to="/habitos" />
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
                    const streak = streaks.get(h.id)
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
                        {streak && (
                          <span className="flex shrink-0 items-center gap-0.5 text-sm font-bold text-flame" aria-label={`Racha de ${streak} días`}>
                            <FlameIcon className="h-4 w-4" />
                            {streak}
                          </span>
                        )}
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
              <SectionTitle title="Encargos para hoy" to="/habitos?vista=tareas" />
              {openTasks.length === 0 ? (
                <p className="py-2 text-sm text-muted">
                  {doneToday.length ? '¡Todo hecho por hoy! 🎉' : 'Nada para hoy.'}{' '}
                  <Link to="/habitos?vista=tareas" className="font-semibold text-cyan">
                    Añadir tarea
                  </Link>
                </p>
              ) : (
                <>
                  <ul className="divide-y divide-line">
                    {openTasks.slice(0, VISIBLE_TASKS).map((t) => (
                      <TaskRow key={t.id} task={t} todayIso={todayIso} showDelete={false} />
                    ))}
                  </ul>
                  {openTasks.length > VISIBLE_TASKS && (
                    <Link to="/habitos?vista=tareas" className="mt-1 block text-sm font-semibold text-cyan">
                      y {openTasks.length - VISIBLE_TASKS} más
                    </Link>
                  )}
                </>
              )}
            </section>
          </>
        )}

        <QuickCaptureCard />

        <PeopleTodayCard />
        <DocumentsTodayCard />
        <MailTodayCard />
        <MoneyTodayCard />

        <WeatherCard />
      </div>
    </>
  )
}

function SummaryRing(props: { label: string; done: number; total: number; color: string; to: string; loading: boolean }) {
  const { label, done, total, color, to, loading } = props
  return (
    <Link to={to} className="flex flex-col items-center gap-1.5 rounded-2xl border border-line bg-surface px-1 py-3 active:bg-surface-2">
      <ProgressRing value={loading || total === 0 ? 0 : done / total} size={48} stroke={5} color={color} label={label}>
        <span className="text-xs font-bold">{loading || total === 0 ? '–' : done === total ? '✓' : `${done}/${total}`}</span>
      </ProgressRing>
      <span className="text-xs font-medium">{label}</span>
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
