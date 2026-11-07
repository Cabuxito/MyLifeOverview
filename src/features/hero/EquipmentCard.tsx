import { useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { byCode, RARITY_COLOR, RARITY_LABEL, SLOT_COLUMN, type GameCatalog, type GameItem, type Hero, type SlotCode } from './heroLogic'

interface EquipmentCardProps {
  catalog: GameCatalog
  hero: Hero
  level: number
  owned: string[]
  saving: boolean
  onEquip: (slot: SlotCode, itemCode: string | null) => void
}

const RARITY_ORDER = ['legendary', 'epic', 'rare', 'common'] as const

/** Equipped gear per slot (locked slots show their level) and the item collection. */
export function EquipmentCard({ catalog, hero, level, owned, saving, onEquip }: EquipmentCardProps) {
  const [open, setOpen] = useState<SlotCode | null>(null)
  const ownedSet = new Set(owned)

  return (
    <section aria-label="Equipo" className="mx-5 rounded-3xl border border-line bg-surface p-5">
      <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Equipo</h2>
      <ul className="mt-3 grid grid-cols-3 gap-3">
        {catalog.slots.map((slot) => {
          const code = slot.code as SlotCode
          const locked = slot.min_level > level
          const equipped = hero[SLOT_COLUMN[code]]
          const item = equipped ? byCode(catalog.items, equipped) : null
          return (
            <li key={slot.code}>
              <button
                type="button"
                disabled={locked}
                onClick={() => setOpen(code)}
                className="flex w-full flex-col items-center rounded-2xl bg-bg p-3 text-center disabled:opacity-50"
                style={item ? { boxShadow: `inset 0 0 0 1.5px ${RARITY_COLOR[item.rarity]}` } : undefined}
                aria-label={locked ? `${slot.name}: se desbloquea en el nivel ${slot.min_level}` : `${slot.name}: ${item?.name ?? 'vacío'}`}
              >
                <span className="text-3xl" aria-hidden="true">
                  {locked ? '🔒' : (item?.icon ?? slot.icon)}
                </span>
                <span className="mt-1 text-xs font-semibold">{slot.name}</span>
                <span className="text-[10px] leading-tight text-muted">
                  {locked ? `Nivel ${slot.min_level}` : item ? `+${item.bonus_pct}% ${byCode(catalog.stats, item.stat).icon}` : 'Vacío'}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      <div className="mt-4 flex items-baseline justify-between">
        <p className="text-xs text-muted">Colección</p>
        <p className="text-xs text-muted tabular-nums">
          {owned.length} / {catalog.items.length}
        </p>
      </div>
      <ul className="mt-1.5 grid grid-cols-8 gap-1.5" aria-label="Colección de objetos">
        {sortByRarity(catalog.items).map((i) => (
          <li
            key={i.code}
            className={`flex aspect-square items-center justify-center rounded-lg text-base ${ownedSet.has(i.code) ? 'bg-surface-2' : 'bg-bg opacity-40'}`}
            aria-label={ownedSet.has(i.code) ? i.name : 'Objeto sin descubrir'}
          >
            <span aria-hidden="true">{ownedSet.has(i.code) ? i.icon : '❔'}</span>
          </li>
        ))}
      </ul>

      {open && (
        <BottomSheet open title={byCode(catalog.slots, open).name} onClose={() => setOpen(null)}>
          <EquipList
            catalog={catalog}
            items={sortByRarity(catalog.items.filter((i) => i.slot === open && ownedSet.has(i.code)))}
            equipped={hero[SLOT_COLUMN[open]]}
            saving={saving}
            onPick={(code) => {
              onEquip(open, code)
              setOpen(null)
            }}
          />
        </BottomSheet>
      )}
    </section>
  )
}

function sortByRarity(items: GameItem[]): GameItem[] {
  return [...items].sort((a, b) => RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity))
}

interface EquipListProps {
  catalog: GameCatalog
  items: GameItem[]
  equipped: string | null
  saving: boolean
  onPick: (itemCode: string | null) => void
}

function EquipList({ catalog, items, equipped, saving, onPick }: EquipListProps) {
  if (items.length === 0) {
    return <p className="pb-4 text-sm text-muted">Aún no tienes objetos para esta ranura. Vence jefes para conseguirlos.</p>
  }
  return (
    <ul className="space-y-2">
      {items.map((i) => {
        const stat = byCode(catalog.stats, i.stat)
        const isOn = i.code === equipped
        return (
          <li key={i.code}>
            <button
              type="button"
              disabled={saving}
              onClick={() => onPick(isOn ? null : i.code)}
              className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left ${isOn ? 'bg-surface-2 ring-2 ring-lime' : 'bg-bg'}`}
            >
              <span className="text-3xl" aria-hidden="true">
                {i.icon}
              </span>
              <span className="flex-1">
                <span className="block font-semibold">{i.name}</span>
                <span className="block text-xs" style={{ color: RARITY_COLOR[i.rarity] }}>
                  {RARITY_LABEL[i.rarity]} · +{i.bonus_pct}% {stat.icon} {stat.name}
                </span>
              </span>
              <span className="text-xs font-semibold text-muted">{isOn ? 'Quitar' : 'Equipar'}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
