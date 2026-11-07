import type { ComponentType, SVGProps } from 'react'
import { CheckCircleIcon, DumbbellIcon, HeartPulseIcon, HomeIcon, UserIcon, WalletIcon } from './icons'

export interface Tab {
  to: string
  label: string
  Icon: ComponentType<SVGProps<SVGSVGElement>>
}

export const TABS: Tab[] = [
  { to: '/', label: 'Base', Icon: HomeIcon },
  { to: '/gym', label: 'Forja', Icon: DumbbellIcon },
  { to: '/habitos', label: 'Misiones', Icon: CheckCircleIcon },
  { to: '/salud', label: 'Vitalidad', Icon: HeartPulseIcon },
  { to: '/dinero', label: 'Tesoro', Icon: WalletIcon },
  { to: '/perfil', label: 'Estado', Icon: UserIcon },
]
