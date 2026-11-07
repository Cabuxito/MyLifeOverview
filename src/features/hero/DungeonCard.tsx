import { useEffect, useRef, useState } from 'react'
import { BossArt } from './BossArt'
import {
  dungeonClaimable,
  dungeonEnemy,
  dungeonProgress,
  stageReward,
  type GameBoss,
  type HeroDungeon,
} from './heroLogic'
import type { HitFx } from './useBossHitFx'

/** Taps are sent together once the player pauses this long. */
export const ATTACK_BURST_MS = 600

interface DungeonCardProps {
  dungeon: HeroDungeon
  bosses: GameBoss[]
  /** Sends a burst of blows; rejects when the server refuses them. */
  onAttack: (taps: number) => Promise<unknown>
  claiming: boolean
  /** Shards collected by the last claim, shown until the next one. */
  claimed: number | null
  onClaim: () => void
}

/**
 * The dungeon: endless stages the hunter clears on their own while hunting and by hand with the blows real actions
 * give (public.hero_dungeon). Taps show at once and reach the server in bursts.
 */
export function DungeonCard({ dungeon, bosses, onAttack, claiming, claimed, onClaim }: DungeonCardProps) {
  // Blows tapped during this visit, and how many of them were sent. The server's taps_used tells which ones it has
  // counted, so whatever it has not counted yet is added on top of its reading, whenever that reading arrives.
  const [usedAtStart] = useState(dungeon.taps_used)
  const [tapped, setTapped] = useState(0)
  const sent = useRef(0)
  const [hit, setHit] = useState<HitFx | null>(null)
  const [failed, setFailed] = useState(false)

  const uncounted = Math.max(0, tapped - (dungeon.taps_used - usedAtStart))
  const damage = dungeon.damage + uncounted * dungeon.power
  const progress = dungeonProgress(damage)
  const tapsLeft = Math.max(0, dungeon.taps_left - uncounted)
  const claimable = dungeonClaimable(dungeon.stages_claimed, progress.cleared)
  const enemy = dungeonEnemy(progress.stage, bosses)
  const [clearedAtStart] = useState(dungeonProgress(dungeon.damage).cleared)

  useEffect(() => {
    if (tapped === sent.current) return
    const timer = setTimeout(() => {
      const burst = tapped - sent.current
      sent.current = tapped
      onAttack(burst).catch(() => {
        sent.current -= burst
        setTapped((t) => t - burst)
        setFailed(true)
      })
    }, ATTACK_BURST_MS)
    return () => clearTimeout(timer)
  }, [tapped, onAttack])

  // Leaving mid-burst still sends it
  const latest = useRef({ tapped, onAttack })
  useEffect(() => {
    latest.current = { tapped, onAttack }
  })
  useEffect(
    () => () => {
      const burst = latest.current.tapped - sent.current
      if (burst > 0) latest.current.onAttack(burst).catch(() => {})
    },
    [],
  )

  const attack = () => {
    if (tapsLeft === 0) return
    setFailed(false)
    setTapped((t) => t + 1)
    setHit((h) => ({ key: (h?.key ?? 0) + 1, damage: dungeon.power }))
  }

  const name = enemy.guardian ? `Guardián: ${enemy.boss.name}` : enemy.boss.name
  const newStages = progress.cleared - clearedAtStart

  return (
    <section aria-label="Mazmorra" className="system-window mx-5 rounded-3xl p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold tracking-[0.2em] text-system uppercase">Mazmorra</h2>
        <span className="text-xs text-muted tabular-nums">
          Zona {enemy.zone} · {enemy.step}/10
        </span>
      </div>

      <div className="mt-3 flex flex-col items-center">
        <button
          type="button"
          onClick={attack}
          disabled={tapsLeft === 0}
          aria-label={`Atacar a ${name}`}
          className={`touch-manipulation rounded-full select-none disabled:cursor-default ${enemy.guardian ? 'shadow-glow-system' : ''}`}
        >
          <BossArt code={enemy.boss.code} name="" size={enemy.guardian ? 148 : 128} defeated={false} hit={hit} />
        </button>
        <p className="font-display mt-2 text-center text-lg leading-tight font-bold">{name}</p>
        <p className="text-sm text-muted">Etapa {progress.stage}</p>
        {newStages > 0 && (
          <p key={progress.cleared} className="animate-pop-in mt-1 text-sm font-semibold text-system" role="status">
            {newStages === 1 ? '¡Etapa superada!' : `¡${newStages} etapas superadas!`}
          </p>
        )}
      </div>

      <div
        className="mt-3 h-3 overflow-hidden rounded-full bg-bg"
        role="progressbar"
        aria-label={`Etapa ${progress.stage}`}
        aria-valuemin={0}
        aria-valuemax={progress.stageHp}
        aria-valuenow={progress.stageHp - progress.stageDamage}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-flame to-violet transition-[width] duration-200"
          style={{ width: `${((progress.stageHp - progress.stageDamage) / progress.stageHp) * 100}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs text-muted tabular-nums">
        {(progress.stageHp - progress.stageDamage).toLocaleString('es-ES')} / {progress.stageHp.toLocaleString('es-ES')} PV ·
        recompensa {stageReward(progress.stage)} 💠
      </p>

      <p className="mt-3 text-center text-sm">
        {tapsLeft > 0 ? (
          <>
            <b className="tabular-nums" aria-label={`${tapsLeft} golpes`}>
              ⚔️ {tapsLeft}
            </b>{' '}
            golpes de {dungeon.power} · toca al enemigo
          </>
        ) : (
          <span className="text-muted">Sin golpes. Un hábito, una tarea o un entreno te dan 20.</span>
        )}
      </p>
      {failed && (
        <p role="alert" className="mt-2 text-center text-sm text-danger">
          No se pudieron enviar los golpes. Inténtalo de nuevo.
        </p>
      )}

      {claimed !== null && (
        <p className="animate-pop-in mt-3 text-center text-sm font-semibold text-system" role="status">
          +{claimed} 💠 de la mazmorra
        </p>
      )}

      {claimable > 0 && (
        <button
          type="button"
          // the server pays what it has counted: wait for the taps on their way
          disabled={claiming || uncounted > 0}
          onClick={onClaim}
          className="mt-4 w-full rounded-2xl bg-system py-3 font-semibold text-bg shadow-glow-system disabled:opacity-50"
        >
          {claiming
            ? 'Cobrando…'
            : `Reclamar ${progress.cleared - dungeon.stages_claimed === 1 ? '1 etapa' : `${progress.cleared - dungeon.stages_claimed} etapas`} (+${claimable} 💠)`}
        </button>
      )}

      <p className="mt-3 text-xs text-muted">
        Mientras caza, tu cazador avanza solo: {dungeon.idle_per_hour} de daño por hora. Cuando el cofre se llena deja de
        cazar, así que ábrelo para que siga.
      </p>
    </section>
  )
}
