import { bossImage } from './heroLogic'
import type { HitFx } from './useBossHitFx'

interface BossArtProps {
  code: string
  name: string
  size: number
  defeated: boolean
  hit?: HitFx | null
}

/** Boss artwork: breathes while alive, shakes with a blue slash and the damage on a hit, fades when defeated. */
export function BossArt({ code, name, size, defeated, hit = null }: BossArtProps) {
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      {/* both keys follow the hit so its animations restart, with distinct prefixes: siblings must not share a key */}
      <div key={`art-${hit?.key ?? 0}`} className={`h-full w-full ${hit ? 'animate-boss-hit' : ''}`}>
        <img
          src={bossImage(code)}
          alt={name}
          width={size}
          height={size}
          className={`h-full w-full object-cover ${defeated ? 'animate-boss-defeat' : 'animate-boss-idle'}`}
          style={{ maskImage: 'radial-gradient(circle at 50% 45%, #000 55%, transparent 71%)' }}
        />
      </div>
      {hit && (
        <div key={`fx-${hit.key}`} className="pointer-events-none absolute inset-0" aria-hidden="true">
          <span
            className="animate-slash absolute top-1/2 left-[8%] h-[3px] w-[84%] origin-left rounded-full bg-system"
            style={{ boxShadow: '0 0 12px 3px rgb(77 163 255 / 0.9)' }}
          />
          <span className="animate-damage-float absolute top-[18%] right-0 left-0 text-center font-display text-2xl font-black text-ink [text-shadow:0_0_10px_rgb(77_163_255)]">
            −{hit.damage}
          </span>
        </div>
      )}
    </div>
  )
}
