import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { noteSignedInWithCode } from '../lock/lockStore'
import { authErrorMessage, OTP_MAX_LENGTH, OTP_MIN_LENGTH } from './authErrors'

const RESEND_COOLDOWN_S = 60
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type Step = 'email' | 'code'

export function LoginPage() {
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const id = setTimeout(() => setCooldown((s) => s - 1), 1000)
    return () => clearTimeout(id)
  }, [cooldown])

  const sendCode = async () => {
    const normalized = email.trim().toLowerCase()
    if (!EMAIL_RE.test(normalized)) {
      setError('Escribe un email válido.')
      return
    }
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.auth.signInWithOtp({
      email: normalized,
      options: { shouldCreateUser: true },
    })
    setBusy(false)
    if (err) {
      setError(authErrorMessage(err))
      return
    }
    setEmail(normalized)
    setCode('')
    setStep('code')
    setCooldown(RESEND_COOLDOWN_S)
  }

  const verify = async (token: string) => {
    if (token.length < OTP_MIN_LENGTH) {
      setError('Escribe el código completo que te llegó por email.')
      return
    }
    setBusy(true)
    setError(null)
    // The code proves who this is, so the app opens unlocked instead of asking for Face ID straight away. Noted before
    // the call because onAuthStateChange may swap this screen for the app before verifyOtp returns.
    noteSignedInWithCode(true)
    const { error: err } = await supabase.auth.verifyOtp({ email, token, type: 'email' })
    setBusy(false)
    // On success onAuthStateChange swaps this screen for the app.
    if (err) {
      noteSignedInWithCode(false)
      setError(authErrorMessage(err))
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    void (step === 'email' ? sendCode() : verify(code))
  }

  const onCodeChange = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, OTP_MAX_LENGTH)
    // The code length depends on the Supabase setting, so typing never submits on its own (a 6-digit guess cut
    // 8-digit codes short). A whole code arriving at once — pasted or filled in by iOS — is sent right away.
    const arrivedAtOnce = digits.length - code.length >= OTP_MIN_LENGTH
    setCode(digits)
    if (arrivedAtOnce && !busy) void verify(digits)
  }

  return (
    <main className="pt-safe pb-safe flex min-h-dvh flex-col justify-center px-6">
      <div className="mx-auto w-full max-w-sm">
        <img src="/logo.svg" alt="" className="mx-auto h-20 w-20 rounded-[22px] shadow-glow-lime" />
        <h1 className="font-display mt-6 text-center text-4xl font-bold tracking-tight">
          <span className="text-gradient">MyLife</span>
        </h1>
        <p className="mt-2 text-center text-muted">Tu vida, a un vistazo. Cada día un poco mejor.</p>

        <form onSubmit={onSubmit} className="mt-10 space-y-4" noValidate>
          {step === 'email' ? (
            <label className="block">
              <span className="text-sm font-medium text-muted">Email</span>
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@email.com"
                className="mt-1.5 w-full rounded-2xl border border-line bg-surface px-4 py-3.5 text-ink placeholder:text-muted/60 focus:border-cyan focus:outline-none"
              />
            </label>
          ) : (
            <>
              <p className="text-sm text-muted">
                Te hemos enviado un código a <b className="text-ink">{email}</b>. Escríbelo y pulsa «Entrar».
              </p>
              <label className="block">
                <span className="sr-only">Código</span>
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
              </label>
            </>
          )}

          {error && (
            <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-2xl bg-lime py-3.5 font-semibold text-bg shadow-glow-lime transition-opacity disabled:opacity-60"
          >
            {busy ? 'Un momento…' : step === 'email' ? 'Enviar código' : 'Entrar'}
          </button>

          {step === 'code' && (
            <div className="flex justify-between text-sm">
              <button
                type="button"
                onClick={() => {
                  setStep('email')
                  setError(null)
                }}
                className="text-muted"
              >
                Cambiar email
              </button>
              <button
                type="button"
                disabled={cooldown > 0 || busy}
                onClick={() => void sendCode()}
                className="text-cyan disabled:text-muted"
              >
                {cooldown > 0 ? `Reenviar en ${cooldown}s` : 'Reenviar código'}
              </button>
            </div>
          )}
        </form>
      </div>
    </main>
  )
}
