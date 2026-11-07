import { Link } from 'react-router'
import { toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { levelProgress, titleForLevel } from '../gamification/levels'
import { useProfile } from '../gamification/useProfile'
import { useGameCatalog, useHero, useHeroBosses, useHeroChest } from './api'
import { BossArt } from './BossArt'
import { HeroAvatar } from './HeroAvatar'
import { bossState, byCode, chestState, daysLeftInWeek, rankForTier, type ChestState } from './heroLogic'

/**
 * On Base: the hunter's level and XP, this week's portal boss with its health, and the idle chest, in one card, so
 * every check-off visibly lands a hit. Before the hunter exists it shows the level and invites to awaken.
 */
export function HeroTodayCard() {
  const now = useNow()
  const todayIso = toISODate(now)
  const profile = useProfile()
  const catalog = useGameCatalog()
  const hero = useHero()
  const bosses = useHeroBosses(Boolean(hero.data))
  const chest = useHeroChest(Boolean(hero.data))

  const skeleton = <div className="mx-5 h-[148px] animate-pulse rounded-3xl bg-surface" />
  if (!profile.data || !hero.isSuccess || !catalog.data) return skeleton

  const xp = profile.data.xp_total
  const { level, current, needed, ratio } = levelProgress(xp)
  const levelRow = (
    <div className="min-w-0 flex-1">
      <div className="flex items-baseline justify-between gap-2">
        <p className="truncate text-sm">
          <span className="text-xs font-bold tracking-[0.2em] text-system uppercase">Nivel {level}</span>{' '}
          <span className="font-semibold">{titleForLevel(level)}</span>
        </p>
        <p className="shrink-0 text-xs text-muted">
          <b className="text-ink">{xp.toLocaleString('es-ES')}</b> XP
        </p>
      </div>
      <div
        className="mt-1.5 h-2 overflow-hidden rounded-full bg-bg"
        role="progressbar"
        aria-label={`Progreso al nivel ${level + 1}`}
        aria-valuemin={0}
        aria-valuemax={needed}
        aria-valuenow={current}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-violet to-system transition-[width] duration-700"
          style={{ width: `${Math.max(3, ratio * 100)}%` }}
        />
      </div>
      <p className="mt-1 text-xs text-muted">
        Faltan <b className="text-ink">{needed - current}</b> XP para el nivel {level + 1}
      </p>
    </div>
  )

  if (!hero.data) {
    return (
      <Link to="/cazador" className="system-window mx-5 block rounded-3xl p-4">
        {levelRow}
        <div className="mt-3 flex items-center gap-3 border-t border-system/30 pt-3">
          <img src="/hero/gate.webp" alt="" width={36} height={48} className="h-12 w-9 rounded-lg object-cover" />
          <span className="flex-1 text-sm">
            <span className="block font-semibold">Se ha abierto un portal</span>
            <span className="text-muted">Despierta como cazador: tus hábitos y entrenos se convierten en golpes.</span>
          </span>
          <span className="text-system" aria-hidden="true">
            ›
          </span>
        </div>
      </Link>
    )
  }

  if (!bosses.data) return skeleton
  const { current: encounter } = bosses.data
  const boss = byCode(catalog.data.bosses, encounter.boss_code)
  const avatar = byCode(catalog.data.cosmetics, hero.data.avatar_code)
  const aura = byCode(catalog.data.cosmetics, hero.data.aura_code)
  const weakness = byCode(catalog.data.stats, boss.weak_stat)
  const state = bossState(encounter)
  const days = daysLeftInWeek(encounter.week_start, todayIso)

  return (
    <Link to="/cazador" className="system-window mx-5 block rounded-3xl p-4">
      <div className="flex items-center gap-3">
        <HeroAvatar code={avatar.code} aura={aura.value} size={48} />
        {levelRow}
      </div>
      <div
        className="mt-3 flex items-center gap-3 border-t border-system/30 pt-3"
        aria-label={`Portal de rango ${rankForTier(boss.tier)}: ${boss.name}`}
      >
        <BossArt code={boss.code} name="" size={48} defeated={state.defeated} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">
            <span className="text-[10px] font-bold tracking-[0.2em] text-system uppercase">Rango {rankForTier(boss.tier)}</span>{' '}
            <span className="font-semibold">{boss.name}</span>
          </p>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-bg" aria-hidden="true">
            <div
              className="h-full rounded-full bg-gradient-to-r from-danger to-flame transition-[width] duration-700"
              style={{ width: `${state.hpRatio * 100}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-muted">
            {state.claimable
              ? '¡Despejado! Reclama tu botín 🎁'
              : state.defeated
                ? 'Despejado ✓ · tus golpes suben la torre 🏰'
                : `${state.hpLeft} PV · ${days === 1 ? 'último día' : `${days} días`} · débil a ${weakness.icon}`}
          </p>
        </div>
      </div>
      {chest.data && <ChestLine state={chestState(chest.data, now)} />}
    </Link>
  )
}

function ChestLine({ state }: { state: ChestState }) {
  return (
    <p className="mt-3 flex items-center gap-2 border-t border-system/30 pt-3 text-xs text-muted">
      <span aria-hidden="true">{state.full ? '🎁' : '🧰'}</span>
      <span className="flex-1">
        {state.full ? (
          <b className="text-system">Cofre lleno: +{state.ready} 💠</b>
        ) : state.hunting && state.ready === 0 ? (
          'Cazando · el cofre empieza a llenarse'
        ) : state.hunting ? (
          <>
            Cazando · <b className="text-ink tabular-nums">+{state.ready} 💠</b> en el cofre
          </>
        ) : state.ready > 0 ? (
          <>
            Sin energía · <b className="text-ink tabular-nums">+{state.ready} 💠</b> en el cofre
          </>
        ) : (
          'Tu cazador descansa: haz algo de tu lista y volverá a cazar'
        )}
      </span>
    </p>
  )
}
