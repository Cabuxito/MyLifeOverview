import { byCode, RARITY_COLOR, RARITY_LABEL, type GameCatalog } from './heroLogic'
import { ItemArt } from './ItemArt'

/** A "System" window after claiming a portal: the item that dropped, or a note when the collection is complete. */
export function LootReveal({ catalog, itemCode, onClose }: { catalog: GameCatalog; itemCode: string | null; onClose: () => void }) {
  const item = itemCode ? byCode(catalog.items, itemCode) : null
  const stat = item ? byCode(catalog.stats, item.stat) : null
  const slot = item ? byCode(catalog.slots, item.slot) : null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="loot-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-bg/85 px-8 backdrop-blur-md"
      onClick={onClose}
    >
      <div className="system-window animate-system-open w-full max-w-xs rounded-2xl p-6 text-center">
        <p className="text-xs font-bold tracking-[0.25em] text-system uppercase">[ Sistema ]</p>
        <p className="mt-1 text-sm text-muted">Portal despejado.</p>
        {item && stat && slot ? (
          <>
            <ItemArt item={item} className="animate-pop-in mx-auto my-4 h-32 w-32 rounded-2xl" />
            <p className="text-xs text-muted">Has obtenido</p>
            <p id="loot-title" className="text-lg font-bold">
              {item.name}
            </p>
            <p className="text-sm font-semibold" style={{ color: RARITY_COLOR[item.rarity] }}>
              {RARITY_LABEL[item.rarity]} · {slot.name}
            </p>
            <p className="mt-2 text-sm text-muted">
              +{item.bonus_pct}% de daño con {stat.icon} {stat.name}
            </p>
          </>
        ) : (
          <>
            <p className="animate-pop-in my-4 text-7xl" aria-hidden="true">
              🏆
            </p>
            <p id="loot-title" className="text-lg font-bold">
              Colección completa
            </p>
            <p className="mt-2 text-sm text-muted">Ya tienes todo el equipo. Te llevas la XP del portal.</p>
          </>
        )}
        <button type="button" autoFocus onClick={onClose} className="mt-6 w-full rounded-xl bg-system py-3 font-semibold text-bg">
          Aceptar
        </button>
      </div>
    </div>
  )
}
