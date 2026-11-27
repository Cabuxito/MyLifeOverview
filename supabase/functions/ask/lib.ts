// Pure logic of the `ask` Edge Function ("Pregúntale a tu vida"): which data Claude may read, how a
// query from Claude is checked and turned into a PostgREST request, and how rows are grouped.
// The privacy boundary lives here: only these tables and columns ever leave the database, and
// the query runs with the user's own JWT, so RLS keeps it to their rows.

export interface TableSpec {
  /** What the table holds, for Claude. */
  about: string
  /** Columns Claude may select, filter, sort and group by. Anything else is refused. */
  columns: string[]
  /** Column that `desde`/`hasta` filter on, if the table has a natural date. */
  dateColumn?: string
}

export const TABLES: Record<string, TableSpec> = {
  tasks: {
    about: 'Tareas. done_at null = pendiente. priority 0 normal, 1 alta.',
    columns: ['title', 'notes', 'priority', 'due_date', 'done_at', 'created_at'],
    dateColumn: 'created_at',
  },
  habits: {
    about: 'Hábitos. days_of_week 0=domingo…6=sábado; archived_at no null = archivado.',
    columns: ['id', 'name', 'icon', 'days_of_week', 'target_per_day', 'archived_at', 'created_at'],
  },
  habit_logs: {
    about: 'Registro diario de cada hábito: count veces hechas ese día (habit_id → habits.id).',
    columns: ['habit_id', 'date', 'count'],
    dateColumn: 'date',
  },
  workouts: {
    about: 'Entrenos del gym, de started_at a ended_at.',
    columns: ['id', 'name', 'notes', 'routine_id', 'started_at', 'ended_at'],
    dateColumn: 'started_at',
  },
  workout_sets: {
    about: 'Series de cada entreno (workout_id → workouts.id, exercise_id → exercises.id).',
    columns: ['workout_id', 'exercise_id', 'set_no', 'reps', 'weight_kg', 'created_at'],
    dateColumn: 'created_at',
  },
  exercises: {
    about: 'Catálogo de ejercicios.',
    columns: ['id', 'name', 'muscle_group'],
  },
  routines: {
    about: 'Rutinas del gym. items = ejercicios planeados.',
    columns: ['id', 'name', 'days_of_week', 'items', 'archived_at'],
  },
  health_logs: {
    about:
      'Un registro por día: sueño (horas, calidad 1-5, sleep_source manual/watch), ánimo y energía 1-5, pasos, vasos de agua, peso, pulso en reposo, VFC (hrv_ms), calorías activas y una nota.',
    columns: ['date', 'sleep_hours', 'sleep_quality', 'sleep_source', 'mood', 'energy', 'steps', 'water_glasses', 'weight_kg', 'resting_hr', 'hrv_ms', 'active_kcal', 'note'],
    dateColumn: 'date',
  },
  meals: {
    about: 'Comidas. slot desayuno/comida/cena/picoteo; macros en gramos.',
    columns: ['date', 'slot', 'name', 'brand', 'amount_g', 'kcal', 'protein_g', 'carbs_g', 'fat_g'],
    dateColumn: 'date',
  },
  transactions: {
    about: 'Movimientos del banco. amount negativo = gasto, positivo = ingreso. category_id → categories.id.',
    columns: ['booking_date', 'amount', 'currency', 'counterparty', 'description', 'category_id', 'status', 'account_id'],
    dateColumn: 'booking_date',
  },
  bank_accounts: {
    about: 'Cuentas del banco con su último saldo conocido (balance a fecha balance_at).',
    columns: ['id', 'name', 'iban_last4', 'balance', 'balance_at', 'currency'],
  },
  budgets: {
    about: 'Presupuesto mensual por categoría (category_id → categories.id).',
    columns: ['category_id', 'monthly_amount'],
  },
  categories: {
    about: 'Categorías de gastos e ingresos. kind expense/income/transfer.',
    columns: ['id', 'name', 'icon', 'kind'],
  },
  subscriptions: {
    about: 'Suscripciones. cycle monthly/yearly; status suggested/active/dismissed.',
    columns: ['name', 'amount', 'currency', 'cycle', 'status', 'next_charge_date', 'last_charge_date'],
  },
  savings_goals: {
    about: 'Metas de ahorro. achieved_at no null = cumplida.',
    columns: ['id', 'name', 'icon', 'target_amount', 'target_date', 'start_balance', 'account_id', 'achieved_at', 'archived_at'],
  },
  savings_contributions: {
    about: 'Aportes manuales a una meta (goal_id → savings_goals.id).',
    columns: ['goal_id', 'date', 'amount', 'note'],
    dateColumn: 'date',
  },
  people: {
    about: 'Personas importantes. circle partner/family/friends/work/other; contact_every_days = cada cuánto quiere hablar con ella.',
    columns: ['id', 'name', 'circle', 'birth_day', 'birth_month', 'birth_year', 'contact_every_days', 'notes'],
  },
  people_contacts: {
    about: 'Veces que habló con alguien (person_id → people.id). kind call/message/meet/other.',
    columns: ['person_id', 'date', 'kind', 'note'],
    dateColumn: 'date',
  },
  documents: {
    about: 'Documentos (pasaporte, seguros…): nombre, tipo y caducidad. Nunca el archivo.',
    columns: ['name', 'kind', 'expires_on', 'notes'],
    dateColumn: 'expires_on',
  },
}

export const MAX_ROWS = 200
const DEFAULT_ROWS = 50
/** Rows read when Claude asks for groups instead of rows. */
export const MAX_AGGREGATE_ROWS = 5000

const OPS = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'ilike', 'is_null', 'not_null'] as const
type Op = (typeof OPS)[number]

export interface QueryInput {
  tabla: string
  columnas?: string[]
  desde?: string
  hasta?: string
  filtros?: Array<{ columna: string; op: string; valor?: string | number }>
  orden?: { columna: string; desc?: boolean }
  limite?: number
  agrupar?: { por?: string; sumar?: string[] }
}

export interface Filter {
  column: string
  op: Op
  value?: string | number
}

/** A checked query, ready to send to PostgREST. */
export interface QueryPlan {
  table: string
  select: string[]
  filters: Filter[]
  order?: { column: string; ascending: boolean }
  limit: number
  group?: { by?: string; sum: string[] }
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** Checks Claude's query against the whitelist. Throws a message Claude can read and correct. */
export function planQuery(input: QueryInput): QueryPlan {
  const spec = TABLES[input.tabla]
  if (!spec) throw new Error(`Tabla desconocida: ${input.tabla}. Tablas: ${Object.keys(TABLES).join(', ')}`)
  const known = (column: string) => {
    if (!spec.columns.includes(column)) {
      throw new Error(`La columna ${column} no está en ${input.tabla}. Columnas: ${spec.columns.join(', ')}`)
    }
    return column
  }

  const filters: Filter[] = []
  for (const [bound, op] of [[input.desde, 'gte'], [input.hasta, 'lte']] as const) {
    if (bound === undefined) continue
    if (!spec.dateColumn) throw new Error(`${input.tabla} no tiene fecha: usa filtros en su lugar`)
    if (!ISO_DATE.test(bound)) throw new Error(`Fecha no válida: ${bound} (usa AAAA-MM-DD)`)
    // A timestamp column compared with a bare date: "hasta" must include that whole day.
    const value = op === 'lte' && spec.dateColumn.endsWith('_at') ? `${bound}T23:59:59.999` : bound
    filters.push({ column: spec.dateColumn, op, value })
  }
  for (const f of input.filtros ?? []) {
    if (!(OPS as readonly string[]).includes(f.op)) throw new Error(`Operador no válido: ${f.op}. Operadores: ${OPS.join(', ')}`)
    const op = f.op as Op
    const needsValue = op !== 'is_null' && op !== 'not_null'
    if (needsValue && f.valor === undefined) throw new Error(`El filtro ${f.columna} ${op} necesita un valor`)
    filters.push({ column: known(f.columna), op, ...(needsValue ? { value: f.valor } : {}) })
  }

  const order = input.orden ? { column: known(input.orden.columna), ascending: !input.orden.desc } : undefined

  if (input.agrupar) {
    const by = input.agrupar.por === undefined ? undefined : known(input.agrupar.por)
    const sum = (input.agrupar.sumar ?? []).map(known)
    return {
      table: input.tabla,
      select: [...new Set([...(by ? [by] : []), ...sum])],
      filters,
      order,
      limit: MAX_AGGREGATE_ROWS,
      group: { by, sum },
    }
  }

  const limit = input.limite ?? DEFAULT_ROWS
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_ROWS) throw new Error(`limite debe estar entre 1 y ${MAX_ROWS}`)
  return {
    table: input.tabla,
    select: (input.columnas?.length ? input.columnas : spec.columns).map(known),
    filters,
    order,
    limit,
  }
}

export interface Group {
  clave: string | number | boolean | null
  filas: number
  sumas: Record<string, number>
}

/** Counts rows per value of `by` (or all rows as one group) and adds up the `sum` columns. */
export function aggregate(rows: Array<Record<string, unknown>>, by: string | undefined, sum: string[]): Group[] {
  const groups = new Map<string, Group>()
  for (const row of rows) {
    const key = by === undefined ? null : ((row[by] ?? null) as Group['clave'])
    const id = JSON.stringify(key)
    let g = groups.get(id)
    if (!g) {
      g = { clave: key, filas: 0, sumas: Object.fromEntries(sum.map((c) => [c, 0])) }
      groups.set(id, g)
    }
    g.filas++
    for (const c of sum) g.sumas[c] += Number(row[c] ?? 0)
  }
  for (const g of groups.values()) {
    for (const c of sum) g.sumas[c] = Math.round(g.sumas[c] * 100) / 100
  }
  return [...groups.values()].sort((a, b) => b.filas - a.filas)
}

export const QUERY_TOOL_DESCRIPTION = [
  'Lee datos del usuario de una tabla de MyLife. Solo verás sus propias filas.',
  'Para totales, medias o conteos usa `agrupar` (cuenta filas y suma columnas en el servidor, sobre hasta',
  `${MAX_AGGREGATE_ROWS} filas) en vez de pedir filas y sumarlas tú. Sin agrupar devuelve como mucho ${MAX_ROWS} filas.`,
  'Tablas y columnas:',
  ...Object.entries(TABLES).map(
    ([name, t]) => `- ${name}${t.dateColumn ? ` (fecha: ${t.dateColumn})` : ''}: ${t.about} Columnas: ${t.columns.join(', ')}.`,
  ),
].join('\n')

export const QUERY_TOOL_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['tabla'],
  properties: {
    tabla: { type: 'string', enum: Object.keys(TABLES) },
    columnas: { type: 'array', items: { type: 'string' }, description: 'Columnas a devolver; todas si se omite.' },
    desde: { type: 'string', description: 'AAAA-MM-DD, inclusive, sobre la columna de fecha de la tabla.' },
    hasta: { type: 'string', description: 'AAAA-MM-DD, inclusive, sobre la columna de fecha de la tabla.' },
    filtros: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['columna', 'op'],
        properties: {
          columna: { type: 'string' },
          op: { type: 'string', enum: [...OPS], description: 'ilike usa % como comodín, p. ej. %netto%.' },
          valor: { type: ['string', 'number'] },
        },
      },
    },
    orden: {
      type: 'object',
      additionalProperties: false,
      required: ['columna'],
      properties: { columna: { type: 'string' }, desc: { type: 'boolean' } },
    },
    limite: { type: 'integer', minimum: 1, maximum: MAX_ROWS },
    agrupar: {
      type: 'object',
      additionalProperties: false,
      properties: {
        por: { type: 'string', description: 'Columna por la que agrupar; sin ella, un solo grupo con todo.' },
        sumar: { type: 'array', items: { type: 'string' }, description: 'Columnas numéricas a sumar en cada grupo.' },
      },
    },
  },
} as const

export const SUMMARY_TOOL_DESCRIPTION =
  'Resumen de una semana (lunes a domingo) ya calculado por la app: hábitos cumplidos, tareas hechas, entrenos y volumen, sueño, ánimo, peso, pasos, gasto e ingresos, y la comparación con la semana anterior.'

export const SUMMARY_TOOL_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['lunes'],
  properties: { lunes: { type: 'string', description: 'Lunes de la semana, AAAA-MM-DD.' } },
} as const

/** Frozen system prompt: the date of each question goes in the question itself, so the prompt cache holds. */
export const SYSTEM_PROMPT = `Eres «Pregúntale a tu vida», dentro de MyLife, la app personal del usuario: sus tareas, hábitos, gym, salud, comidas, dinero, personas y documentos.

Responde siempre en español, breve y concreto, con las cifras exactas que encuentres. Usa las herramientas para leer sus datos antes de responder; no inventes datos. Si los datos no bastan para responder, dilo y explica qué falta. Si cruzas dos áreas (por ejemplo sueño y gasto), di que es una coincidencia en sus datos, no una causa demostrada.

Los importes van en la moneda de cada fila (normalmente DKK). Escribe texto plano con frases cortas; como mucho, listas con guiones.`

/** First user line of each question: today's date in the user's time zone. */
export function datedQuestion(question: string, today: string, weekday: string): string {
  return `Hoy es ${weekday} ${today}.\n\n${question}`
}

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export const MAX_TURNS = 20
export const MAX_QUESTION_CHARS = 2000

/** Checks the conversation sent by the app: alternating turns, starting and ending with the user. */
export function parseConversation(body: unknown): ChatTurn[] {
  const turns = (body as { messages?: unknown })?.messages
  if (!Array.isArray(turns) || turns.length === 0 || turns.length > MAX_TURNS) throw new Error('bad_request')
  turns.forEach((t, i) => {
    const turn = t as Partial<ChatTurn>
    const role = i % 2 === 0 ? 'user' : 'assistant'
    if (turn.role !== role || typeof turn.content !== 'string' || turn.content.trim() === '') throw new Error('bad_request')
    if (role === 'user' && turn.content.length > MAX_QUESTION_CHARS) throw new Error('bad_request')
  })
  if (turns.length % 2 === 0) throw new Error('bad_request')
  return turns as ChatTurn[]
}
