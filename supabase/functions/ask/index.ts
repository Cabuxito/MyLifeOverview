// MyLife "Pregúntale a tu vida": answers a question about the user's own data with Claude.
//   POST { messages: [{ role: 'user' | 'assistant', content }] } + user JWT → { answer }
// The conversation lives only in the app; nothing is stored here. Claude reads data through two
// tools that run with the user's JWT (RLS applies) and only see the tables and columns in lib.ts.
// The API key is the Edge Function secret ANTHROPIC_API_KEY.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import Anthropic from 'npm:@anthropic-ai/sdk@1.8.0'
import { betaTool } from 'npm:@anthropic-ai/sdk@1.8.0/helpers/beta/json-schema'
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import {
  aggregate,
  datedQuestion,
  parseConversation,
  planQuery,
  QUERY_TOOL_DESCRIPTION,
  QUERY_TOOL_SCHEMA,
  SUMMARY_TOOL_DESCRIPTION,
  SUMMARY_TOOL_SCHEMA,
  SYSTEM_PROMPT,
  type QueryInput,
  type QueryPlan,
} from './lib.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
const API_KEY = Deno.env.get('ANTHROPIC_API_KEY')
const MODEL = 'claude-opus-5-5'
const MAX_STEPS = 10
const PAGE = 1000 // PostgREST max rows per request on Supabase

const anthropic = API_KEY ? new Anthropic({ apiKey: API_KEY }) : null

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

async function runQuery(db: SupabaseClient, plan: QueryPlan): Promise<Array<Record<string, unknown>>> {
  const rows: Array<Record<string, unknown>> = []
  while (rows.length < plan.limit) {
    let q = db.from(plan.table).select(plan.select.join(','))
    for (const f of plan.filters) {
      if (f.op === 'is_null') q = q.is(f.column, null)
      else if (f.op === 'not_null') q = q.not(f.column, 'is', null)
      else q = q.filter(f.column, f.op, f.value)
    }
    if (plan.order) q = q.order(plan.order.column, { ascending: plan.order.ascending })
    const from = rows.length
    const to = Math.min(plan.limit, from + PAGE) - 1
    const { data, error } = await q.range(from, to)
    if (error) throw new Error(`La base de datos rechazó la consulta: ${error.message}`)
    rows.push(...(data as unknown as Array<Record<string, unknown>>))
    if (data.length < to - from + 1) break
  }
  return rows
}

function tools(db: SupabaseClient) {
  return [
    betaTool({
      name: 'consultar_datos',
      description: QUERY_TOOL_DESCRIPTION,
      inputSchema: QUERY_TOOL_SCHEMA,
      run: async (input) => {
        const plan = planQuery(input as QueryInput)
        const rows = await runQuery(db, plan)
        const truncado = rows.length === plan.limit
        if (plan.group) {
          return JSON.stringify({ grupos: aggregate(rows, plan.group.by, plan.group.sum), filas_leidas: rows.length, truncado })
        }
        return JSON.stringify({ filas: rows, n: rows.length, truncado })
      },
    }),
    betaTool({
      name: 'resumen_semanal',
      description: SUMMARY_TOOL_DESCRIPTION,
      inputSchema: SUMMARY_TOOL_SCHEMA,
      run: async ({ lunes }) => {
        const { data, error } = await db.rpc('weekly_summary', { p_week_start: lunes })
        if (error) throw new Error(`No se pudo calcular el resumen: ${error.message}`)
        return JSON.stringify(data)
      },
    }),
  ]
}

/** Today's date (AAAA-MM-DD) and weekday in the user's time zone. */
async function today(db: SupabaseClient, userId: string): Promise<{ date: string; weekday: string }> {
  const { data, error } = await db.from('profiles').select('timezone').eq('id', userId).single()
  if (error) throw error
  const now = new Date()
  return {
    date: new Intl.DateTimeFormat('en-CA', { timeZone: data.timezone }).format(now),
    weekday: new Intl.DateTimeFormat('es', { timeZone: data.timezone, weekday: 'long' }).format(now),
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'not_found' }, 404)

  const authorization = req.headers.get('Authorization')
  if (!authorization) return json({ error: 'unauthorized' }, 401)
  const db = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: auth, error: authError } = await db.auth.getUser(authorization.replace(/^Bearer\s+/i, ''))
  if (authError || !auth.user) return json({ error: 'unauthorized' }, 401)

  let turns
  try {
    turns = parseConversation(await req.json())
  } catch {
    return json({ error: 'bad_request' }, 400)
  }
  if (!anthropic) return json({ error: 'ai_not_configured' }, 503)

  const { date, weekday } = await today(db, auth.user.id)
  const messages: Anthropic.Beta.BetaMessageParam[] = turns.map((t, i) => ({
    role: t.role,
    content: i === turns.length - 1 ? datedQuestion(t.content, date, weekday) : t.content,
  }))

  try {
    const runner = anthropic.beta.messages.toolRunner({
      model: MODEL,
      max_tokens: 16000,
      thinking: { type: 'adaptive' },
      output_config: { effort: 'medium' },
      cache_control: { type: 'ephemeral' },
      system: SYSTEM_PROMPT,
      tools: tools(db),
      messages,
      max_iterations: MAX_STEPS,
    })
    let last: Anthropic.Beta.BetaMessage | undefined
    const usage = { steps: 0, input: 0, cache_read: 0, cache_write: 0, output: 0 }
    for await (const message of runner) {
      last = message
      usage.steps++
      usage.input += message.usage.input_tokens
      usage.cache_read += message.usage.cache_read_input_tokens ?? 0
      usage.cache_write += message.usage.cache_creation_input_tokens ?? 0
      usage.output += message.usage.output_tokens
    }
    console.log('ask usage', JSON.stringify({ ...usage, stop: last?.stop_reason }))

    if (!last) throw new Error('the tool runner returned no message')
    if (last.stop_reason === 'refusal') return json({ error: 'refused' }, 422)
    if (last.stop_reason === 'tool_use') return json({ error: 'too_many_steps' }, 422)
    if (last.stop_reason === 'max_tokens') return json({ error: 'too_long' }, 422)
    const answer = last.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('\n')
      .trim()
    if (!answer) throw new Error(`empty answer (stop_reason ${last.stop_reason})`)
    return json({ answer })
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'rate_limited' }, 429)
    if (e instanceof Anthropic.AuthenticationError) return json({ error: 'ai_not_configured' }, 503)
    console.error('ask failed', e)
    return json({ error: 'ai_error' }, 502)
  }
})
