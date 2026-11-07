import { Link } from 'react-router'
import { SearchIcon } from '../../components/icons'
import { PageHeader } from '../../components/PageHeader'
import { MENU_GROUPS } from './menuGroups'

/** The Menú tab: every screen of the app in one place, grouped, with search on top. */
export function MenuPage() {
  return (
    <>
      <PageHeader title="Menú" />
      <div className="space-y-6">
        <Link
          to="/buscar"
          className="mx-5 flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-muted active:bg-surface-2"
        >
          <SearchIcon className="h-5 w-5" />
          Buscar tareas, personas, pantallas…
        </Link>

        {MENU_GROUPS.map((group) => (
          <section key={group.title} aria-label={group.title} className="mx-5">
            <h2 className="mb-2 text-xs font-semibold tracking-wider text-muted uppercase">{group.title}</h2>
            <ul className="grid grid-cols-3 gap-2">
              {group.pages.map((page) => (
                <li key={page.id}>
                  <Link
                    to={page.to}
                    className="flex h-full flex-col items-center gap-1.5 rounded-2xl border border-line bg-surface px-2 py-3 text-center active:bg-surface-2"
                  >
                    <span className="text-2xl" aria-hidden="true">
                      {page.icon}
                    </span>
                    <span className="text-xs leading-tight font-medium">{page.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}
