import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../app/auth'
import { PageHeader } from '../../components/PageHeader'
import { queryKeys } from '../../lib/queryKeys'
import { supabase } from '../../lib/supabase'
import { unwrap } from '../../lib/supabaseResult'
import { levelProgress, titleForLevel } from '../gamification/levels'
import { useProfile, type Profile } from '../gamification/useProfile'
import { buildExport, saveExport } from '../../lib/exportData'
import { LockSettingsCard } from '../lock/LockSettingsCard'
import { AchievementsSection } from './AchievementsSection'

export function ProfilePage() {
  const { session, signOut } = useAuth()
  const { data: profile } = useProfile()

  return (
    <>
      <PageHeader title="Perfil" />
      <div className="space-y-4">
        {profile && (
          <section className="mx-5 flex items-center gap-4 rounded-3xl border border-line bg-surface p-5">
            <div className="text-gradient font-display text-5xl font-black">{levelProgress(profile.xp_total).level}</div>
            <div>
              <p className="font-semibold">{titleForLevel(profile.level)}</p>
              <p className="text-sm text-muted">{profile.xp_total.toLocaleString('es-ES')} XP en total</p>
            </div>
          </section>
        )}

        <AchievementsSection />

        <Link
          to="/heroe"
          className="mx-5 flex items-center gap-3 rounded-3xl border border-line bg-surface p-5 active:bg-surface-2"
        >
          <span className="text-2xl" aria-hidden="true">
            ⚔️
          </span>
          <span className="flex-1">
            <span className="block font-semibold">Tu héroe</span>
            <span className="text-sm text-muted">Jefe semanal, equipo, clase y próximas metas</span>
          </span>
          <span className="text-muted" aria-hidden="true">
            ›
          </span>
        </Link>

        <Link
          to="/recordatorios"
          className="mx-5 flex items-center gap-3 rounded-3xl border border-line bg-surface p-5 active:bg-surface-2"
        >
          <span className="text-2xl" aria-hidden="true">
            🔔
          </span>
          <span className="flex-1">
            <span className="block font-semibold">Recordatorios y notificaciones</span>
            <span className="text-sm text-muted">Gimnasio, check-in, facturas… avisos en tu iPhone</span>
          </span>
          <span className="text-muted" aria-hidden="true">
            ›
          </span>
        </Link>

        <Link
          to="/descubrimientos"
          className="mx-5 flex items-center gap-3 rounded-3xl border border-line bg-surface p-5 active:bg-surface-2"
        >
          <span className="text-2xl" aria-hidden="true">
            💡
          </span>
          <span className="flex-1">
            <span className="block font-semibold">Descubrimientos</span>
            <span className="text-sm text-muted">Qué relación hay entre tu sueño, entrenos, hábitos y gastos</span>
          </span>
          <span className="text-muted" aria-hidden="true">
            ›
          </span>
        </Link>

        <Link
          to="/personas"
          className="mx-5 flex items-center gap-3 rounded-3xl border border-line bg-surface p-5 active:bg-surface-2"
        >
          <span className="text-2xl" aria-hidden="true">
            👥
          </span>
          <span className="flex-1">
            <span className="block font-semibold">Personas y cumpleaños</span>
            <span className="text-sm text-muted">Avisos de cumpleaños y a quién hace tiempo que no llamas</span>
          </span>
          <span className="text-muted" aria-hidden="true">
            ›
          </span>
        </Link>

        <Link
          to="/documentos"
          className="mx-5 flex items-center gap-3 rounded-3xl border border-line bg-surface p-5 active:bg-surface-2"
        >
          <span className="text-2xl" aria-hidden="true">
            🗂️
          </span>
          <span className="flex-1">
            <span className="block font-semibold">Documentos</span>
            <span className="text-sm text-muted">Pasaporte, carné, seguros… con aviso antes de que caduquen</span>
          </span>
          <span className="text-muted" aria-hidden="true">
            ›
          </span>
        </Link>

        <Link
          to="/siri"
          className="mx-5 flex items-center gap-3 rounded-3xl border border-line bg-surface p-5 active:bg-surface-2"
        >
          <span className="text-2xl" aria-hidden="true">
            🎙️
          </span>
          <span className="flex-1">
            <span className="block font-semibold">Siri y Atajos</span>
            <span className="text-sm text-muted">«Oye Siri, apunta en MyLife»: tareas, agua, peso, hábitos…</span>
          </span>
          <span className="text-muted" aria-hidden="true">
            ›
          </span>
        </Link>

        <Link
          to="/correo"
          className="mx-5 flex items-center gap-3 rounded-3xl border border-line bg-surface p-5 active:bg-surface-2"
        >
          <span className="text-2xl" aria-hidden="true">
            📬
          </span>
          <span className="flex-1">
            <span className="block font-semibold">Correo</span>
            <span className="text-sm text-muted">Gmail y Hotmail en una bandeja, con no leídos en «Hoy»</span>
          </span>
          <span className="text-muted" aria-hidden="true">
            ›
          </span>
        </Link>

        {profile && <ProfileForm key={profile.id} profile={profile} />}

        <LockSettingsCard />

        <ExportSection />

        <section className="mx-5 rounded-3xl border border-line bg-surface p-5">
          <p className="text-sm text-muted">Sesión iniciada como</p>
          <p className="mt-0.5 font-medium break-all">{session?.user.email}</p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-5 w-full rounded-2xl border border-line py-3 font-medium text-danger active:bg-surface-2"
          >
            Cerrar sesión
          </button>
        </section>
      </div>
    </>
  )
}

function ProfileForm({ profile }: { profile: Profile }) {
  const qc = useQueryClient()
  const [displayName, setDisplayName] = useState(profile.display_name ?? '')
  const [goal, setGoal] = useState(profile.main_goal ?? '')
  const save = useMutation({
    mutationFn: async () =>
      unwrap(
        await supabase
          .from('profiles')
          .update({ display_name: displayName.trim() || null, main_goal: goal.trim() || null })
          .eq('id', profile.id),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.profile }),
  })
  const dirty = displayName !== (profile.display_name ?? '') || goal !== (profile.main_goal ?? '')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate()
  }

  return (
    <form onSubmit={submit} className="mx-5 space-y-4 rounded-3xl border border-line bg-surface p-5">
      <label className="block">
        <span className="text-sm font-medium text-muted">Cómo te llamo</span>
        <input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          maxLength={40}
          placeholder="Tu nombre"
          className="mt-1.5 w-full rounded-2xl border border-line bg-bg px-4 py-3 focus:border-cyan focus:outline-none"
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-muted">Tu gran objetivo</span>
        <input
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          maxLength={120}
          placeholder="Press banca 100 kg antes de verano"
          className="mt-1.5 w-full rounded-2xl border border-line bg-bg px-4 py-3 focus:border-cyan focus:outline-none"
        />
        <span className="mt-1 block text-xs text-muted">Se muestra cada día en la pantalla Hoy.</span>
      </label>
      {save.isError && (
        <p role="alert" className="text-sm text-danger">
          No se pudo guardar. Inténtalo de nuevo.
        </p>
      )}
      <button
        type="submit"
        disabled={!dirty || save.isPending}
        className="w-full rounded-2xl bg-lime py-3 font-semibold text-bg disabled:opacity-40"
      >
        {save.isPending ? 'Guardando…' : save.isSuccess && !dirty ? 'Guardado ✓' : 'Guardar'}
      </button>
    </form>
  )
}

function ExportSection() {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')

  const run = async () => {
    setState('busy')
    try {
      await saveExport(await buildExport())
      setState('done')
    } catch (err) {
      // Closing the share sheet is not an error.
      setState((err as Error)?.name === 'AbortError' ? 'idle' : 'error')
    }
  }

  return (
    <section className="mx-5 rounded-3xl border border-line bg-surface p-5">
      <p className="font-semibold">Tus datos</p>
      <p className="mt-1 text-sm text-muted">Descarga una copia completa (JSON) de hábitos, entrenos, salud, comidas, tareas, recordatorios y finanzas.</p>
      <button
        type="button"
        onClick={() => void run()}
        disabled={state === 'busy'}
        className="mt-4 w-full rounded-2xl border border-line py-3 font-medium active:bg-surface-2 disabled:opacity-50"
      >
        {state === 'busy' ? 'Preparando…' : state === 'done' ? 'Copia lista ✓' : 'Exportar mis datos'}
      </button>
      {state === 'error' && (
        <p role="alert" className="mt-2 text-sm text-danger">
          No se pudo exportar. Comprueba tu conexión.
        </p>
      )}
    </section>
  )
}
