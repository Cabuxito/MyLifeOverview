import { useCallback, useEffect, useRef, useState } from 'react'

const STORAGE_KEY = 'mylife.restTimer'

interface TimerState {
  endsAt: number
  total: number
}

function load(): TimerState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? (JSON.parse(raw) as TimerState) : null
    return parsed && parsed.endsAt > Date.now() ? parsed : null
  } catch {
    return null
  }
}

function save(state: TimerState | null) {
  try {
    if (state) localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Private mode: the timer still works, it just won't survive a reload.
  }
}

function beep(ctx: AudioContext | null) {
  if (!ctx) return
  for (const [i, freq] of [880, 1320].entries()) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.18)
    gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + i * 0.18 + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.16)
    osc.connect(gain).connect(ctx.destination)
    osc.start(ctx.currentTime + i * 0.18)
    osc.stop(ctx.currentTime + i * 0.18 + 0.18)
  }
}

/** Rest countdown that survives switching apps (end time is persisted) and beeps when it finishes. */
export function useRestTimer() {
  const [state, setState] = useState<TimerState | null>(load)
  const [now, setNow] = useState(() => Date.now())
  const [justFinished, setJustFinished] = useState(false)
  const audio = useRef<AudioContext | null>(null)

  useEffect(() => {
    if (!state) return
    const id = setInterval(() => {
      const t = Date.now()
      setNow(t)
      if (t >= state.endsAt) {
        beep(audio.current)
        setState(null)
        save(null)
        setJustFinished(true)
      }
    }, 250)
    return () => clearInterval(id)
  }, [state])

  useEffect(() => {
    if (!justFinished) return
    const id = setTimeout(() => setJustFinished(false), 4000)
    return () => clearTimeout(id)
  }, [justFinished])

  const start = useCallback((seconds: number) => {
    // iOS only allows audio that was unlocked by a user gesture; start() is always called from a tap.
    try {
      audio.current ??= new AudioContext()
      void audio.current.resume()
    } catch {
      audio.current = null
    }
    const next = { endsAt: Date.now() + seconds * 1000, total: seconds }
    save(next)
    setNow(Date.now())
    setJustFinished(false)
    setState(next)
  }, [])

  const add = useCallback((seconds: number) => {
    setState((cur) => {
      if (!cur) return cur
      const next = { endsAt: cur.endsAt + seconds * 1000, total: cur.total + seconds }
      save(next)
      return next
    })
  }, [])

  const stop = useCallback(() => {
    save(null)
    setState(null)
  }, [])

  const remaining = state ? Math.max(0, Math.ceil((state.endsAt - now) / 1000)) : 0
  return { running: state !== null, remaining, total: state?.total ?? 0, justFinished, start, add, stop }
}

export function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
