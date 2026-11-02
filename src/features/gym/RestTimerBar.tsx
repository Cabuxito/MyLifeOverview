import { formatClock, type useRestTimer } from './restTimer'

type Timer = ReturnType<typeof useRestTimer>

export function RestTimerBar({ timer }: { timer: Timer }) {
  if (!timer.running && !timer.justFinished) return null

  return (
    <div
      role="timer"
      aria-live={timer.justFinished ? 'assertive' : 'off'}
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-40 mx-auto max-w-lg overflow-hidden rounded-2xl border border-cyan/40 bg-surface/95 shadow-glow-cyan backdrop-blur-xl"
    >
      {timer.justFinished ? (
        <p className="animate-pop-in p-4 text-center font-semibold text-lime">¡Descanso terminado! A por la siguiente serie 💪</p>
      ) : (
        <>
          <div className="flex items-center gap-3 p-3 pl-4">
            <span className="text-xs font-semibold tracking-wider text-muted uppercase">Descanso</span>
            <span className="flex-1 font-mono text-2xl font-bold tabular-nums">{formatClock(timer.remaining)}</span>
            <button type="button" onClick={() => timer.add(15)} className="rounded-xl bg-bg px-3 py-2 text-sm font-semibold">
              +15 s
            </button>
            <button type="button" onClick={timer.stop} className="rounded-xl bg-bg px-3 py-2 text-sm font-semibold text-muted">
              Saltar
            </button>
          </div>
          <div className="h-1 bg-bg">
            <div
              className="h-full bg-cyan transition-[width] duration-300 ease-linear"
              style={{ width: `${timer.total ? (timer.remaining / timer.total) * 100 : 0}%` }}
            />
          </div>
        </>
      )}
    </div>
  )
}
