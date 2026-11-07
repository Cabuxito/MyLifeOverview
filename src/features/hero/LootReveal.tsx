import { byCode, RARITY_COLOR, RARITY_LABEL, type GameCatalog } from './heroLogic'

/** Shown after claiming a boss: the item that dropped, or a note when the collection is already complete. */
export function LootReveal({ catalog, itemCode, onClose }: { catalog: GameCatalog; itemCode: string | null; onClose: () => void }) {
  const item = itemCode ? byCode(catalog.items, itemCode) : null
  const stat = item ? byCode(catalog.stats, item.stat) : null
  const slot = item ? byCode(catalog.slots, item.slot) : null
  const color = item ? RARITY_COLOR[item.rarity] : 'var(--color-lime)'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="loot-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-bg/80 px-8 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="animate-pop-in w-full max-w-xs rounded-3xl border bg-surface p-7 text-center"
        style={{ borderColor: color, boxShadow: `0 0 32px -8px ${color}` }}
      >
        <p className="text-sm font-semibold tracking-widest text-muted uppercase">¡Jefe derrotado!</p>
        {item && stat && slot ? (
          <>
            <p className="my-3 text-7xl" aria-hidden="true">
              {item.icon}
            </p>
            <p id="loot-title" className="text-lg font-bold">
              {item.name}
            </p>
            <p className="text-sm font-semibold" style={{ color }}>
              {RARITY_LABEL[item.rarity]} · {slot.name}
            </p>
            <p className="mt-2 text-sm text-muted">
              +{item.bonus_pct}% de daño con {stat.icon} {stat.name}
            </p>
          </>
        ) : (
          <>
            <p className="my-3 text-7xl" aria-hidden="true">
              🏆
            </p>
            <p id="loot-title" className="text-lg font-bold">
              ¡Colección completa!
            </p>
            <p className="mt-2 text-sm text-muted">Ya tienes todo el equipo. Te llevas la XP del jefe.</p>
          </>
        )}
        <button type="button" autoFocus onClick={onClose} className="mt-6 w-full rounded-2xl bg-lime py-3 font-semibold text-bg">
          ¡A por el siguiente!
        </button>
      </div>
    </div>
  )
}
