import { Sparkles } from 'lucide-react'
import { MICROFLOW_SIZE } from '@shared/types'
import { MICROFLOW_TEMPLATES } from '@shared/microflows/templates'
import { Dialog } from '../../components/ui/dialog'
import { useProject } from '../../state/project-store'
import { useCanvas } from '../canvas/canvas-store'
import { askAI, createMicroflow } from '../canvas/edit-actions'
import { ScaledFrame } from '../variants/ScaledFrame'

const PREVIEW_W = 200

/**
 * "New microflow": start from a working template (Variant's own variants
 * picker among them) or a blank frame to describe in the chat.
 */
export function MicroflowPicker() {
  const open = useCanvas((s) => s.flowPickerOpen)
  const setOpen = useCanvas((s) => s.setFlowPicker)
  const tokens = useProject((s) => s.project?.designSystem.tokens)
  if (!tokens) return null
  const close = () => setOpen(false)
  const start = (templateId: string | null) => {
    close()
    createMicroflow(templateId)
    if (!templateId) askAI('Make a microflow that ')
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      title="New microflow"
      description="A small frame with one live interaction. Click through it, then try 3 ways."
      size="md"
    >
      <div className="grid grid-cols-3 gap-4 p-6" data-testid="microflow-picker">
        {MICROFLOW_TEMPLATES.map((t, i) => (
          <button
            key={t.id}
            type="button"
            data-testid={`microflow-template-${t.id}`}
            {...(i === 0 ? { 'data-autofocus': true } : {})}
            onClick={() => start(t.id)}
            className="group flex flex-col overflow-hidden rounded-xl border border-line bg-panel text-left transition-colors hover:border-line-strong focus-visible:border-brand focus-visible:outline-none"
          >
            <div className="border-b border-line">
              {open && (
                <ScaledFrame
                  frameId={`microflow-template:${t.id}`}
                  html={t.html}
                  tokens={tokens}
                  frameWidth={MICROFLOW_SIZE.width}
                  frameHeight={MICROFLOW_SIZE.height}
                  width={PREVIEW_W}
                />
              )}
            </div>
            <div className="flex flex-col gap-1 px-3 py-3">
              <span className="text-ui-lg font-medium text-ink">{t.name}</span>
              <span className="line-clamp-2 text-ui-md text-ink-2">{t.description}</span>
            </div>
          </button>
        ))}
        <button
          type="button"
          data-testid="microflow-blank"
          onClick={() => start(null)}
          className="col-span-3 flex items-center gap-3 rounded-xl border border-dashed border-line px-4 py-3 text-left transition-colors hover:border-line-strong hover:bg-panel-hover focus-visible:border-brand focus-visible:outline-none"
        >
          <Sparkles className="h-4 w-4 shrink-0 text-ai" strokeWidth={1.75} />
          <span className="flex flex-col">
            <span className="text-ui-lg font-medium text-ink">Describe your own</span>
            <span className="text-ui-md text-ink-2">
              A blank microflow; tell the AI what the interaction should do.
            </span>
          </span>
        </button>
      </div>
    </Dialog>
  )
}
