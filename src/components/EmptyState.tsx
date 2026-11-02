import type { ReactNode } from 'react'

interface EmptyStateProps {
  title: string
  children: ReactNode
}

export function EmptyState({ title, children }: EmptyStateProps) {
  return (
    <section className="mx-5 rounded-3xl border border-dashed border-line bg-surface/60 p-6 text-center">
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-2 text-sm leading-relaxed text-muted">{children}</div>
    </section>
  )
}
