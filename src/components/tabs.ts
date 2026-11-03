import type { ComponentType, SVGProps } from 'react'
import { CheckCircleIcon, DumbbellIcon, HeartPulseIcon, HomeIcon, UserIcon } from './icons'

export interface Tab {
  to: string
  label: string
  Icon: ComponentType<SVGProps<SVGSVGElement>>
}

export const TABS: Tab[] = [
  { to: '/', label: 'Hoy', Icon: HomeIcon },
  { to: '/gym', label: 'Gym', Icon: DumbbellIcon },
  { to: '/habitos', label: 'Hábitos', Icon: CheckCircleIcon },
  { to: '/salud', label: 'Salud', Icon: HeartPulseIcon },
  { to: '/perfil', label: 'Perfil', Icon: UserIcon },
]
