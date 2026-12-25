import { Layers, Shuffle } from 'lucide-react'
import { useState } from 'react'
import { describeElement } from '@shared/html/element-ids'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { currentVariant, useProject } from '../../state/project-store'
import { useUI } from '../../state/ui-store'
import { generateElementVariants, generateScreenVariants } from '../../state/generation'

/**
 * Inspect tab: what is selected and quick variant actions; variant history.
 * TODO(variants workstream): element class editor, text edit, history list with
 * restore, compare.
 */
export function InspectPanel() {
  const sel = useUI((s) => s.selectedElement)
  const screenId = useUI((s) => s.selectedElement?.screenId ?? s.selectedScreenIds[0])
  const screen = useProject((s) => s.project?.screens.find((x) => x.id === screenId))
  const setCurrent = useProject((s) => s.setCurrentVariant)
  const [prompt, setPrompt] = useState('')
  if (!screen)
    return <div className="p-4 text-ui-md text-ink-3">Select a screen or an element.</div>
  const variant = currentVariant(screen)

  return (
    <div className="space-y-4 p-3">
      <div>
        <div className="text-ui text-ink-3">{sel ? 'Element' : 'Screen'}</div>
        <div className="text-ui-lg">
          {sel ? describeElement(variant?.html ?? '', sel.elementId) : screen.name}
        </div>
      </div>
      <Input
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder="Direction (optional)"
      />
      <Button
        variant="primary"
        className="w-full"
        onClick={() =>
          sel
            ? void generateElementVariants(sel.screenId, sel.elementId, prompt)
            : void generateScreenVariants(screen.id, prompt || `Fresh take on ${screen.name}`)
        }
      >
        <Shuffle className="h-3.5 w-3.5" /> Create variants
      </Button>
      <div>
        <div className="mb-1 flex items-center gap-1 text-ui text-ink-3">
          <Layers className="h-3 w-3" /> History
        </div>
        {screen.variants
          .filter((v) => v.status === 'ready')
          .map((v) => (
            <button
              key={v.id}
              onClick={() => setCurrent(screen.id, v.id)}
              className={`block w-full truncate rounded px-2 py-1 text-left text-ui-md ${v.id === variant?.id ? 'bg-brand/20' : 'hover:bg-panel-hover'}`}
            >
              {v.label}
            </button>
          ))}
      </div>
    </div>
  )
}
