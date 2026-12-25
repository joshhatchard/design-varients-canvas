import {
  Bot,
  Command,
  FileCode2,
  Grid3x3,
  Info,
  Layers3,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react'
import type { SettingsTab } from '@shared/types'

export const SETTINGS_TABS: { id: SettingsTab; label: string; icon: LucideIcon }[] = [
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'ai', label: 'AI engine', icon: Bot },
  { id: 'generation', label: 'Variants', icon: Layers3 },
  { id: 'canvas', label: 'Canvas', icon: Grid3x3 },
  { id: 'shortcuts', label: 'Shortcuts', icon: Command },
  { id: 'export', label: 'Export', icon: FileCode2 },
  { id: 'about', label: 'Account & about', icon: Info },
]
