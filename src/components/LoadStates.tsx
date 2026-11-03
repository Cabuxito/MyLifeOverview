export function ListSkeleton() {
  return (
    <div className="space-y-3 px-5" aria-busy="true" aria-label="Cargando">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-16 animate-pulse rounded-3xl bg-surface" />
      ))}
    </div>
  )
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="mx-5 rounded-3xl border border-danger/40 bg-surface p-5 text-center">
      <p className="font-medium">No se pudieron cargar los datos.</p>
      <button type="button" onClick={onRetry} className="mt-3 text-sm font-semibold text-cyan">
        Reintentar
      </button>
    </div>
  )
}
