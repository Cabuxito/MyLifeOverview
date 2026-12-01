import { FunctionsHttpError } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { startMailConnection } from './mailApi'

const mail = vi.hoisted(() => ({ result: {} as { data?: unknown; error?: unknown } }))
vi.mock('../../lib/supabase', () => ({
  supabase: { functions: { invoke: () => Promise.resolve(mail.result) } },
}))

const httpError = (status: number, body: unknown) =>
  new FunctionsHttpError(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))

describe('startMailConnection', () => {
  it('returns the Google / Microsoft authorization URL', async () => {
    mail.result = { data: { url: 'https://accounts.google.com/o/oauth2/v2/auth?state=a.b' }, error: null }
    await expect(startMailConnection('google')).resolves.toBe('https://accounts.google.com/o/oauth2/v2/auth?state=a.b')
  })

  it('never hands anything but a web address to the link', async () => {
    for (const url of ['javascript:alert(1)', 'data:text/html,hola', 'http://login.example/authorize', undefined]) {
      mail.result = { data: { url }, error: null }
      await expect(startMailConnection('microsoft')).rejects.toMatchObject({
        code: 'invalid_url',
        message: 'No se pudo preparar la conexión.',
      })
    }
  })

  it('turns server error codes into Spanish messages', async () => {
    mail.result = { data: null, error: httpError(503, { error: 'provider_not_configured' }) }
    await expect(startMailConnection('google')).rejects.toMatchObject({
      code: 'provider_not_configured',
      message: 'La conexión con este correo aún no está activada.',
    })
  })
})
