import { describe, expect, it } from 'vitest'
import { ingestHealthUrl, runShortcutUrl, stepsProgress } from './stepsLogic'

describe('stepsLogic', () => {
  it('opens the Shortcut by its encoded name', () => {
    expect(runShortcutUrl('MyLife Pasos')).toBe('shortcuts://run-shortcut?name=MyLife%20Pasos')
  })

  it('builds the RPC endpoint without double slashes', () => {
    expect(ingestHealthUrl('https://abc.supabase.co/')).toBe('https://abc.supabase.co/rest/v1/rpc/ingest_health')
  })

  it('caps progress at the goal and treats missing steps as zero', () => {
    expect(stepsProgress(null)).toBe(0)
    expect(stepsProgress(5000)).toBe(0.5)
    expect(stepsProgress(25000)).toBe(1)
  })
})
