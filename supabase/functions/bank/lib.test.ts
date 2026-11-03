import { createPublicKey, createVerify } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { apiJwt, consentValidUntil, derToPem, mapAccount, mapTransactions, pickBalance, signState, verifyState } from './lib'

describe('mapAccount', () => {
  it('keys accounts by identification_hash and keeps only the last 4 of the IBAN', () => {
    expect(
      mapAccount({ uid: 'u-1', identification_hash: 'h-1', name: ' Lønkonto ', currency: 'DKK', account_id: { iban: 'DK50 0040 0440 1162 4821' } }),
    ).toEqual({ external_uid: 'h-1', api_uid: 'u-1', name: 'Lønkonto', iban_last4: '4821', currency: 'DKK' })
    expect(mapAccount({ uid: 'u-2', currency: 'xx' })).toMatchObject({ external_uid: 'u-2', iban_last4: null, currency: 'DKK', name: null })
  })
})

describe('mapTransactions', () => {
  it('signs amounts by direction and picks the counterparty on the other side', () => {
    const [out, inn] = mapTransactions([
      {
        entry_reference: 'r1',
        transaction_amount: { amount: '250.50', currency: 'DKK' },
        credit_debit_indicator: 'DBIT',
        status: 'BOOK',
        booking_date: '2026-11-02',
        creditor: { name: 'NETTO 4521' },
        debtor: { name: 'Brian' },
        remittance_information: ['Dankort-nota', ' NETTO  4521 '],
      },
      {
        transaction_id: 't2',
        transaction_amount: { amount: '28650', currency: 'DKK' },
        credit_debit_indicator: 'CRDT',
        status: 'PDNG',
        value_date: '2026-11-01',
        debtor: { name: 'ACME ApS' },
      },
    ])
    expect(out).toEqual({
      external_id: 'r1',
      booking_date: '2026-11-02',
      amount: -250.5,
      currency: 'DKK',
      description: 'Dankort-nota NETTO 4521',
      counterparty: 'NETTO 4521',
      status: 'booked',
    })
    expect(inn).toMatchObject({ external_id: 't2', amount: 28650, counterparty: 'ACME ApS', status: 'pending', booking_date: '2026-11-01' })
  })

  it('gives reference-less duplicates distinct, stable ids and skips unusable rows', () => {
    const coffee = {
      transaction_amount: { amount: '45' },
      credit_debit_indicator: 'DBIT',
      status: 'BOOK',
      booking_date: '2026-11-02',
      remittance_information: ['Espresso House'],
    }
    const first = mapTransactions([coffee, coffee, { ...coffee, booking_date: null }, { ...coffee, transaction_amount: { amount: 'x' } }])
    expect(first).toHaveLength(2)
    expect(first[0].external_id).not.toBe(first[1].external_id)
    expect(mapTransactions([coffee, coffee]).map((r) => r.external_id)).toEqual(first.map((r) => r.external_id))
  })
})

describe('pickBalance', () => {
  it('prefers the available balance', () => {
    expect(
      pickBalance([
        { balance_type: 'CLBD', balance_amount: { amount: '100.00', currency: 'DKK' } },
        { balance_type: 'ITAV', balance_amount: { amount: '87.55', currency: 'DKK' } },
      ]),
    ).toEqual({ amount: 87.55, currency: 'DKK' })
    expect(pickBalance([{ balance_type: 'OTHR', balance_amount: { amount: '5' } }])).toEqual({ amount: 5, currency: 'DKK' })
    expect(pickBalance([])).toBeNull()
  })
})

describe('consentValidUntil', () => {
  const now = new Date('2026-11-03T12:00:00Z')
  it('uses the bank maximum, capped at 180 days', () => {
    expect(consentValidUntil(90 * 86400, now).toISOString()).toBe('2027-02-01T11:59:00.000Z')
    expect(consentValidUntil(400 * 86400, now).getTime()).toBe(now.getTime() + (180 * 86400 - 60) * 1000)
    expect(consentValidUntil(null, now).getTime()).toBe(now.getTime() + (90 * 86400 - 60) * 1000)
  })
})

describe('state', () => {
  it('round-trips the user id and rejects tampering, other secrets and expiry', async () => {
    const now = Date.now()
    const state = await signState('user-1', 'secret', now)
    expect(await verifyState(state, 'secret', now)).toBe('user-1')
    expect(await verifyState(state, 'other', now)).toBeNull()
    const [body, sig] = state.split('.')
    expect(await verifyState(`${body}x.${sig}`, 'secret', now)).toBeNull()
    expect(await verifyState(state, 'secret', now + 31 * 60 * 1000)).toBeNull()
    expect(await verifyState('garbage', 'secret', now)).toBeNull()
  })
})

describe('apiJwt', () => {
  it('signs an RS256 token Enable Banking can verify with the public key', async () => {
    const pair = await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['sign', 'verify'],
    )
    const pem = derToPem(await crypto.subtle.exportKey('pkcs8', pair.privateKey), 'PRIVATE KEY')
    const spki = derToPem(await crypto.subtle.exportKey('spki', pair.publicKey), 'PUBLIC KEY')
    const token = await apiJwt('app-123', pem, Date.UTC(2026, 10, 3) )
    const [head, body, sig] = token.split('.')
    const decode = (s: string) => JSON.parse(Buffer.from(s, 'base64url').toString())
    expect(decode(head)).toEqual({ typ: 'JWT', alg: 'RS256', kid: 'app-123' })
    expect(decode(body)).toMatchObject({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', exp: decode(body).iat + 3600 })
    const ok = createVerify('RSA-SHA256').update(`${head}.${body}`).verify(createPublicKey(spki), Buffer.from(sig, 'base64url'))
    expect(ok).toBe(true)
  })
})
