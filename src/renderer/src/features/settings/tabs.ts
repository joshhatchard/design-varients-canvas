import {
  Cpu,
  Download,
  Grid3x3,
  Info,
  Keyboard,
  Lock,
  Palette,
  Sparkles,
  BarChart3,
  type LucideIcon,
} from 'lucide-react'
import type { SettingsTab } from '@shared/types'

export interface SettingsTabDef {
  id: SettingsTab
  label: string
  icon: LucideIcon
  group: 'App' | 'Account' | 'Help'
  description: string
}

/** Settings pages in nav order (Figma 5.x: App group, Account group, About at the bottom). */
export const SETTINGS_TABS: SettingsTabDef[] = [
  {
    id: 'ai',
    label: 'AI engine',
    icon: Cpu,
    group: 'App',
    description:
      'Choose what makes your screens. The engine runs on this computer, so you can use a plan you already pay for.',
  },
  {
    id: 'generation',
    label: 'Generation',
    icon: Sparkles,
    group: 'App',
    description: 'How many variants you get and what happens before a new screen is designed.',
  },
  {
    id: 'general',
    label: 'Appearance',
    icon: Palette,
    group: 'App',
    description: 'How Variant looks. This changes the app, not the screens you design.',
  },
  {
    id: 'canvas',
    label: 'Canvas',
    icon: Grid3x3,
    group: 'App',
    description: 'The infinite canvas your screens sit on.',
  },
  {
    id: 'export',
    label: 'Export',
    icon: Download,
    group: 'App',
    description: 'What the Export dialog starts with. You can still change it per export.',
  },
  {
    id: 'shortcuts',
    label: 'Shortcuts',
    icon: Keyboard,
    group: 'App',
    description: 'Click a shortcut, then press the new keys. Escape cancels.',
  },
  {
    id: 'usage',
    label: 'Usage',
    icon: BarChart3,
    group: 'Account',
    description:
      'What your AI engines have done on this computer. Kept locally; nothing is sent anywhere.',
  },
  {
    id: 'privacy',
    label: 'Data & privacy',
    icon: Lock,
    group: 'Account',
    description: 'Where your work lives and what leaves this computer.',
  },
  {
    id: 'about',
    label: 'About',
    icon: Info,
    group: 'Help',
    description: 'Version, what changed and where to get help.',
  },
]
