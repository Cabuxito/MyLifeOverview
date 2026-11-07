import { Link, useSearchParams } from 'react-router'
import { EXERCISE_GUIDE } from './exerciseGuide'
import { ExerciseHowTo, LevelBadge } from './ExerciseHowTo'

export function GuidePage() {
  const [params, setParams] = useSearchParams()
  const group = EXERCISE_GUIDE.find((g) => g.key === params.get('grupo')) ?? EXERCISE_GUIDE[0]

  return (
    <>
      <header className="px-5 pt-6 pb-4">
        <Link to="/gym" className="text-xs font-semibold tracking-wider text-muted uppercase">
          ‹ Gimnasio
        </Link>
        <h1 className="font-display text-3xl font-bold tracking-tight">Guía de ejercicios</h1>
      </header>

      <div className="space-y-4">
        <nav aria-label="Grupo muscular" className="flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
          {EXERCISE_GUIDE.map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => setParams({ grupo: g.key }, { replace: true })}
              aria-pressed={g.key === group.key}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${
                g.key === group.key ? 'bg-ink text-bg' : 'border border-line text-muted'
              }`}
            >
              {g.label}
            </button>
          ))}
        </nav>

        <p className="mx-5 text-sm text-muted">{group.intro}</p>

        <ol className="mx-5 space-y-3" aria-label={`Mejores ejercicios de ${group.label.toLowerCase()}`}>
          {group.exercises.map((ex, i) => (
            <li key={ex.name} className="rounded-3xl border border-line bg-surface">
              <details className="group" open={i === 0}>
                <summary className="flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-bg font-display text-lg font-black text-lime">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{ex.name}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <LevelBadge level={ex.level} />
                      {ex.scheme}
                    </span>
                  </span>
                  <span className="text-muted transition-transform group-open:rotate-90" aria-hidden="true">
                    ›
                  </span>
                </summary>
                <div className="px-4 pb-4">
                  <ExerciseHowTo exercise={ex} />
                </div>
              </details>
            </li>
          ))}
        </ol>

        <p className="mx-5 pb-4 text-xs text-muted">
          Calienta antes de las series pesadas y elige un peso con el que te queden 1–3 repeticiones en reserva. Si algo
          duele (no la fatiga muscular, sino dolor articular), para y ajusta la técnica o el ejercicio.
        </p>
      </div>
    </>
  )
}
