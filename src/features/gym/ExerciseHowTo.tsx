import type { GuideExercise, GuideLevel } from './exerciseGuide'

const LEVEL_STYLE: Record<GuideLevel, string> = {
  Principiante: 'bg-lime/15 text-lime',
  Intermedio: 'bg-cyan/15 text-cyan',
  Avanzado: 'bg-flame/15 text-flame',
}

export function LevelBadge({ level }: { level: GuideLevel }) {
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${LEVEL_STYLE[level]}`}>{level}</span>
}

/** Why, step by step and common mistakes for one exercise. */
export function ExerciseHowTo({ exercise }: { exercise: GuideExercise }) {
  return (
    <div className="space-y-3 text-sm">
      <p className="text-muted">{exercise.why}</p>
      <dl className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-bg p-3">
          <dt className="text-[11px] font-semibold tracking-wider text-muted uppercase">Series × reps</dt>
          <dd className="mt-0.5 font-semibold">{exercise.scheme}</dd>
        </div>
        <div className="rounded-2xl bg-bg p-3">
          <dt className="text-[11px] font-semibold tracking-wider text-muted uppercase">Material</dt>
          <dd className="mt-0.5 font-semibold">{exercise.equipment}</dd>
        </div>
      </dl>
      <div>
        <h4 className="text-xs font-semibold tracking-wider text-muted uppercase">Cómo se hace</h4>
        <ol className="mt-2 space-y-2">
          {exercise.steps.map((step, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cyan/15 text-xs font-bold text-cyan">
                {i + 1}
              </span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>
      </div>
      <div>
        <h4 className="text-xs font-semibold tracking-wider text-muted uppercase">Consejos</h4>
        <ul className="mt-2 space-y-1.5">
          {exercise.tips.map((tip, i) => (
            <li key={i} className="flex gap-2">
              <span className="text-flame" aria-hidden="true">
                !
              </span>
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
