import { useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { ListSkeleton, LoadError } from '../../components/LoadStates'
import { PageHeader } from '../../components/PageHeader'
import { toISODate } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { levelProgress, titleForLevel, xpForLevel } from '../gamification/levels'
import { useProfile } from '../gamification/useProfile'
import { useClaimLoot, useCreateHero, useGameCatalog, useHero, useHeroBosses, useHeroItems, useHeroStats, useUpdateHero } from './api'
import { BossCard } from './BossCard'
import { EquipmentCard } from './EquipmentCard'
import { HeroAvatar } from './HeroAvatar'
import { HeroForm, type HeroFormValues } from './HeroForm'
import { byCode, SLOT_COLUMN, upcomingUnlocks, type GameCatalog, type Hero } from './heroLogic'
import { LootReveal } from './LootReveal'

export function HeroPage() {
  const catalog = useGameCatalog()
  const hero = useHero()
  const profile = useProfile()

  const game = catalog.data
  const me = profile.data
  return (
    <>
      <PageHeader title="Tu héroe" eyebrow="Modo aventura" />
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
      <section className="mx-5 rounded-3xl border border-lime/30 bg-lime/5 p-5">
        <p className="font-semibold">Tu vida real es la aventura</p>
        <ul className="mt-2 space-y-1.5 text-sm text-muted">
          <li>⚔️ Cada semana aparece un jefe. Tus hábitos, entrenos, tareas y check-ins le quitan vida.</li>
          <li>💪 Tus estadísticas salen de lo que ya haces: el gym te da Fuerza, los hábitos Disciplina…</li>
          <li>🎁 Vence al jefe antes del domingo y llévate equipo que hace tus golpes más fuertes.</li>
          <li>🔓 Al subir de nivel desbloqueas ranuras, clases, aspectos y jefes más duros.</li>
        </ul>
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
    </div>
  )
}

function HeroSheet({ catalog, hero, level, xp }: { catalog: GameCatalog; hero: Hero; level: number; xp: number }) {
  const todayIso = toISODate(useNow())
  const stats = useHeroStats(true)
  const bosses = useHeroBosses(true)
  const items = useHeroItems(true)
  const update = useUpdateHero()
  const claim = useClaimLoot()
  const [editing, setEditing] = useState(false)
  const [loot, setLoot] = useState<{ item: string | null } | null>(null)

  const avatar = byCode(catalog.cosmetics, hero.avatar_code)
  const aura = byCode(catalog.cosmetics, hero.aura_code)
  const klass = hero.class_code ? byCode(catalog.classes, hero.class_code) : null
  const progress = levelProgress(xp)
  const unlocks = upcomingUnlocks(level, catalog)
  const classOpen = !klass && catalog.classes.some((c) => c.min_level <= level)

  const save = (v: HeroFormValues) =>
    update.mutate({ userId: hero.user_id, changes: v }, { onSuccess: () => setEditing(false) })

  return (
    <div className="space-y-4">
      <section className="mx-5 rounded-3xl border border-line bg-gradient-to-br from-surface to-surface-2 p-5">
        <div className="flex items-center gap-4">
          <HeroAvatar emoji={avatar.value} aura={aura.value} size={76} />
          <div className="min-w-0 flex-1">
            <p className="font-display truncate text-2xl font-bold">{hero.name}</p>
            <p className="text-sm text-muted">
              {klass ? `${klass.icon} ${klass.name}` : 'Sin clase'} · Nivel <b className="text-ink">{level}</b>{' '}
              {titleForLevel(level)}
            </p>
          </div>
          <button type="button" onClick={() => setEditing(true)} className="self-start text-sm font-semibold text-cyan">
            Editar
          </button>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-bg" aria-hidden="true">
          <div className="h-full rounded-full bg-gradient-to-r from-lime to-cyan" style={{ width: `${Math.max(3, progress.ratio * 100)}%` }} />
        </div>
        <p className="mt-1.5 text-xs text-muted">
          Faltan <b className="text-ink">{progress.needed - progress.current}</b> XP para el nivel {level + 1}
        </p>
        {classOpen && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="mt-3 w-full rounded-2xl border border-lime/50 py-2.5 text-sm font-semibold text-lime"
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

      <section aria-label="Estadísticas" className="mx-5 rounded-3xl border border-line bg-surface p-5">
        <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Estadísticas</h2>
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
                    <span className="ml-auto text-sm font-bold text-lime tabular-nums">+{s.bonus_pct}%</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-bg" aria-hidden="true">
                    <div className="h-full rounded-full bg-cyan" style={{ width: `${p.ratio * 100}%` }} />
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
          El % es el daño extra que hacen tus acciones de esa área: +5% por nivel de estadística, más equipo y clase.
        </p>
      </section>

      {items.data && (
        <EquipmentCard
          catalog={catalog}
          hero={hero}
          level={level}
          owned={items.data.map((i) => i.item_code)}
          saving={update.isPending}
          onEquip={(slot, code) =>
            update.mutate({ userId: hero.user_id, changes: { [SLOT_COLUMN[slot]]: code } })
          }
        />
      )}

      <section aria-label="Próximos desbloqueos" className="mx-5 rounded-3xl border border-line bg-surface p-5">
        <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Próximas metas</h2>
        {unlocks.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Lo has desbloqueado todo. Eres leyenda. 👑</p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {unlocks.slice(0, 6).map((u, i) => (
              <li key={`${u.level}-${u.label}`} className="flex items-center gap-3">
                <span
                  className={`flex h-9 w-12 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${i === 0 ? 'bg-lime text-bg' : 'bg-bg text-muted'}`}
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

      {editing && (
        <BottomSheet open title="Editar héroe" onClose={() => setEditing(false)}>
          <HeroForm catalog={catalog} level={level} hero={hero} pending={update.isPending} error={update.isError} onSubmit={save} />
        </BottomSheet>
      )}
      {loot && <LootReveal catalog={catalog} itemCode={loot.item} onClose={() => setLoot(null)} />}
    </div>
  )
}
