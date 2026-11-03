import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'

export function HabitsPage() {
  return (
    <>
      <PageHeader title="Hábitos" />
      <EmptyState title="Hábitos y tareas">
        Crea hábitos diarios, mantén tus rachas y apunta tus tareas pendientes.
      </EmptyState>
    </>
  )
}
