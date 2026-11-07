import { auraColor, avatarImage } from './heroLogic'

const LEGEND_RING = 'conic-gradient(var(--color-lime), var(--color-cyan), var(--color-violet), var(--color-pink), var(--color-flame), var(--color-lime))'

/** The hunter's portrait inside its aura ring. */
export function HeroAvatar({ code, aura, size = 72 }: { code: string; aura: string; size?: number }) {
  const color = auraColor(aura)
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 rounded-full p-[3px]"
      style={{
        width: size,
        height: size,
        background: aura === 'legend' ? LEGEND_RING : color,
        boxShadow: aura === 'line' ? undefined : `0 0 ${Math.round(size / 3)}px -4px ${color}`,
      }}
    >
      <img src={avatarImage(code)} alt="" width={size} height={size} className="h-full w-full rounded-full bg-black object-cover" />
    </span>
  )
}
