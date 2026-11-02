import { useAuth } from '../../app/auth'
import { PageHeader } from '../../components/PageHeader'

export function ProfilePage() {
  const { session, signOut } = useAuth()

  return (
    <>
      <PageHeader title="Perfil" />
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
    </>
  )
}
