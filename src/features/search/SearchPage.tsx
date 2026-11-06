import { useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useDocuments } from '../documents/api'
import { useSubscriptions, useTransactions } from '../finance/api'
import { useSavingsGoals } from '../finance/savingsApi'
import { useWorkouts } from '../gym/api'
import { EXERCISE_GUIDE } from '../gym/exerciseGuide'
import { useHabits } from '../habits/api'
import { useHealthLogs } from '../health/api'
import { usePeople } from '../people/api'
import { useReminders } from '../reminders/api'
import { useTasks } from '../tasks/api'
import { bestMatch, buildIndex, PAGES, search, type SearchItem } from './searchLogic'

/** One box over everything the app already has in its cache: works instantly and offline. */
export function SearchPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const setQuery = (q: string) => setParams(q ? { q } : {}, { replace: true })

  const tasks = useTasks()
  const habits = useHabits()
  const people = usePeople()
  const documents = useDocuments()
  const goals = useSavingsGoals()
  const subscriptions = useSubscriptions()
  const transactions = useTransactions()
  const workouts = useWorkouts()
  const reminders = useReminders()
  const health = useHealthLogs()

  const index = useMemo(
    () =>
      buildIndex({
        tasks: tasks.data,
        habits: habits.data,
        people: people.data,
        documents: documents.data,
        goals: goals.data,
        subscriptions: subscriptions.data,
        transactions: transactions.data,
        workouts: workouts.data,
        reminders: reminders.data,
        healthNotes: health.data,
        guide: EXERCISE_GUIDE,
      }),
    [tasks.data, habits.data, people.data, documents.data, goals.data, subscriptions.data, transactions.data, workouts.data, reminders.data, health.data],
  )
  const groups = useMemo(() => search(index, query), [index, query])
  const loading = [tasks, habits, people, documents, transactions].some((q) => q.isPending)

  return (
    <>
      <header className="px-5 pt-6 pb-3">
        <h1 className="sr-only">Buscar</h1>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            const best = bestMatch(groups, query)
            if (best) void navigate(best.to)
          }}
          className="flex items-center gap-2"
        >
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
            enterKeyHint="search"
            aria-label="Buscar en MyLife"
            placeholder="Buscar tareas, personas, gastos…"
            className="min-w-0 flex-1 rounded-2xl border border-line bg-surface px-4 py-3 text-base placeholder:text-muted"
          />
          <button type="button" onClick={() => void navigate(-1)} className="shrink-0 px-1 text-sm font-semibold text-cyan">
            Cerrar
          </button>
        </form>
      </header>

      <div className="space-y-4 pb-4">
        {!query.trim() ? (
          <section aria-label="Ir a" className="mx-5">
            <h2 className="mb-1 text-xs font-semibold tracking-wider text-muted uppercase">Ir a</h2>
            <ResultList items={PAGES} />
            <p className="mt-3 text-xs text-muted">Busca en tareas, hábitos, personas, documentos, metas, suscripciones, movimientos del banco, entrenos, la guía de ejercicios, recordatorios y notas de salud.</p>
          </section>
        ) : groups.length === 0 ? (
          <p className="mx-5 rounded-3xl border border-line bg-surface p-5 text-center text-sm text-muted">
            {loading ? 'Cargando tus datos…' : `Nada encontrado para «${query.trim()}».`}
          </p>
        ) : (
          groups.map((g) => (
            <section key={g.kind} aria-label={g.label} className="mx-5">
              <h2 className="mb-1 text-xs font-semibold tracking-wider text-muted uppercase">{g.label}</h2>
              <ResultList items={g.items} />
              {g.more > 0 && <p className="mt-1 px-1 text-xs text-muted">y {g.more} más: escribe algo más concreto para verlos.</p>}
            </section>
          ))
        )}
      </div>
    </>
  )
}

function ResultList({ items }: { items: SearchItem[] }) {
  return (
    <ul className="divide-y divide-line rounded-3xl border border-line bg-surface px-4">
      {items.map((it) => (
        <li key={`${it.kind}:${it.id}`}>
          <Link to={it.to} className="flex items-center gap-3 py-2.5">
            <span className="w-7 shrink-0 text-center text-xl" aria-hidden="true">
              {it.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{it.title}</span>
              {it.subtitle && <span className="block truncate text-xs text-muted">{it.subtitle}</span>}
            </span>
            <span className="text-muted" aria-hidden="true">
              ›
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
