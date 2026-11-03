import { describe, expect, it } from 'vitest'
import { isIos, shouldShowInstallHint, type PlatformInfo } from './platform'

const SAFARI_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const CHROME_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1'
const IPAD_DESKTOP_MODE =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'
const WINDOWS_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

const info = (userAgent: string, extra: Partial<PlatformInfo> = {}): PlatformInfo => ({
  userAgent,
  maxTouchPoints: 0,
  standalone: false,
  ...extra,
})

describe('isIos', () => {
  it('detects iPhone and iPadOS in desktop mode', () => {
    expect(isIos(info(SAFARI_IPHONE, { maxTouchPoints: 5 }))).toBe(true)
    expect(isIos(info(IPAD_DESKTOP_MODE, { maxTouchPoints: 5 }))).toBe(true)
  })

  it('does not treat a Mac without touch or Windows as iOS', () => {
    expect(isIos(info(IPAD_DESKTOP_MODE))).toBe(false)
    expect(isIos(info(WINDOWS_CHROME))).toBe(false)
  })
})

describe('shouldShowInstallHint', () => {
  it('shows only in iOS Safari when not installed', () => {
    expect(shouldShowInstallHint(info(SAFARI_IPHONE, { maxTouchPoints: 5 }))).toBe(true)
  })

  it('hides when already running as an installed app', () => {
    expect(shouldShowInstallHint(info(SAFARI_IPHONE, { maxTouchPoints: 5, standalone: true }))).toBe(false)
  })

  it('hides in other iOS browsers and on desktop', () => {
    expect(shouldShowInstallHint(info(CHROME_IPHONE, { maxTouchPoints: 5 }))).toBe(false)
    expect(shouldShowInstallHint(info(WINDOWS_CHROME))).toBe(false)
  })
})
