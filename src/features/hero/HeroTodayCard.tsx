import { Link } from 'react-router'
import { toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { useGameCatalog, useHero, useHeroBosses } from './api'
import { BossArt } from './BossArt'
import { HeroAvatar } from './HeroAvatar'
import { bossState, byCode, daysLeftInWeek, rankForTier } from './heroLogic'

/** On «Hoy»: the week's portal boss and its health, so every check-off visibly lands a hit. Invites to awaken first. */
export function HeroTodayCard() {
  const todayIso = toISODate(useNow())
  const catalog = useGameCatalog()
  const hero = useHero()
  const bosses = useHeroBosses(Boolean(hero.data))

  if (!hero.isSuccess || !catalog.data) return null

  if (!hero.data) {
    return (
      <Link to="/cazador" className="system-window mx-5 flex items-center gap-3 rounded-3xl p-4">
        <img src="/hero/gate.webp" alt="" width={48} height={64} className="h-16 w-12 rounded-xl object-cover" />
        <span className="flex-1">
          <span className="block text-xs font-bold tracking-[0.2em] text-system uppercase">[ Sistema ]</span>
          <span className="block font-semibold">Se ha abierto un portal</span>
          <span className="text-sm text-muted">Despierta como cazador: tus hábitos y entrenos se convierten en golpes.</span>
        </span>
        <span className="text-system" aria-hidden="true">
          ›
        </span>
      </Link>
    )
  }

  if (!bosses.data) return null
  const { current } = bosses.data
  const boss = byCode(catalog.data.bosses, current.boss_code)
  const avatar = byCode(catalog.data.cosmetics, hero.data.avatar_code)
  const aura = byCode(catalog.data.cosmetics, hero.data.aura_code)
  const weakness = byCode(catalog.data.stats, boss.weak_stat)
  const state = bossState(current)
  const days = daysLeftInWeek(current.week_start, todayIso)

  return (
    <Link to="/cazador" aria-label={`Portal de rango ${rankForTier(boss.tier)}: ${boss.name}`} className="system-window mx-5 block rounded-3xl p-4">
      <div className="flex items-center gap-3">
        <HeroAvatar emoji={avatar.value} aura={aura.value} size={44} />
        <span className="text-xs font-black text-system" aria-hidden="true">
          VS
        </span>
        <BossArt code={boss.code} name="" size={56} defeated={state.defeated} />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold tracking-[0.2em] text-system uppercase">Portal de rango {rankForTier(boss.tier)}</p>
          <p className="truncate font-semibold">{boss.name}</p>
          <p className="text-xs text-muted">
            {state.claimable
              ? '¡Despejado! Reclama tu botín 🎁'
              : state.defeated
                ? 'Despejado esta semana ✓'
                : `${state.hpLeft} PV · ${days === 1 ? 'último día' : `${days} días`} · débil a ${weakness.icon}`}
          </p>
        </div>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-bg" aria-hidden="true">
        <div
          className="h-full rounded-full bg-gradient-to-r from-violet to-system transition-[width] duration-700"
          style={{ width: `${state.hpRatio * 100}%` }}
        />
      </div>
    </Link>
  )
}
