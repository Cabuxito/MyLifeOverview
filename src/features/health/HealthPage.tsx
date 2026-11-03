import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'

export function HealthPage() {
  return (
    <>
      <PageHeader title="Salud" />
      <EmptyState title="Check-in diario">
        Peso, sueño, agua, pasos, ánimo y energía en 30 segundos, con gráficas de tu evolución.
      </EmptyState>
    </>
  )
}
