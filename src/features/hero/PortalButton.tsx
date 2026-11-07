import { NavLink } from 'react-router'
import { useGameCatalog, useHero, useHeroBosses } from './api'
import { bossImage, bossState, byCode } from './heroLogic'

const RING_R = 25
const RING_C = 2 * Math.PI * RING_R

/**
 * The raised centre button of the tab bar: a spinning portal with this week's boss inside and its health as a ring.
 * Before the hunter exists it shows the gate and an invitation.
 */
export function PortalButton() {
  const catalog = useGameCatalog()
  const hero = useHero()
  const bosses = useHeroBosses(Boolean(hero.data))

  const current = bosses.data?.current ?? null
  const boss = current && catalog.data ? byCode(catalog.data.bosses, current.boss_code) : null
  const state = current ? bossState(current) : null
  const label = !hero.data
    ? 'Portal: despierta como cazador'
    : boss && state && current
      ? `Portal: ${boss.name}, ${state.hpLeft} de ${current.max_hp} PV${state.claimable ? ', botín pendiente' : ''}`
      : 'Portal'

  return (
    <NavLink to="/cazador" aria-label={label} className="flex flex-col items-center gap-1 pb-2 text-[10.5px] font-medium">
      {({ isActive }) => (
        <>
          <span className="animate-portal-pulse relative -mt-5 flex h-[58px] w-[58px] items-center justify-center rounded-full bg-bg">
            <span
              aria-hidden="true"
              className="animate-portal-spin absolute inset-0 rounded-full"
              style={{
                background: 'conic-gradient(var(--color-system), var(--color-violet), transparent 55%, var(--color-system))',
                mask: 'radial-gradient(circle, transparent 60%, #000 62%)',
              }}
            />
            {state && (
              <svg aria-hidden="true" viewBox="0 0 58 58" className="absolute inset-0 -rotate-90">
                <circle cx="29" cy="29" r={RING_R} fill="none" stroke="var(--color-line)" strokeWidth="3" />
                <circle
                  cx="29"
                  cy="29"
                  r={RING_R}
                  fill="none"
                  stroke="var(--color-system)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={RING_C}
                  strokeDashoffset={RING_C * (1 - state.hpRatio)}
                  className="transition-[stroke-dashoffset] duration-700"
                />
              </svg>
            )}
            <img
              src={boss ? bossImage(boss.code) : '/hero/gate.webp'}
              alt=""
              width={42}
              height={42}
              className={`h-[42px] w-[42px] rounded-full object-cover ${state?.defeated ? 'grayscale' : ''}`}
            />
            {(!hero.data || state?.claimable) && (
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-system text-[11px] font-black text-bg"
              >
                {hero.data ? '🎁' : '!'}
              </span>
            )}
          </span>
          <span className={isActive ? 'font-semibold text-system' : 'text-muted'}>Portal</span>
        </>
      )}
    </NavLink>
  )
}
