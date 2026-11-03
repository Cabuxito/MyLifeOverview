import { levelProgress, titleForLevel } from './levels'
import { useProfile } from './useProfile'

export function LevelCard() {
  const { data: profile, isPending } = useProfile()

  if (isPending) return <div className="mx-5 h-[118px] animate-pulse rounded-3xl bg-surface" />

  const xp = profile?.xp_total ?? 0
  const { level, current, needed, ratio } = levelProgress(xp)

  return (
    <section
      aria-label="Tu nivel"
      className="mx-5 overflow-hidden rounded-3xl border border-line bg-gradient-to-br from-surface to-surface-2 p-5"
    >
      <div className="flex items-end justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wider text-muted uppercase">Nivel</p>
          <p className="font-display text-4xl leading-none font-black">
            <span className="text-gradient">{level}</span>
            <span className="ml-2 align-middle text-base font-semibold text-ink">{titleForLevel(level)}</span>
          </p>
        </div>
        <p className="text-right text-sm text-muted">
          <b className="text-ink">{xp.toLocaleString('es-ES')}</b> XP
        </p>
      </div>
      <div
        className="mt-4 h-3 overflow-hidden rounded-full bg-bg"
        role="progressbar"
        aria-label="Progreso al siguiente nivel"
        aria-valuemin={0}
        aria-valuemax={needed}
        aria-valuenow={current}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-lime to-cyan shadow-glow-lime transition-[width] duration-700"
          style={{ width: `${Math.max(3, ratio * 100)}%` }}
        />
      </div>
      <p className="mt-2 text-xs text-muted">
        {current} / {needed} XP · faltan <b className="text-ink">{needed - current}</b> para el nivel {level + 1}
      </p>
    </section>
  )
}
