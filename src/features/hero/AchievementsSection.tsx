import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { ACHIEVEMENT_XP, ACHIEVEMENTS, useAchievements } from '../gamification/achievements'

export function AchievementsSection() {
  const { data, isPending } = useAchievements()
  const unlocked = new Map((data ?? []).map((a) => [a.code, a.unlocked_at]))

  return (
    <section className="mx-5 rounded-3xl border border-line bg-surface p-5" aria-label="Logros">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">Logros</h2>
        <p className="text-sm text-muted">
          {isPending ? '…' : `${unlocked.size} de ${ACHIEVEMENTS.length}`} · +{ACHIEVEMENT_XP} XP cada uno
        </p>
      </div>
      <ul className="mt-4 grid grid-cols-3 gap-3">
        {ACHIEVEMENTS.map((a) => {
          const at = unlocked.get(a.code)
          return (
            <li
              key={a.code}
              className={`rounded-2xl p-3 text-center ${at ? 'bg-surface-2 ring-1 ring-flame/40' : 'bg-bg opacity-50'}`}
              aria-label={`${a.title}${at ? ', conseguido' : ', pendiente'}: ${a.description}`}
            >
              <span className={`block text-3xl ${at ? '' : 'grayscale'}`} aria-hidden="true">
                {at ? a.icon : '🔒'}
              </span>
              <span className="mt-1 block text-xs leading-tight font-semibold">{a.title}</span>
              <span className="mt-0.5 block text-[10px] leading-tight text-muted">
                {at ? format(new Date(at), 'd MMM yyyy', { locale: es }) : a.description}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
