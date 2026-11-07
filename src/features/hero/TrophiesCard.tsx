import { bossImage, byCode, rankForTier, TROPHY_MAX_STARS, trophyStars, type GameCatalog, type HeroTrophy } from './heroLogic'

interface TrophiesCardProps {
  catalog: GameCatalog
  trophies: HeroTrophy[]
}

/** Every portal boss, beaten ones with their stars and the bonus they give for good (public.hero_trophies). */
export function TrophiesCard({ catalog, trophies }: TrophiesCardProps) {
  const bosses = [...catalog.bosses].sort((a, b) => a.tier - b.tier || a.code.localeCompare(b.code))
  const won = new Map(trophies.map((t) => [t.boss_code, t]))
  const totals = new Map<string, number>()
  for (const t of trophies) totals.set(t.stat, (totals.get(t.stat) ?? 0) + t.bonus_pct)

  return (
    <section aria-label="Sala de trofeos" className="system-window mx-5 rounded-3xl p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold tracking-[0.2em] text-system uppercase">Sala de trofeos</h2>
        <span className="text-xs text-muted tabular-nums">
          {trophies.length}/{bosses.length}
        </span>
      </div>

      {totals.size > 0 && (
        <p className="mt-2 text-sm">
          {[...totals].map(([stat, bonus], i) => {
            const s = byCode(catalog.stats, stat)
            return (
              <span key={stat}>
                {i > 0 && ' · '}
                <b className="text-system">+{bonus}%</b> {s.icon} {s.name}
              </span>
            )
          })}
        </p>
      )}

      <ul className="mt-3 grid grid-cols-4 gap-2.5">
        {bosses.map((boss) => {
          const trophy = won.get(boss.code)
          const weak = byCode(catalog.stats, boss.weak_stat)
          const stars = trophy ? trophyStars(trophy.wins) : 0
          return (
            <li
              key={boss.code}
              aria-label={
                trophy
                  ? `${boss.name}: ${trophy.wins === 1 ? '1 victoria' : `${trophy.wins} victorias`}, +${trophy.bonus_pct}% ${weak.name}`
                  : `${boss.name}: sin vencer`
              }
              className="flex flex-col items-center"
            >
              <img
                src={bossImage(boss.code)}
                alt=""
                width={72}
                height={72}
                className={`aspect-square w-full rounded-xl bg-black object-cover ${
                  trophy ? 'ring-1 ring-system shadow-glow-system' : 'opacity-25 grayscale'
                }`}
              />
              <span className="mt-1 text-xs leading-none tracking-tight" aria-hidden="true">
                {Array.from({ length: TROPHY_MAX_STARS }, (_, i) => (
                  <span key={i} className={i < stars ? 'text-system' : 'text-line'}>
                    ★
                  </span>
                ))}
              </span>
              <span className="mt-0.5 text-[11px] text-muted tabular-nums" aria-hidden="true">
                {trophy ? `+${trophy.bonus_pct}% ${weak.icon}` : `Rango ${rankForTier(boss.tier)}`}
              </span>
            </li>
          )
        })}
      </ul>

      <p className="mt-3 text-xs text-muted">
        Cada jefe que vences y reclamas te da +5% para siempre en el atributo que lo debilita, hasta +15% con 3 victorias.
        Suma al daño contra los jefes, al cofre y a tus golpes en la mazmorra.
      </p>
    </section>
  )
}
