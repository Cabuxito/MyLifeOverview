/**
 * When this device last showed the hunter screen, so the next visit can replay what happened since ("Mientras no
 * estabas"). A per-device convenience: losing it only skips one replay.
 */
const storageKey = (userId: string) => `mylife.hero-last-seen.${userId}`

export function readHeroLastSeen(userId: string): string | null {
  try {
    const raw = localStorage.getItem(storageKey(userId))
    return raw && !Number.isNaN(Date.parse(raw)) ? raw : null
  } catch {
    return null
  }
}

export function writeHeroLastSeen(userId: string, at: Date): void {
  try {
    localStorage.setItem(storageKey(userId), at.toISOString())
  } catch {
    // storage unavailable (private mode): the next visit simply has no replay
  }
}
