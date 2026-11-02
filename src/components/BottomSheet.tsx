import { useEffect, useRef, type ReactNode } from 'react'
import { CloseIcon } from './icons'

interface BottomSheetProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}

/** Native <dialog> as an iOS-style bottom sheet: focus trap, Escape and backdrop-tap close for free. */
export function BottomSheet({ open, title, onClose, children }: BottomSheetProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      className="sheet pb-safe m-0 mt-auto w-full max-w-none bg-transparent p-0 text-ink backdrop:bg-black/60 sm:mx-auto sm:max-w-lg"
    >
      {open && (
        <div className="animate-sheet-up max-h-[88dvh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface px-5 pt-3 pb-6">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" aria-hidden="true" />
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Cerrar" className="-mr-1 rounded-full p-1.5 text-muted">
              <CloseIcon className="h-5 w-5" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  )
}
