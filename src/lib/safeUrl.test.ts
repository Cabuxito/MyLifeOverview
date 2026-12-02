import { describe, expect, it } from 'vitest'
import { notificationTarget, safeExternalUrl } from './safeUrl'

describe('safeExternalUrl', () => {
  it('keeps https addresses', () => {
    expect(safeExternalUrl('https://accounts.google.com/o/oauth2/v2/auth?state=a.b')).toBe(
      'https://accounts.google.com/o/oauth2/v2/auth?state=a.b',
    )
    expect(safeExternalUrl('https://outlook.live.com/mail/')).toBe('https://outlook.live.com/mail/')
  })

  it('keeps http only on this computer, for the local stack', () => {
    expect(safeExternalUrl('http://localhost:5173/correo-conectado.html?ok=1')).toBe(
      'http://localhost:5173/correo-conectado.html?ok=1',
    )
    expect(safeExternalUrl('http://127.0.0.1:54321/x')).toBe('http://127.0.0.1:54321/x')
    expect(safeExternalUrl('http://[::1]:5173/')).toBe('http://[::1]:5173/')
    expect(safeExternalUrl('http://example.com/')).toBeNull()
    expect(safeExternalUrl('http://localhost.example.com/')).toBeNull()
  })

  it('refuses script, data and relative addresses and anything that is not a string', () => {
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull()
    expect(safeExternalUrl(' JavaScript:alert(1)')).toBeNull()
    expect(safeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull()
    expect(safeExternalUrl('/correo')).toBeNull()
    expect(safeExternalUrl('')).toBeNull()
    expect(safeExternalUrl(null)).toBeNull()
    expect(safeExternalUrl({ href: 'https://x.dk' })).toBeNull()
  })
})

describe('notificationTarget', () => {
  const origin = 'https://mylife.example'

  it('opens paths of the app', () => {
    expect(notificationTarget('/perfil', origin)).toBe('https://mylife.example/perfil')
    expect(notificationTarget('/dinero/metas?x=1', origin)).toBe('https://mylife.example/dinero/metas?x=1')
    expect(notificationTarget('https://mylife.example/cazador', origin)).toBe('https://mylife.example/cazador')
  })

  it('sends anything pointing elsewhere to the home screen', () => {
    expect(notificationTarget('https://evil.example/login', origin)).toBe('https://mylife.example/')
    expect(notificationTarget('//evil.example/login', origin)).toBe('https://mylife.example/')
    expect(notificationTarget('javascript:alert(1)', origin)).toBe('https://mylife.example/')
    expect(notificationTarget(undefined, origin)).toBe('https://mylife.example/')
    expect(notificationTarget('', origin)).toBe('https://mylife.example/')
  })
})
