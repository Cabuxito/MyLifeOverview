import { useState } from 'react'

/** A labelled value with a "Copiar" button, for setting up iOS Shortcuts. */
export function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="rounded-2xl bg-bg p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</span>
        <button
          type="button"
          onClick={() => void navigator.clipboard.writeText(value).then(() => setCopied(true))}
          className="rounded-lg bg-surface-2 px-2.5 py-1 text-xs font-semibold text-cyan"
        >
          {copied ? 'Copiado ✓' : 'Copiar'}
        </button>
      </div>
      <p className="mt-1 font-mono text-xs break-all">{value}</p>
    </div>
  )
}
