import { Link } from 'react-router'
import { toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { useGameCatalog, useHero, useHeroBosses } from './api'
import { HeroAvatar } from './HeroAvatar'
import { bossState, byCode, daysLeftInWeek } from './heroLogic'

/** On «Hoy»: the week's boss health, so every check-off visibly lands a hit. Invites to create a hero first. */
export function HeroTodayCard() {
  const todayIso = toISODate(useNow())
  const catalog = useGameCatalog()
  const hero = useHero()
  const bosses = useHeroBosses(Boolean(hero.data))

  if (!hero.isSuccess || !catalog.data) return null

  if (!hero.data) {
    return (
      <Link to="/heroe" className="mx-5 flex items-center gap-3 rounded-3xl border border-lime/30 bg-lime/5 p-4 active:bg-surface-2">
        <span className="text-3xl" aria-hidden="true">
          ⚔️
        </span>
        <span className="flex-1">
          <span className="block font-semibold">Crea tu héroe</span>
          <span className="text-sm text-muted">Tus hábitos y entrenos se convierten en golpes contra un jefe semanal.</span>
        </span>
        <span className="text-muted" aria-hidden="true">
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
  const state = bossState(current)
  const weakness = byCode(catalog.data.stats, boss.weak_stat)
  const days = daysLeftInWeek(current.week_start, todayIso)

  return (
    <Link to="/heroe" aria-label={`Tu héroe contra ${boss.name}`} className="mx-5 block rounded-3xl border border-line bg-surface p-4 active:bg-surface-2">
      <div className="flex items-center gap-3">
        <HeroAvatar emoji={avatar.value} aura={aura.value} size={44} />
        <span className="text-sm font-bold text-muted" aria-hidden="true">
          VS
        </span>
        <span className={`text-4xl ${state.defeated ? 'grayscale' : ''}`} aria-hidden="true">
          {boss.icon}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{boss.name}</p>
          <p className="text-xs text-muted">
            {state.claimable
              ? '¡Derrotado! Reclama tu botín 🎁'
              : state.defeated
                ? 'Derrotado esta semana ✓'
                : `${state.hpLeft} PV · ${days === 1 ? 'último día' : `${days} días`} · débil a ${weakness.icon}`}
          </p>
        </div>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-bg" aria-hidden="true">
        <div
          className="h-full rounded-full bg-gradient-to-r from-pink to-flame transition-[width] duration-700"
          style={{ width: `${state.hpRatio * 100}%` }}
        />
      </div>
    </Link>
  )
}
