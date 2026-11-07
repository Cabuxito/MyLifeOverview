import type { HeroBosses } from './api'
import { BossArt } from './BossArt'
import { useMemo } from 'react'
import { useBossHitFx } from './useBossHitFx'
import { useHitReplay } from './useHitReplay'
import {
  bossImage,
  bossState,
  byCode,
  damageByStat,
  daysLeftInWeek,
  hitsSince,
  RARITY_LABEL,
  rankForTier,
  type GameCatalog,
} from './heroLogic'

interface BossCardProps {
  catalog: GameCatalog
  bosses: HeroBosses
  todayIso: string
  /** Last visit to this screen: the hits dealt since are replayed once. Null: nothing to replay (yet). */
  replaySince: string | null
  claiming: boolean
  onClaim: (encounterId: string) => void
}

/** This week's portal boss: health, who hit it, loot to claim, and how the last weeks went. */
export function BossCard({ catalog, bosses, todayIso, replaySince, claiming, onClaim }: BossCardProps) {
  const { current, encounters, hits } = bosses
  const boss = byCode(catalog.bosses, current.boss_code)
  const weakness = byCode(catalog.stats, boss.weak_stat)
  const missed = useMemo(() => (replaySince === null ? null : hitsSince(hits, replaySince)), [hits, replaySince])
  const replay = useHitReplay(missed)
  // the boss is drawn as it was before the hits not replayed yet
  const shownDamage = current.damage - replay.pending
  const state = bossState({ ...current, damage: shownDamage })
  const days = daysLeftInWeek(current.week_start, todayIso)
  const liveHit = useBossHitFx(current)
  // a live hit (dealt while on this screen) takes over from the replay
  const hit = liveHit ?? replay.fx
  // A boss beaten late on Sunday can still be claimed the next week.
  const pastClaimable = encounters.filter((e) => e.id !== current.id && bossState(e).claimable)
  const history = encounters.filter((e) => e.id !== current.id).slice(0, 6)

  return (
    <section aria-label="Portal de la semana" className="system-window mx-5 rounded-3xl p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold tracking-[0.2em] text-system uppercase">Portal de rango {rankForTier(boss.tier)}</h2>
        <span className="text-xs text-muted">botín {RARITY_LABEL[boss.loot_rarity].toLowerCase()}</span>
      </div>

      <div className="mt-3 flex items-center gap-4">
        <BossArt code={boss.code} name={boss.name} size={112} defeated={state.defeated} hit={hit} />
        <div className="min-w-0 flex-1">
          <p className="font-display text-xl leading-tight font-bold">{boss.name}</p>
          <p className="mt-0.5 text-sm">
            <span className="font-semibold text-system">
              Débil a {weakness.icon} {weakness.name} (+{boss.weak_bonus_pct}%)
            </span>
          </p>
          <p className="text-sm text-muted">
            {state.defeated
              ? '¡Derrotado!'
              : days === 1
                ? 'Último día para vencerlo'
                : `Quedan ${days} días`}
          </p>
        </div>
      </div>

      <div
        className="mt-4 h-3 overflow-hidden rounded-full bg-bg"
        role="progressbar"
        aria-label="Vida del jefe"
        aria-valuemin={0}
        aria-valuemax={current.max_hp}
        aria-valuenow={state.hpLeft}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-violet to-system transition-[width] duration-700"
          style={{ width: `${state.hpRatio * 100}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs text-muted tabular-nums">
        {state.hpLeft.toLocaleString('es-ES')} / {current.max_hp.toLocaleString('es-ES')} PV · has hecho{' '}
        <b className="text-ink">{shownDamage.toLocaleString('es-ES')}</b> de daño
      </p>

      {replay.done && missed && missed.length > 0 && (
        <p className="animate-pop-in mt-3 rounded-2xl bg-bg px-3 py-2 text-sm" role="status">
          <span className="font-semibold text-system">Mientras no estabas:</span>{' '}
          {missed.length === 1 ? '1 golpe' : `${missed.length} golpes`}, −
          {missed.reduce((sum, h) => sum + h.damage, 0).toLocaleString('es-ES')} PV
          <span className="text-muted">
            {' '}
            ·{' '}
            {damageByStat(missed)
              .map(({ stat, damage }) => `${byCode(catalog.stats, stat).icon} ${damage}`)
              .join(' · ')}
          </span>
        </p>
      )}

      {hits.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Daño por área">
          {damageByStat(hits).map(({ stat, damage }) => {
            const s = byCode(catalog.stats, stat)
            return (
              <li key={stat} className="rounded-full bg-bg px-3 py-1 text-xs">
                <span aria-hidden="true">{s.icon}</span> {s.name} <b className="tabular-nums">{damage}</b>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted">
          Cada hábito, entreno, tarea o check-in de esta semana le quita vida. ¡Empieza hoy!
        </p>
      )}

      {state.claimable && (
        <button
          type="button"
          disabled={claiming}
          onClick={() => onClaim(current.id)}
          className="mt-4 w-full rounded-2xl bg-system py-3 font-semibold text-bg shadow-glow-system disabled:opacity-50"
        >
          {claiming ? 'Abriendo el cofre…' : `🎁 Reclamar botín (+${boss.xp_reward} XP)`}
        </button>
      )}
      {state.defeated && !state.claimable && (
        <p className="mt-4 text-center text-sm text-muted">
          Botín reclamado
          {current.loot_item_code ? `: ${byCode(catalog.items, current.loot_item_code).icon} ${byCode(catalog.items, current.loot_item_code).name}` : ''}.
          Tus golpes suben ahora la torre; el próximo portal se abre el lunes.
        </p>
      )}

      {pastClaimable.map((e) => (
        <button
          key={e.id}
          type="button"
          disabled={claiming}
          onClick={() => onClaim(e.id)}
          className="mt-3 w-full rounded-2xl border border-system/60 py-2.5 text-sm font-semibold text-system disabled:opacity-50"
        >
          🎁 Botín pendiente: {byCode(catalog.bosses, e.boss_code).name}
        </button>
      ))}

      {history.length > 0 && (
        <div className="mt-4 border-t border-system/20 pt-3">
          <p className="text-xs text-muted">Semanas anteriores</p>
          <ul className="mt-1.5 flex gap-2">
            {history.map((e) => {
              const b = byCode(catalog.bosses, e.boss_code)
              const won = bossState(e).defeated
              return (
                <li
                  key={e.id}
                  className={`h-10 w-10 overflow-hidden rounded-xl ${won ? 'ring-1 ring-system' : 'opacity-35 grayscale'}`}
                  aria-label={`${b.name}: ${won ? 'derrotado' : 'escapó'}`}
                  title={b.name}
                >
                  <img src={bossImage(b.code)} alt="" width={40} height={40} className="h-full w-full object-cover" />
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}
