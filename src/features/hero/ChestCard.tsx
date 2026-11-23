import { HeroAvatar } from './HeroAvatar'
import { chestState, type HeroChest } from './heroLogic'

interface ChestCardProps {
  chest: HeroChest
  now: Date
  avatarCode: string
  aura: string
  opening: boolean
  /** Shards collected by the last opening, shown until the next one. */
  collected: number | null
  onOpen: () => void
  /** Push when the chest fills (heroes.chest_push). Off by default: the game stays out of the daily notifications. */
  notify: boolean
  onNotifyChange: (on: boolean) => void
}

/** Hours until `at`, rounded up, as the card says it. */
function hoursUntil(at: Date, now: Date): string {
  const hours = Math.ceil((at.getTime() - now.getTime()) / (60 * 60 * 1000))
  return hours <= 1 ? 'menos de 1 h' : `${hours} h`
}

/** The idle half of hero mode: the hunter fills a chest with shards on their own while real actions give energy. */
export function ChestCard({ chest, now, avatarCode, aura, opening, collected, onOpen, notify, onNotifyChange }: ChestCardProps) {
  const state = chestState(chest, now)

  const status = state.hunting
    ? state.stopReason === 'full'
      ? `Cazando · lleno en ${hoursUntil(state.stopsAt!, now)}`
      : `Cazando · energía para ${hoursUntil(state.stopsAt!, now)}`
    : state.full
      ? '¡Cofre lleno! Ábrelo para que siga cazando.'
      : 'Sin energía. Un hábito, una tarea o un entreno le dan 24 h de caza.'

  return (
    <section aria-label="Cofre del portal" className="system-window mx-5 rounded-3xl p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold tracking-[0.2em] text-system uppercase">Caza automática</h2>
        <span className="text-sm font-bold tabular-nums" aria-label={`${chest.shards} fragmentos`}>
          💠 {chest.shards.toLocaleString('es-ES')}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-4">
        <div className={`relative shrink-0 ${state.hunting ? '' : 'opacity-50 grayscale'}`}>
          <div className={state.hunting ? 'animate-boss-idle' : ''}>
            <HeroAvatar code={avatarCode} aura={aura} size={56} />
          </div>
          {state.hunting && (
            <span className="animate-pop-in absolute -right-1 -bottom-1 text-lg" aria-hidden="true">
              ⚔️
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg leading-tight font-bold">Cofre del portal</p>
          <p className="mt-0.5 text-sm text-muted">{status}</p>
        </div>
        <img
          key={state.full ? 'full' : 'closed'}
          src={state.full ? '/hero/chest_full.webp' : '/hero/chest.webp'}
          alt=""
          aria-hidden="true"
          width={72}
          height={72}
          className={`h-18 w-18 shrink-0 rounded-2xl bg-black ${state.full ? 'animate-pop-in shadow-glow-system' : ''}`}
        />
      </div>

      <div
        className="mt-4 h-2.5 overflow-hidden rounded-full bg-bg"
        role="progressbar"
        aria-label="Cofre"
        aria-valuemin={0}
        aria-valuemax={chest.cap_hours}
        aria-valuenow={Math.round(state.ratio * chest.cap_hours * 10) / 10}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-cyan to-system transition-[width] duration-700"
          style={{ width: `${state.ratio * 100}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs text-muted tabular-nums">
        <b className="text-ink">{state.ready}</b> 💠 listos · {chest.shards_per_hour} 💠/h · guarda hasta {chest.cap_hours} h
      </p>

      {collected !== null && (
        <p className="animate-pop-in mt-3 text-center text-sm font-semibold text-system" role="status">
          +{collected} 💠 al zurrón
        </p>
      )}

      <button
        type="button"
        disabled={opening || state.ready === 0}
        onClick={onOpen}
        className={`mt-4 w-full rounded-2xl py-3 font-semibold disabled:opacity-40 ${
          state.ready > 0 ? 'bg-system text-bg shadow-glow-system' : 'border border-system/40 text-system'
        }`}
      >
        {opening ? 'Abriendo…' : state.ready > 0 ? `Abrir cofre (+${state.ready} 💠)` : 'Cofre vacío'}
      </button>
      <p className="mt-2 text-xs text-muted">Los 💠 mejoran tu equipo. Tu nivel solo sube con lo que haces de verdad.</p>

      <div className="mt-4 flex items-center gap-3 border-t border-system/30 pt-4">
        <p className="flex-1 text-sm">
          <span className="block font-semibold">Avisarme cuando se llene</span>
          <span className="text-xs text-muted">Una notificación, nunca entre las 22:00 y las 8:00.</span>
        </p>
        <button
          type="button"
          role="switch"
          aria-checked={notify}
          aria-label="Avisarme cuando el cofre se llene"
          onClick={() => onNotifyChange(!notify)}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${notify ? 'bg-system' : 'bg-surface-2'}`}
        >
          <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-ink shadow transition-all ${notify ? 'left-[22px]' : 'left-0.5'}`} />
        </button>
      </div>
    </section>
  )
}
