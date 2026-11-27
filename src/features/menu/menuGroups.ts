import { PAGES, type SearchItem } from '../search/searchLogic'

/** Every screen of the app grouped for the Menú tab, by its id in the search index (PAGES). */
const GROUPS: Array<{ title: string; ids: string[] }> = [
  { title: 'Cuerpo', ids: ['gym', 'progreso', 'guia', 'salud', 'comidas'] },
  { title: 'Día a día', ids: ['habitos', 'tareas', 'recordatorios', 'correo', 'personas', 'documentos'] },
  { title: 'Dinero', ids: ['dinero', 'movimientos', 'presupuesto', 'suscripciones', 'metas'] },
  { title: 'Tu progreso', ids: ['resumen', 'descubrimientos', 'preguntar'] },
  { title: 'Ajustes', ids: ['perfil', 'siri'] },
  // The game lives apart from the day-to-day screens: last, for when you feel like it.
  { title: 'Juego', ids: ['cazador'] },
]

/** Screens the tab bar itself takes you to, so the menu doesn't repeat them. */
export const NOT_IN_MENU = ['hoy', 'menu']

function pageById(id: string): SearchItem {
  const page = PAGES.find((p) => p.id === id)
  if (!page) throw new Error(`Menu lists "${id}", which is not in PAGES`)
  return page
}

export const MENU_GROUPS: Array<{ title: string; pages: SearchItem[] }> = GROUPS.map((g) => ({
  title: g.title,
  pages: g.ids.map(pageById),
}))
