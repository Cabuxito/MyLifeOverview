import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useAuth } from '../../app/auth'
import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'
import { greetingFor, nameFromEmail } from '../../lib/greeting'
import { useNow } from '../../lib/useNow'

export function TodayPage() {
  const { session } = useAuth()
  const now = useNow()
  const name = nameFromEmail(session?.user.email)
  const date = format(now, "EEEE d 'de' MMMM", { locale: es })

  return (
    <>
      <PageHeader eyebrow={date} title={name ? `${greetingFor(now)}, ${name}` : greetingFor(now)} />
      <EmptyState title="Tu día empieza aquí">
        Aquí verás tu nivel, tus rachas, los hábitos y tareas de hoy y tu próximo entreno.
      </EmptyState>
    </>
  )
}
