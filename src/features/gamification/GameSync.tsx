import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { queryKeys } from '../../lib/queryKeys'
import { checkAchievements } from './achievements'
import { useProfile } from './useProfile'

/**
 * Keeps the game in step with real life without showing anything: the hunter lives on its own screen (/cazador), so
 * the day-to-day screens get no "+XP", hit or level-up notices. Whenever the server's XP total changes (and once on
 * start) it unlocks the achievements the data now qualifies for and marks the hunter's data stale, so the Cazador
 * screen is current when it is opened.
 */
export function GameSync() {
  const qc = useQueryClient()
  const { data: profile } = useProfile()
  const xpTotal = profile?.xp_total
  const checking = useRef(false)

  useEffect(() => {
    if (xpTotal === undefined || checking.current || !navigator.onLine) return
    checking.current = true
    checkAchievements()
      .then((codes) => {
        if (codes.length) {
          void qc.invalidateQueries({ queryKey: queryKeys.achievements })
          void qc.invalidateQueries({ queryKey: queryKeys.profile })
        }
      })
      .catch(() => {
        // Not critical: the next XP change will check again.
      })
      .finally(() => {
        checking.current = false
      })
  }, [xpTotal, qc])

  // Every XP event hits this week's boss (or climbs the tower past it), trains a stat and recharges the hunter's
  // energy on the server.
  useEffect(() => {
    if (xpTotal === undefined) return
    void qc.invalidateQueries({ queryKey: queryKeys.heroStats })
    void qc.invalidateQueries({ queryKey: queryKeys.heroBosses })
    void qc.invalidateQueries({ queryKey: queryKeys.heroChest })
    void qc.invalidateQueries({ queryKey: queryKeys.heroTower })
  }, [xpTotal, qc])

  return null
}
