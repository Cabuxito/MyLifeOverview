// Guards for addresses the app did not write itself: links handed back by the Edge Functions (bank and mail
// authorization pages, "open in Gmail / Outlook") and the target of a tapped push notification.

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * `raw` as a web address that is safe to open in a new tab: https, or http on this computer (the local stack).
 * Anything else (`javascript:`, `data:`, a relative path, plain http to another host) is null.
 */
export function safeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  try {
    const url = new URL(raw)
    if (url.protocol === 'https:' || (url.protocol === 'http:' && LOOPBACK.has(url.hostname))) return url.href
  } catch {
    // not an absolute URL
  }
  return null
}

/** Where a tapped notification leads: a page of this app. A target on another origin opens the home screen. */
export function notificationTarget(raw: unknown, origin: string): string {
  const home = new URL('/', origin).href
  if (typeof raw !== 'string' || raw === '') return home
  try {
    const url = new URL(raw, origin)
    return url.origin === new URL(origin).origin ? url.href : home
  } catch {
    return home
  }
}
