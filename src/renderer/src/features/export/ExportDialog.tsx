import JSZip from 'jszip'
import { componentName, screenToReactFile, themeCssFile } from '@shared/export/react'
import { Button } from '../../components/ui/button'
import { Dialog } from '../../components/ui/dialog'
import { getBridge } from '../../platform'
import { currentVariant, useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'

/**
 * Export: React + Tailwind zip (one component per screen + theme.css).
 * TODO(export workstream): HTML export, PNG, choose screens, Vite starter, Figma.
 */
export function ExportDialog() {
  const open = useUI((s) => s.exportOpen)
  const setOpen = useUI((s) => s.setExportOpen)
  const project = useProject((s) => s.project)

  const exportZip = async () => {
    if (!project) return
    const zip = new JSZip()
    zip.file('src/theme.css', themeCssFile(project.designSystem.tokens))
    for (const s of project.screens) {
      const v = currentVariant(s)
      if (v?.html)
        zip.file(`src/screens/${componentName(s.name)}.tsx`, screenToReactFile(s.name, v.html))
    }
    const data = await zip.generateAsync({ type: 'uint8array' })
    await getBridge().files.saveAs(`${project.name || 'design'}-react.zip`, data, 'application/zip')
    setOpen(false)
  }

  return (
    <Dialog open={open} onClose={() => setOpen(false)} title="Export" className="w-[480px]">
      <div className="space-y-3 p-5">
        <p className="text-ui-md text-ink-2">
          Exports every screen's current variant as a React component styled with Tailwind, plus a
          theme.css built from your design system.
        </p>
        <Button variant="primary" onClick={exportZip}>
          Download React + Tailwind (.zip)
        </Button>
      </div>
    </Dialog>
  )
}
