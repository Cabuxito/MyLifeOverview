import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'

export function GymPage() {
  return (
    <>
      <PageHeader title="Gimnasio" />
      <EmptyState title="Tus entrenos">
        Crea tus rutinas, apunta series, repeticiones y peso, y sigue tus récords personales.
      </EmptyState>
    </>
  )
}
