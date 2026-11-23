/** Daily step goal shown on the steps card. */
export const STEPS_GOAL = 10_000

/** Name the iOS Shortcut must have: the app opens it by name to sync. */
export const STEPS_SHORTCUT_NAME = 'MyLife Pasos'

export const runShortcutUrl = (name: string) => `shortcuts://run-shortcut?name=${encodeURIComponent(name)}`

/**
 * Endpoint the Shortcut posts to (PostgREST RPC public.ingest_health): steps plus, with an Apple Watch, sleep, resting
 * heart rate, HRV and active calories. The older steps-only ingest_steps keeps working for Shortcuts built before.
 */
export const ingestHealthUrl = (supabaseUrl: string) => `${supabaseUrl.replace(/\/+$/, '')}/rest/v1/rpc/ingest_health`

/** 0..1 progress towards the goal. */
export const stepsProgress = (steps: number | null, goal = STEPS_GOAL) => Math.min(1, (steps ?? 0) / goal)

export interface StepsSyncStatus {
  connected: boolean
  last_sync_at: string | null
}
