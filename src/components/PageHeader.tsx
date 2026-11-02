import type { ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  eyebrow?: string
  action?: ReactNode
}

export function PageHeader({ title, eyebrow, action }: PageHeaderProps) {
  return (
    <header className="flex items-end justify-between gap-4 px-5 pt-6 pb-4">
      <div>
        {eyebrow && <p className="text-xs font-semibold tracking-wider text-muted uppercase">{eyebrow}</p>}
        <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
      </div>
      {action}
    </header>
  )
}
