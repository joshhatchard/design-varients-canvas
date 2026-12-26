import { useEffect } from 'react'
import { useProject } from '../state/project-store'
import { useSettings } from '../state/settings-store'
import { useUI } from '../state/ui-store'
import { getBridge } from '../platform'
import { ProjectHome } from '../features/home/ProjectHome'
import { SettingsDialog } from '../features/settings/SettingsDialog'
import { ExportDialog } from '../features/export/ExportDialog'
import { InterviewDialog } from '../features/interview/InterviewDialog'
import { Workspace } from './Workspace'
import { AppShell } from './AppShell'
import { DesignSystemEditorHost } from '../features/design-system/DesignSystemEditor'
import { useAutosave } from './useAutosave'
import { useShortcuts } from './useShortcuts'
import { Toaster } from './Toaster'
import { CommandPalette } from './CommandPalette'
import { useUIStyle } from './ui-style'

export function App() {
  const route = useUI((s) => s.route)
  const hasProject = useProject((s) => !!s.project)
  const theme = useSettings((s) => s.settings.theme)
  const load = useSettings((s) => s.load)
  const reduceMotion = useSettings((s) => s.settings.ui?.reduceMotion ?? false)
  const accent = useSettings((s) => s.settings.ui?.accent ?? 'blue')
  const density = useSettings((s) => s.settings.ui?.density ?? 'compact')
  const style = useUIStyle()

  useEffect(() => void load(), [load])
  useEffect(() => {
    // ?theme=light|dark previews a theme without changing settings (design review).
    const t = new URLSearchParams(location.search).get('theme') ?? theme
    const dark =
      t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', dark)
  }, [theme])
  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reduceMotion)
  }, [reduceMotion])
  useEffect(() => {
    document.documentElement.dataset.accent = accent
    document.documentElement.dataset.density = density
    document.documentElement.dataset.ds = style
  }, [accent, density, style])
  useAutosave()
  useShortcuts()
  useEffect(() => {
    document.documentElement.dataset.platform = getBridge().platform
  }, [])

  return (
    <>
      <AppShell>
        {route.name === 'project' && hasProject ? <Workspace /> : <ProjectHome />}
      </AppShell>
      {route.name === 'project' && hasProject && <DesignSystemEditorHost />}
      <SettingsDialog />
      <ExportDialog />
      <InterviewDialog />
      <CommandPalette />
      <Toaster />
    </>
  )
}
