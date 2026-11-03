export interface PlatformInfo {
  userAgent: string
  maxTouchPoints: number
  standalone: boolean
}

export function readPlatform(): PlatformInfo {
  const nav = navigator as Navigator & { standalone?: boolean }
  return {
    userAgent: nav.userAgent,
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    standalone: nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true,
  }
}

export function isIos({ userAgent, maxTouchPoints }: PlatformInfo): boolean {
  // iPadOS reports itself as Macintosh; touch support tells them apart.
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
}

/** iOS only allows "Add to Home Screen" (and web push) from Safari, so only nudge Safari users. */
export function shouldShowInstallHint(info: PlatformInfo): boolean {
  if (info.standalone || !isIos(info)) return false
  const otherIosBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(info.userAgent)
  return !otherIosBrowser
}
