import { FunctionsHttpError } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { BankError, startBankConnection, syncBank } from './bankApi'

const bank = vi.hoisted(() => ({ result: {} as { data?: unknown; error?: unknown } }))
vi.mock('../../lib/supabase', () => ({
  supabase: { functions: { invoke: () => Promise.resolve(bank.result) } },
}))

const httpError = (status: number, body: unknown) =>
  new FunctionsHttpError(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))

describe('bankApi', () => {
  it('returns the authorization URL', async () => {
    bank.result = { data: { url: 'https://bank.example/auth' }, error: null }
    await expect(startBankConnection()).resolves.toBe('https://bank.example/auth')
  })

  it('never hands anything but a web address to the link', async () => {
    for (const url of ['javascript:alert(1)', 'data:text/html,hola', 'http://bank.example/auth', undefined]) {
      bank.result = { data: { url }, error: null }
      await expect(startBankConnection()).rejects.toThrow(new BankError('No se pudo preparar la conexión.'))
    }
  })

  it('turns server error codes into Spanish messages', async () => {
    bank.result = { data: null, error: httpError(503, { error: 'bank_not_configured' }) }
    await expect(startBankConnection()).rejects.toThrow(new BankError('La conexión con el banco aún no está activada.'))
    bank.result = { data: null, error: httpError(502, { error: 'rate_limited', code: 'ASPSP_RATE_LIMIT_EXCEEDED' }) }
    await expect(syncBank()).rejects.toThrow('El banco limita las consultas')
  })

  it('falls back to a generic message for unknown or network errors', async () => {
    bank.result = { data: null, error: new Error('Failed to fetch') }
    await expect(syncBank()).rejects.toThrow('No se pudo contactar con el banco')
  })
})
