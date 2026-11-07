import { itemImage, RARITY_COLOR, type GameItem } from './heroLogic'

/** An item's artwork in a dark inventory slot framed by its rarity colour; `className` sets its size. */
export function ItemArt({ item, className }: { item: GameItem; className: string }) {
  const color = RARITY_COLOR[item.rarity]
  return (
    <img
      src={itemImage(item.code)}
      alt=""
      aria-hidden="true"
      width={192}
      height={192}
      className={`aspect-square shrink-0 rounded-xl bg-black ${className}`}
      style={{ border: `1.5px solid ${color}`, boxShadow: `0 0 14px -5px ${color}` }}
    />
  )
}
