import { useEffect, useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { PageHeader } from '../../components/PageHeader'
import { toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { levelProgress, titleForLevel, xpForLevel } from '../gamification/levels'
import { useProfile } from '../gamification/useProfile'
import {
  useClaimDungeon,
  useClaimLoot,
  useCreateHero,
  useDungeonAttack,
  useGameCatalog,
  useHero,
  useHeroBosses,
  useHeroChest,
  useHeroDungeon,
  useHeroItems,
  useHeroStats,
  useHeroTower,
  useHeroTrophies,
  useClaimTower,
  useOpenChest,
  useUpdateHero,
  useUpgradeItem,
} from './api'
import { AchievementsSection } from './AchievementsSection'
import { BossCard } from './BossCard'
import { ChestCard } from './ChestCard'
import { DungeonCard } from './DungeonCard'
import { TowerCard } from './TowerCard'
import { TrophiesCard } from './TrophiesCard'
import { EquipmentCard } from './EquipmentCard'
import { HeroAvatar } from './HeroAvatar'
import { HeroForm, type HeroFormValues } from './HeroForm'
import { bossState, byCode, classImage, hunterRank, SLOT_COLUMN, upcomingUnlocks, type GameCatalog, type Hero } from './heroLogic'
import { readHeroLastSeen, writeHeroLastSeen } from './lastSeen'
import { LootReveal } from './LootReveal'

export function HeroPage() {
  const catalog = useGameCatalog()
  const hero = useHero()
  const profile = useProfile()

  const game = catalog.data
  const me = profile.data
  return (
    <>
      <PageHeader title="Cazador" eyebrow="Sistema" />
      {catalog.isError || hero.isError || profile.isError ? (
        <LoadError
          onRetry={() => {
            void catalog.refetch()
            void hero.refetch()
            void profile.refetch()
          }}
        />
      ) : !game || !me || !hero.isSuccess ? (
        <ListSkeleton />
      ) : hero.data ? (
        <HeroSheet catalog={game} hero={hero.data} level={me.level} xp={me.xp_total} />
      ) : (
        <CreateHero catalog={game} level={me.level} />
      )}
    </>
  )
}

function CreateHero({ catalog, level }: { catalog: GameCatalog; level: number }) {
  const create = useCreateHero()
  return (
    <div className="space-y-4">
      <section className="system-window animate-system-open relative mx-5 overflow-hidden rounded-3xl p-5">
        <img src="/hero/gate.webp" alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />
        <div className="relative">
          <p className="text-xs font-bold tracking-[0.25em] text-system uppercase">[ Sistema ]</p>
          <p className="font-display mt-2 text-xl font-bold">Has despertado como cazador.</p>
          <ul className="mt-3 space-y-1.5 text-sm text-ink/80">
            <li>⚔️ Cada semana se abre un portal. Tus hábitos, entrenos, tareas, check-ins y contactos golpean a su jefe.</li>
            <li>💪 Tus atributos crecen con lo que ya haces: el gym da Fuerza, los hábitos Disciplina…</li>
            <li>🎁 Despeja el portal antes del domingo y llévate su botín.</li>
            <li>🔓 Subir de nivel te da rango, clase, equipo y portales más difíciles.</li>
          </ul>
        </div>
      </section>
      <div className="mx-5 rounded-3xl border border-line bg-surface p-5">
        <HeroForm
          catalog={catalog}
          level={level}
          hero={null}
          pending={create.isPending}
          error={create.isError}
          onSubmit={(v) => create.mutate({ name: v.name, avatar_code: v.avatar_code, aura_code: v.aura_code })}
        />
      </div>
      <AchievementsSection />
    </div>
  )
}

function HeroSheet({ catalog, hero, level, xp }: { catalog: GameCatalog; hero: Hero; level: number; xp: number }) {
  const now = useNow()
  const todayIso = toISODate(now)
  const stats = useHeroStats(true)
  const bosses = useHeroBosses(true)
  const items = useHeroItems(true)
  const chest = useHeroChest(true)
  const tower = useHeroTower(true)
  const dungeon = useHeroDungeon(true)
  const trophies = useHeroTrophies(true)
  const attack = useDungeonAttack()
  const claimDungeon = useClaimDungeon()
  const update = useUpdateHero()
  const claim = useClaimLoot()
  const openChest = useOpenChest()
  const upgrade = useUpgradeItem()
  const claimTower = useClaimTower()
  const [editing, setEditing] = useState(false)
  const [loot, setLoot] = useState<{ item: string | null } | null>(null)
  const [collected, setCollected] = useState<number | null>(null)
  const [towerClaimed, setTowerClaimed] = useState<number | null>(null)
  const [dungeonClaimed, setDungeonClaimed] = useState<number | null>(null)
  // read once per visit; written on arrival and on leaving, so hits seen live here are not replayed next time
  const [lastSeen] = useState(() => readHeroLastSeen(hero.user_id))
  useEffect(() => {
    writeHeroLastSeen(hero.user_id, new Date())
    return () => writeHeroLastSeen(hero.user_id, new Date())
  }, [hero.user_id])

  const avatar = byCode(catalog.cosmetics, hero.avatar_code)
  const aura = byCode(catalog.cosmetics, hero.aura_code)
  const klass = hero.class_code ? byCode(catalog.classes, hero.class_code) : null
  const progress = levelProgress(xp)
  const unlocks = upcomingUnlocks(level, catalog)
  const classOpen = !klass && catalog.classes.some((c) => c.min_level <= level)
  const rank = hunterRank(level, catalog.bosses)

  const save = (v: HeroFormValues) =>
    update.mutate({ userId: hero.user_id, changes: v }, { onSuccess: () => setEditing(false) })

  return (
    <div className="space-y-4">
      <section className="system-window relative mx-5 overflow-hidden rounded-3xl p-5">
        <img
          src="/hero/gate.webp"
          alt=""
          className="absolute top-0 right-0 h-full w-1/2 object-cover opacity-40 [mask-image:linear-gradient(to_left,#000,transparent)]"
        />
        <div className="relative flex items-center gap-4">
          <HeroAvatar code={avatar.code} aura={aura.value} size={76} />
          <div className="min-w-0 flex-1">
            <p className="font-display truncate text-2xl font-bold">{hero.name}</p>
            <p className="text-sm text-muted">
              {klass ? (
                <>
                  <img src={classImage(klass.code)} alt="" width={20} height={20} className="inline h-5 w-5 rounded-full align-[-5px]" />{' '}
                  {klass.name}
                </>
              ) : (
                'Sin clase'
              )}{' '}
              · Nivel <b className="text-ink">{level}</b>{' '}
              {titleForLevel(level)}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2 self-start">
            <span
              className="font-display flex h-11 w-11 items-center justify-center rounded-xl border border-system text-2xl font-black text-system shadow-glow-system"
              aria-label={`Cazador de rango ${rank}`}
            >
              {rank}
            </span>
            <button type="button" onClick={() => setEditing(true)} className="text-sm font-semibold text-system">
              Editar
            </button>
          </div>
        </div>
        <div className="relative mt-4 h-2 overflow-hidden rounded-full bg-bg" aria-hidden="true">
          <div className="h-full rounded-full bg-gradient-to-r from-violet to-system" style={{ width: `${Math.max(3, progress.ratio * 100)}%` }} />
        </div>
        <p className="relative mt-1.5 text-xs text-muted">
          Faltan <b className="text-ink">{progress.needed - progress.current}</b> XP para el nivel {level + 1}
        </p>
        {classOpen && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="relative mt-3 w-full rounded-2xl border border-system/60 py-2.5 text-sm font-semibold text-system"
          >
            🎭 ¡Ya puedes elegir clase!
          </button>
        )}
      </section>

      {bosses.isError ? (
        <LoadError onRetry={() => void bosses.refetch()} />
      ) : bosses.data ? (
        <BossCard
          catalog={catalog}
          bosses={bosses.data}
          todayIso={todayIso}
          // wait for fresh hits: a cached reading would miss the latest ones
          replaySince={bosses.isFetching ? null : lastSeen}
          claiming={claim.isPending}
          onClaim={(id) => claim.mutate(id, { onSuccess: (item) => setLoot({ item }) })}
        />
      ) : (
        <div className="mx-5 h-56 animate-pulse rounded-3xl bg-surface" />
      )}
      {claim.isError && (
        <p role="alert" className="mx-5 text-sm text-danger">
          No se pudo reclamar el botín. Inténtalo de nuevo.
        </p>
      )}

      {dungeon.isError ? (
        <LoadError onRetry={() => void dungeon.refetch()} />
      ) : dungeon.data ? (
        <DungeonCard
          dungeon={dungeon.data}
          bosses={catalog.bosses}
          onAttack={attack.mutateAsync}
          claiming={claimDungeon.isPending}
          claimed={dungeonClaimed}
          onClaim={() => claimDungeon.mutate(undefined, { onSuccess: (shards) => setDungeonClaimed(shards) })}
        />
      ) : (
        <div className="mx-5 h-96 animate-pulse rounded-3xl bg-surface" />
      )}
      {claimDungeon.isError && (
        <p role="alert" className="mx-5 text-sm text-danger">
          No se pudieron cobrar las etapas. Inténtalo de nuevo.
        </p>
      )}

      {tower.isError ? (
        <LoadError onRetry={() => void tower.refetch()} />
      ) : tower.data && bosses.data ? (
        <TowerCard
          tower={tower.data}
          climbing={bossState(bosses.data.current).defeated}
          bossName={byCode(catalog.bosses, bosses.data.current.boss_code).name}
          claiming={claimTower.isPending}
          claimed={towerClaimed}
          onClaim={() => claimTower.mutate(undefined, { onSuccess: (shards) => setTowerClaimed(shards) })}
        />
      ) : (
        <div className="mx-5 h-44 animate-pulse rounded-3xl bg-surface" />
      )}
      {claimTower.isError && (
        <p role="alert" className="mx-5 text-sm text-danger">
          No se pudieron cobrar los pisos. Inténtalo de nuevo.
        </p>
      )}

      {trophies.isError ? (
        <LoadError onRetry={() => void trophies.refetch()} />
      ) : trophies.data ? (
        <TrophiesCard catalog={catalog} trophies={trophies.data} />
      ) : (
        <div className="mx-5 h-72 animate-pulse rounded-3xl bg-surface" />
      )}

      {chest.isError ? (
        <LoadError onRetry={() => void chest.refetch()} />
      ) : chest.data ? (
        <ChestCard
          chest={chest.data}
          now={now}
          avatarCode={avatar.code}
          aura={aura.value}
          opening={openChest.isPending}
          collected={collected}
          onOpen={() => openChest.mutate(undefined, { onSuccess: (shards) => setCollected(shards) })}
          notify={hero.chest_push}
          onNotifyChange={(on) => update.mutate({ userId: hero.user_id, changes: { chest_push: on } })}
        />
      ) : (
        <div className="mx-5 h-52 animate-pulse rounded-3xl bg-surface" />
      )}
      {openChest.isError && (
        <p role="alert" className="mx-5 text-sm text-danger">
          No se pudo abrir el cofre. Inténtalo de nuevo.
        </p>
      )}

      <section aria-label="Atributos" className="system-window mx-5 rounded-3xl p-5">
        <h2 className="text-xs font-bold tracking-[0.2em] text-system uppercase">Atributos</h2>
        {stats.data ? (
          <ul className="mt-3 space-y-3">
            {stats.data.map((s) => {
              const def = byCode(catalog.stats, s.stat)
              const p = levelProgress(s.xp)
              return (
                <li key={s.stat}>
                  <div className="flex items-baseline gap-2">
                    <span aria-hidden="true">{def.icon}</span>
                    <span className="font-semibold">{def.name}</span>
                    <span className="text-xs text-muted">Nv {s.level}</span>
                    <span className="ml-auto text-sm font-bold text-system tabular-nums">+{s.bonus_pct}%</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-bg" aria-hidden="true">
                    <div className="h-full rounded-full bg-system" style={{ width: `${p.ratio * 100}%` }} />
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted">{def.description}</p>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="mt-3 h-40 animate-pulse rounded-2xl bg-bg" />
        )}
        <p className="mt-3 text-xs text-muted">
          El % es el daño extra que hacen tus acciones de esa área: +5% por nivel de estadística, más equipo, clase y trofeos.
        </p>
      </section>

      {items.data && chest.data && (
        <EquipmentCard
          catalog={catalog}
          hero={hero}
          level={level}
          owned={items.data}
          shards={chest.data.shards}
          saving={update.isPending}
          upgrading={upgrade.isPending}
          onEquip={(slot, code) =>
            update.mutate({ userId: hero.user_id, changes: { [SLOT_COLUMN[slot]]: code } })
          }
          upgradeError={upgrade.isError}
          onUpgrade={(code) => upgrade.mutate(code)}
        />
      )}

      <section aria-label="Próximos desbloqueos" className="system-window mx-5 rounded-3xl p-5">
        <h2 className="text-xs font-bold tracking-[0.2em] text-system uppercase">Próximas metas</h2>
        {unlocks.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Lo has desbloqueado todo. Eres leyenda. 👑</p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {unlocks.slice(0, 6).map((u, i) => (
              <li key={`${u.level}-${u.label}`} className="flex items-center gap-3">
                <span
                  className={`flex h-9 w-12 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${i === 0 ? 'bg-system text-bg' : 'bg-bg text-muted'}`}
                >
                  Nv {u.level}
                </span>
                <span aria-hidden="true">{u.icon}</span>
                <span className="flex-1 text-sm">{u.label}</span>
                {i === 0 && (
                  <span className="text-xs text-muted tabular-nums">{(xpForLevel(u.level) - xp).toLocaleString('es-ES')} XP</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <AchievementsSection />

      {editing && (
        <BottomSheet open title="Editar cazador" onClose={() => setEditing(false)}>
          <HeroForm catalog={catalog} level={level} hero={hero} pending={update.isPending} error={update.isError} onSubmit={save} />
        </BottomSheet>
      )}
      {loot && <LootReveal catalog={catalog} itemCode={loot.item} onClose={() => setLoot(null)} />}
    </div>
  )
}
