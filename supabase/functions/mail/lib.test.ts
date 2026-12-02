import { describe, expect, it } from 'vitest'
import {
  authUrl,
  byNewest,
  decodeEntities,
  gmailBodyText,
  graphBodyText,
  htmlToText,
  isValidMessageId,
  mapGmailMessage,
  mapGraphMessage,
  MAX_BODY_CHARS,
  parseAddress,
  signState,
  tidyText,
  verifyState,
} from './lib'

const b64url = (text: string) => Buffer.from(text, 'utf8').toString('base64url')

describe('authUrl', () => {
  it('asks Google for an offline refresh token with only the gmail.modify scope', () => {
    const url = new URL(authUrl('google', 'cid', 'https://x.supabase.co/functions/v1/mail/callback', 'st'))
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth')
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: 'cid',
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/gmail.modify',
      access_type: 'offline',
      prompt: 'consent',
      state: 'st',
    })
  })

  it('uses the personal-accounts endpoint and offline_access for Microsoft', () => {
    const url = new URL(authUrl('microsoft', 'mid', 'https://cb', 'st'))
    expect(url.origin + url.pathname).toBe('https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize')
    expect(url.searchParams.get('scope')).toBe('offline_access User.Read Mail.ReadWrite')
    expect(url.searchParams.get('response_mode')).toBe('query')
  })
})

describe('parseAddress', () => {
  it('splits names and addresses', () => {
    expect(parseAddress('"Ana López" <Ana@Example.DK>')).toEqual({ name: 'Ana López', email: 'ana@example.dk' })
    expect(parseAddress('Netflix <info@mailer.netflix.com>')).toEqual({ name: 'Netflix', email: 'info@mailer.netflix.com' })
    expect(parseAddress('<solo@x.dk>')).toEqual({ name: null, email: 'solo@x.dk' })
    expect(parseAddress('bare@x.dk')).toEqual({ name: null, email: 'bare@x.dk' })
    expect(parseAddress('')).toEqual({ name: null, email: null })
  })
})

describe('htmlToText', () => {
  it('keeps the words and line breaks and drops markup, scripts and styles', () => {
    const html = `<html><head><style>p{color:red}</style><title>x</title></head><body>
      <script>alert(1)</script><p>Hola&nbsp;Brian,</p><p>Tu pedido <b>#123</b> &amp; más:</p>
      <ul><li>Uno</li><li>Dos</li></ul><img src="https://track/pixel.gif"><br>Gracias &#8212; &#x1F600;</body></html>`
    // the empty line is where the (dropped) image stood, ended by the <br>
    expect(htmlToText(html)).toBe('Hola Brian,\nTu pedido #123 & más:\n• Uno\n• Dos\n\nGracias — 😀')
  })

  it('caps very long mail', () => {
    expect(htmlToText(`<p>${'a'.repeat(MAX_BODY_CHARS + 50)}</p>`)).toHaveLength(MAX_BODY_CHARS + 1)
  })

  it('treats no-break spaces like spaces', () => {
    const nbsp = String.fromCharCode(0xa0)
    expect(tidyText(`Hola${nbsp}${nbsp} Brian \t${nbsp}\n${nbsp}adiós`)).toBe('Hola Brian\nadiós')
  })

  it('leaves unknown entities alone', () => {
    expect(decodeEntities('a &bogus; b &#0; c')).toBe('a &bogus; b &#0; c')
  })
})

describe('Gmail', () => {
  const message = {
    id: '18c2a1f0e9b7d6a5',
    threadId: '18c2a1f0e9b7d6a4',
    labelIds: ['INBOX', 'UNREAD', 'IMPORTANT'],
    snippet: 'Tu factura de noviembre &amp; más',
    internalDate: String(Date.UTC(2026, 10, 3, 9, 30)),
    payload: {
      mimeType: 'multipart/alternative',
      headers: [
        { name: 'From', value: 'Norlys <kundeservice@norlys.dk>' },
        { name: 'subject', value: ' Din regning ' },
      ],
      parts: [
        { mimeType: 'text/html', body: { data: b64url('<p>Hej <b>Brian</b></p>') } },
        { mimeType: 'text/plain', body: { data: b64url('Hej Brian\r\n\r\n\r\nBeløb: 323,60 kr') } },
      ],
    },
  }

  it('maps the metadata', () => {
    expect(mapGmailMessage(message, 'acc-1', 'brian@gmail.example')).toEqual({
      id: '18c2a1f0e9b7d6a5',
      account_id: 'acc-1',
      provider: 'google',
      from_name: 'Norlys',
      from_email: 'kundeservice@norlys.dk',
      subject: 'Din regning',
      snippet: 'Tu factura de noviembre & más',
      received_at: '2026-11-03T09:30:00.000Z',
      unread: true,
      important: true,
      web_url: 'https://mail.google.com/mail/?authuser=brian%40gmail.example#all/18c2a1f0e9b7d6a4',
    })
    expect(mapGmailMessage({ id: 'x', threadId: 'y', labelIds: ['INBOX'] }, 'a', 'b@gmail.com')).toMatchObject({
      subject: '(sin asunto)',
      unread: false,
      important: false,
      from_email: null,
    })
  })

  it('prefers the plain-text part and decodes UTF-8', () => {
    expect(gmailBodyText(message.payload)).toBe('Hej Brian\n\nBeløb: 323,60 kr')
  })

  it('falls back to the HTML part, also when nested, and skips attachments', () => {
    const payload = {
      mimeType: 'multipart/mixed',
      parts: [
        { mimeType: 'multipart/alternative', parts: [{ mimeType: 'text/html', body: { data: b64url('<div>Solo&nbsp;HTML</div>') } }] },
        { mimeType: 'text/plain', body: { size: 1200 } }, // an attachment: no inline data
      ],
    }
    expect(gmailBodyText(payload)).toBe('Solo HTML')
    expect(gmailBodyText(undefined)).toBe('')
  })
})

describe('Microsoft Graph', () => {
  it('maps a message and reads "Focused" as important', () => {
    const item = mapGraphMessage(
      {
        id: 'AQMkADAwATM0MDAAMS1iNTcwLWI2NTEtMDACLTAwCgBGAAAD',
        subject: null,
        bodyPreview: 'Hola,\r\n  ¿quedamos   mañana?',
        receivedDateTime: '2026-11-03T08:00:00Z',
        isRead: false,
        inferenceClassification: 'focused',
        webLink: 'https://outlook.live.com/owa/?ItemID=abc',
        from: { emailAddress: { name: 'mikkel@hotmail.com', address: 'Mikkel@Hotmail.com' } },
      },
      'acc-2',
    )
    expect(item).toMatchObject({
      provider: 'microsoft',
      subject: '(sin asunto)',
      snippet: 'Hola, ¿quedamos mañana?',
      unread: true,
      important: true,
      from_name: null, // the "name" was only the address again
      from_email: 'mikkel@hotmail.com',
      received_at: '2026-11-03T08:00:00.000Z',
    })
    expect(mapGraphMessage({ id: 'x', isRead: true, inferenceClassification: 'other' }, 'a')).toMatchObject({
      unread: false,
      important: false,
      web_url: 'https://outlook.live.com/mail/',
    })
  })

  it('reads text and HTML bodies', () => {
    expect(graphBodyText({ id: 'x', body: { contentType: 'text', content: 'Linea 1\r\n\r\n\r\nLinea 2' } })).toBe('Linea 1\n\nLinea 2')
    expect(graphBodyText({ id: 'x', body: { contentType: 'html', content: '<p>Hola</p><p>Adiós</p>' } })).toBe('Hola\nAdiós')
  })
})

describe('message ids and ordering', () => {
  it('accepts provider ids and refuses anything that could change a URL', () => {
    expect(isValidMessageId('18c2a1f0e9b7d6a5')).toBe(true)
    expect(isValidMessageId('AAMkAGI2TG93AAA=')).toBe(true)
    expect(isValidMessageId('../../me/sendMail')).toBe(false)
    expect(isValidMessageId('abc?x=1')).toBe(false)
    expect(isValidMessageId(42)).toBe(false)
  })

  it('sorts newest first', () => {
    const a = { received_at: '2026-11-01T10:00:00.000Z' }
    const b = { received_at: '2026-11-03T10:00:00.000Z' }
    expect([a, b].sort(byNewest as never)).toEqual([b, a])
  })
})

describe('state', () => {
  it('round-trips user and provider and rejects tampering, other secrets and expiry', async () => {
    const now = Date.UTC(2026, 10, 3)
    const state = await signState('user-1', 'microsoft', 'secret', now)
    expect(await verifyState(state, 'secret', now + 60_000)).toEqual({ userId: 'user-1', provider: 'microsoft' })
    expect(await verifyState(state, 'other', now)).toBeNull()
    expect(await verifyState(state, 'secret', now + 31 * 60_000)).toBeNull()
    const [body, sig] = state.split('.')
    expect(await verifyState(`${body}x.${sig}`, 'secret', now)).toBeNull()
    expect(await verifyState('garbage', 'secret', now)).toBeNull()
  })
})
