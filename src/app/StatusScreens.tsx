export function SplashScreen() {
  return (
    <div className="flex min-h-dvh items-center justify-center" aria-busy="true" aria-label="Cargando">
      <img src="/logo.svg" alt="" className="h-16 w-16 animate-pulse rounded-[18px]" />
    </div>
  )
}

export function ConfigMissingScreen() {
  return (
    <main className="pt-safe flex min-h-dvh flex-col justify-center px-6">
      <div className="mx-auto max-w-sm rounded-2xl border border-flame/40 bg-surface p-5">
        <h1 className="text-lg font-semibold">Falta configurar Supabase</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Define <code className="text-ink">VITE_SUPABASE_URL</code> y{' '}
          <code className="text-ink">VITE_SUPABASE_PUBLISHABLE_KEY</code> en <code className="text-ink">.env.local</code>{' '}
          (desarrollo) o en las variables de entorno de Vercel, y vuelve a compilar.
        </p>
      </div>
    </main>
  )
}
