import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { authErrorMessage, OTP_MAX_LENGTH, OTP_MIN_LENGTH } from '../auth/authErrors'

interface LockScreenProps {
  email: string | null | undefined
  onUnlock: (signal?: AbortSignal) => Promise<void>
  onUnlockedWithCode: () => void
}

/** "b•••@hotmail.com": enough to recognise the account without spelling it out on a locked screen. */
// oxlint-disable-next-line react/only-export-components -- tiny helper tested with the screen
export function maskEmail(email: string): string {
  const at = email.indexOf('@')
  if (at <= 0) return email
  return `${email[0]}•••${email.slice(at)}`
}

/**
 * Full-screen modal <dialog>: it opens in the top layer, so it covers an open bottom sheet too, and everything behind
 * it is inert until it closes.
 */
export function LockScreen({ email, onUnlock, onUnlockedWithCode }: LockScreenProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const attempt = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [withCode, setWithCode] = useState(false)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    // Chrome closes a modal on a second Escape even when cancel is prevented; a lock must not go away like that.
    const reopen = () => {
      if (!dialog.open && dialog.isConnected) dialog.showModal()
    }
    dialog.addEventListener('close', reopen)
    return () => dialog.removeEventListener('close', reopen)
  }, [])

  const tryUnlock = useCallback(
    async (auto: boolean) => {
      attempt.current?.abort()
      const controller = new AbortController()
      attempt.current = controller
      if (!auto) {
        setBusy(true)
        setError(null)
      }
      try {
        await onUnlock(controller.signal)
      } catch {
        // An automatic try may be refused because there was no tap; the button is right there, so stay quiet.
        if (!auto && !controller.signal.aborted) {
          setError('No se ha podido desbloquear. Vuelve a intentarlo o entra con un código del correo.')
        }
      } finally {
        if (attempt.current === controller) attempt.current = null
        if (!auto) setBusy(false)
      }
    },
    [onUnlock],
  )

  // Ask for Face ID as soon as the lock is on screen (or when the app comes back to the front).
  useEffect(() => {
    if (withCode) return
    let started = false
    const start = () => {
      if (started || document.visibilityState !== 'visible') return
      started = true
      void tryUnlock(true)
    }
    start()
    document.addEventListener('visibilitychange', start)
    return () => {
      document.removeEventListener('visibilitychange', start)
      attempt.current?.abort()
    }
  }, [tryUnlock, withCode])

  return (
    <dialog
      ref={ref}
      aria-label="MyLife está bloqueada"
      onCancel={(e) => e.preventDefault()}
      className="pt-safe pb-safe m-0 h-dvh max-h-none w-full max-w-none bg-bg p-0 text-ink backdrop:bg-bg"
    >
      <div className="mx-auto flex min-h-full w-full max-w-sm flex-col justify-center px-6">
        <img src="/logo.svg" alt="" className="mx-auto h-20 w-20 rounded-[22px] shadow-glow-lime" />
        <h1 className="font-display mt-6 text-center text-3xl font-bold tracking-tight">
          <span className="text-gradient">MyLife</span> está bloqueada
        </h1>

        {withCode && email ? (
          <CodeUnlock email={email} onDone={onUnlockedWithCode} onBack={() => setWithCode(false)} />
        ) : (
          <>
            <p className="mt-2 text-center text-muted">Desbloquéala con Face ID para ver tus datos.</p>
            <button
              type="button"
              onClick={() => void tryUnlock(false)}
              disabled={busy}
              className="mt-10 flex w-full items-center justify-center gap-2 rounded-2xl bg-lime py-3.5 font-semibold text-bg shadow-glow-lime disabled:opacity-60"
            >
              <span aria-hidden="true">🔓</span>
              {busy ? 'Comprobando…' : 'Desbloquear con Face ID'}
            </button>
            {error && (
              <p role="alert" className="mt-4 rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
                {error}
              </p>
            )}
            {email && (
              <button
                type="button"
                onClick={() => {
                  attempt.current?.abort()
                  setError(null)
                  setWithCode(true)
                }}
                className="mt-6 text-center text-sm text-cyan"
              >
                ¿No puedes usar Face ID? Entra con un código del correo
              </button>
            )}
          </>
        )}
      </div>
    </dialog>
  )
}

/** Same email code as the login, without signing out: the session, offline queue and notifications stay as they are. */
function CodeUnlock({ email, onDone, onBack }: { email: string; onDone: () => void; onBack: () => void }) {
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const sendCode = async () => {
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
    setBusy(false)
    if (err) setError(authErrorMessage(err))
    else setSent(true)
  }

  const verify = async (token: string) => {
    if (token.length < OTP_MIN_LENGTH) {
      setError('Escribe el código completo que te llegó por email.')
      return
    }
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.auth.verifyOtp({ email, token, type: 'email' })
    setBusy(false)
    if (err) setError(authErrorMessage(err))
    else onDone()
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    void (sent ? verify(code) : sendCode())
  }

  const onCodeChange = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, OTP_MAX_LENGTH)
    const arrivedAtOnce = digits.length - code.length >= OTP_MIN_LENGTH // pasted or filled in by iOS
    setCode(digits)
    if (arrivedAtOnce && !busy) void verify(digits)
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-4" noValidate>
      <p className="text-center text-sm text-muted">
        {sent ? (
          <>
            Te hemos enviado un código a <b className="text-ink">{maskEmail(email)}</b>.
          </>
        ) : (
          <>
            Te enviaremos un código a <b className="text-ink">{maskEmail(email)}</b>, el mismo que usas para entrar.
          </>
        )}
      </p>
      {sent && (
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          autoFocus
          value={code}
          onChange={(e) => onCodeChange(e.target.value)}
          placeholder={'•'.repeat(OTP_MIN_LENGTH)}
          aria-label="Código de acceso"
          className="w-full rounded-2xl border border-line bg-surface px-4 py-3.5 text-center font-mono text-2xl tracking-[0.5em] text-ink placeholder:text-muted/40 focus:border-cyan focus:outline-none"
        />
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-2xl bg-lime py-3.5 font-semibold text-bg shadow-glow-lime disabled:opacity-60"
      >
        {busy ? 'Un momento…' : sent ? 'Desbloquear' : 'Enviar código'}
      </button>
      <button type="button" onClick={onBack} className="w-full text-center text-sm text-muted">
        Volver a Face ID
      </button>
    </form>
  )
}
