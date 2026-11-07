import { useState, type FormEvent } from 'react'
import { HeroAvatar } from './HeroAvatar'
import { avatarImage, classImage, type GameCatalog, type Hero } from './heroLogic'

export interface HeroFormValues {
  name: string
  avatar_code: string
  aura_code: string
  class_code: string | null
}

interface HeroFormProps {
  catalog: GameCatalog
  level: number
  /** null when creating */
  hero: Hero | null
  pending: boolean
  error: boolean
  onSubmit: (values: HeroFormValues) => void
}

/** Name, look and (from its level on) class. Locked options show the level that opens them. */
export function HeroForm({ catalog, level, hero, pending, error, onSubmit }: HeroFormProps) {
  const avatars = catalog.cosmetics.filter((c) => c.kind === 'avatar')
  const auras = catalog.cosmetics.filter((c) => c.kind === 'aura')
  const [name, setName] = useState(hero?.name ?? '')
  const [avatar, setAvatar] = useState(hero?.avatar_code ?? avatars[0].code)
  const [aura, setAura] = useState(hero?.aura_code ?? auras[0].code)
  const [klass, setKlass] = useState<string | null>(hero?.class_code ?? null)

  const auraValue = auras.find((a) => a.code === aura)!.value

  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSubmit({ name: name.trim(), avatar_code: avatar, aura_code: aura, class_code: klass })
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="flex justify-center py-1">
        <HeroAvatar code={avatar} aura={auraValue} size={112} />
      </div>

      <label className="block">
        <span className="text-sm font-medium text-muted">Nombre de cazador</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={24}
          required
          placeholder="Ej. Ana la Constante"
          className="mt-1.5 w-full rounded-2xl border border-line bg-bg px-4 py-3 focus:border-cyan focus:outline-none"
        />
      </label>

      <fieldset>
        <legend className="text-sm font-medium text-muted">Aspecto</legend>
        <div className="mt-2 grid grid-cols-5 gap-2">
          {avatars.map((a) => {
            const locked = a.min_level > level
            return (
              <button
                key={a.code}
                type="button"
                disabled={locked}
                onClick={() => setAvatar(a.code)}
                aria-pressed={avatar === a.code}
                aria-label={locked ? `${a.name}, se desbloquea en el nivel ${a.min_level}` : a.name}
                className={`relative aspect-square overflow-hidden rounded-2xl bg-black ${
                  avatar === a.code ? 'ring-2 ring-system' : ''
                }`}
              >
                <img
                  src={avatarImage(a.code)}
                  alt=""
                  width={64}
                  height={64}
                  className={`h-full w-full object-cover ${locked ? 'opacity-30 grayscale' : ''}`}
                />
                {locked && (
                  <span className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
                    <span className="text-base">🔒</span>
                    <span className="text-[10px] font-semibold text-ink">Nv {a.min_level}</span>
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-medium text-muted">Aura</legend>
        <div className="mt-2 flex flex-wrap gap-3">
          {auras.map((a) => {
            const locked = a.min_level > level
            return (
              <button
                key={a.code}
                type="button"
                disabled={locked}
                onClick={() => setAura(a.code)}
                aria-pressed={aura === a.code}
                aria-label={locked ? `${a.name}, se desbloquea en el nivel ${a.min_level}` : a.name}
                className={`flex flex-col items-center gap-1 rounded-2xl p-1.5 ${aura === a.code ? 'bg-surface-2 ring-2 ring-system' : ''} disabled:opacity-40`}
              >
                {locked ? (
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-bg text-sm" aria-hidden="true">
                    🔒
                  </span>
                ) : (
                  <HeroAvatar code={avatar} aura={a.value} size={36} />
                )}
                <span className="text-[10px] font-semibold text-muted">{locked ? `Nv ${a.min_level}` : a.name}</span>
              </button>
            )
          })}
        </div>
      </fieldset>

      {hero && (
        <fieldset>
          <legend className="text-sm font-medium text-muted">Clase</legend>
          <div className="mt-2 space-y-2">
            {catalog.classes.map((c) => {
              const locked = c.min_level > level
              const stat = catalog.stats.find((s) => s.code === c.stat)!
              return (
                <button
                  key={c.code}
                  type="button"
                  disabled={locked}
                  onClick={() => setKlass(c.code)}
                  aria-pressed={klass === c.code}
                  className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left ${
                    klass === c.code ? 'bg-surface-2 ring-2 ring-system' : 'bg-bg'
                  } disabled:opacity-40`}
                >
                  {locked ? (
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center text-2xl" aria-hidden="true">
                      🔒
                    </span>
                  ) : (
                    <img src={classImage(c.code)} alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-full bg-black" />
                  )}
                  <span className="flex-1">
                    <span className="block font-semibold">{c.name}</span>
                    <span className="block text-xs text-muted">
                      {locked ? `Se desbloquea en el nivel ${c.min_level}` : `${c.description} +${c.bonus_pct}% ${stat.icon}`}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </fieldset>
      )}

      {error && (
        <p role="alert" className="text-sm text-danger">
          No se pudo guardar. Inténtalo de nuevo.
        </p>
      )}
      <button
        type="submit"
        disabled={!name.trim() || pending}
        className="w-full rounded-2xl bg-system py-3 font-semibold text-bg disabled:opacity-40"
      >
        {pending ? 'Guardando…' : hero ? 'Guardar' : 'Aceptar y despertar'}
      </button>
    </form>
  )
}
