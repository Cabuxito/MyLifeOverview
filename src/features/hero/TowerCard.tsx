import type { HeroTower } from './heroLogic'

interface TowerCardProps {
  tower: HeroTower
  /** This week's boss is down, so new hits climb the tower. */
  climbing: boolean
  bossName: string
  claiming: boolean
  /** Shards collected by the last claim, shown until the next one. */
  claimed: number | null
  onClaim: () => void
}

/** The endless tower: the damage past every weekly boss, floor by floor, never reset (public.hero_tower). */
export function TowerCard({ tower, climbing, bossName, claiming, claimed, onClaim }: TowerCardProps) {
  const floor = tower.floors_cleared + 1
  const unpaid = tower.floors_cleared - tower.floors_claimed

  return (
    <section aria-label="Torre infinita" className="system-window mx-5 rounded-3xl p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold tracking-[0.2em] text-system uppercase">Torre infinita</h2>
        <span className="text-xs text-muted">
          {tower.floors_cleared === 1 ? '1 piso superado' : `${tower.floors_cleared} pisos superados`}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-4">
        <img
          src="/hero/tower.webp"
          alt=""
          aria-hidden="true"
          width={72}
          height={72}
          className={`h-18 w-18 shrink-0 rounded-2xl bg-black object-cover ${climbing ? 'animate-portal-pulse' : 'opacity-50 grayscale'}`}
        />
        <div className="min-w-0 flex-1">
          <p className="font-display text-xl leading-tight font-bold">Piso {floor}</p>
          <p className="mt-0.5 text-sm text-muted">
            {climbing
              ? 'El jefe ha caído: cada golpe de esta semana sube la torre.'
              : `Vence a ${bossName} y tus golpes seguirán subiendo desde aquí.`}
          </p>
        </div>
      </div>

      <div
        className="mt-4 h-2.5 overflow-hidden rounded-full bg-bg"
        role="progressbar"
        aria-label={`Piso ${floor}`}
        aria-valuemin={0}
        aria-valuemax={tower.floor_hp}
        aria-valuenow={tower.floor_damage}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-violet to-flame transition-[width] duration-700"
          style={{ width: `${(tower.floor_damage / tower.floor_hp) * 100}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs text-muted tabular-nums">
        <b className="text-ink">{tower.floor_damage.toLocaleString('es-ES')}</b> / {tower.floor_hp.toLocaleString('es-ES')} PV ·
        recompensa {tower.floor_reward} 💠
      </p>

      {claimed !== null && (
        <p className="animate-pop-in mt-3 text-center text-sm font-semibold text-system" role="status">
          +{claimed} 💠 de la torre
        </p>
      )}

      {tower.claimable > 0 && (
        <button
          type="button"
          disabled={claiming}
          onClick={onClaim}
          className="mt-4 w-full rounded-2xl bg-system py-3 font-semibold text-bg shadow-glow-system disabled:opacity-50"
        >
          {claiming
            ? 'Cobrando…'
            : `🏰 Reclamar ${unpaid === 1 ? '1 piso' : `${unpaid} pisos`} (+${tower.claimable} 💠)`}
        </button>
      )}
    </section>
  )
}
