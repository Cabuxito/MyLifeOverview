export function greetingFor(date: Date): string {
  const h = date.getHours()
  if (h >= 5 && h < 12) return 'Buenos días'
  if (h >= 12 && h < 20) return 'Buenas tardes'
  return 'Buenas noches'
}

/** "brian.dev@x.com" → "Brian" — a friendly fallback until the profile has a display name. */
export function nameFromEmail(email: string | undefined): string {
  const local = email?.split('@')[0]?.split(/[._+-]/)[0] ?? ''
  return local ? local.charAt(0).toUpperCase() + local.slice(1) : ''
}
