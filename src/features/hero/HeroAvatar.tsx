import { auraColor } from './heroLogic'

const LEGEND_RING = 'conic-gradient(var(--color-lime), var(--color-cyan), var(--color-violet), var(--color-pink), var(--color-flame), var(--color-lime))'

/** The hero's emoji inside its aura ring. */
export function HeroAvatar({ emoji, aura, size = 72 }: { emoji: string; aura: string; size?: number }) {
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
      <span
        className="flex h-full w-full items-center justify-center rounded-full bg-surface-2 leading-none"
        style={{ fontSize: size * 0.5 }}
      >
        {emoji}
      </span>
    </span>
  )
}
