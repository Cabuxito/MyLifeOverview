import { NavLink } from 'react-router'
import { TABS, type Tab } from './tabs'

/** Bottom navigation: one tab per daily section, then Menú with every other screen. */
export function TabBar() {
  return (
    <nav
      aria-label="Navegación principal"
      className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line/70 bg-bg/85 backdrop-blur-xl"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-6">
        {TABS.map((tab) => (
          <TabLink key={tab.to} tab={tab} />
        ))}
      </ul>
    </nav>
  )
}

function TabLink({ tab: { to, label, Icon } }: { tab: Tab }) {
  return (
    <li>
      <NavLink
        to={to}
        end={to === '/'}
        className={({ isActive }) =>
          `flex flex-col items-center gap-1 pt-2.5 pb-2 text-[10.5px] font-medium transition-colors ${
            isActive ? 'text-lime' : 'text-muted active:text-ink'
          }`
        }
      >
        {({ isActive }) => (
          <>
            <Icon className={`h-6 w-6 ${isActive ? 'drop-shadow-[0_0_8px_rgb(198_255_61/0.6)]' : ''}`} />
            {label}
          </>
        )}
      </NavLink>
    </li>
  )
}
