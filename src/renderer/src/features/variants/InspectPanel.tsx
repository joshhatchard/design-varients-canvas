import type { ReactNode } from 'react'
import type { Screen, Variant, VariantGroup } from '@shared/types'
import {
  Blend,
  Check,
  Columns2,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
  SquareDashed,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { describeElement } from '@shared/html/element-ids'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { cn } from '../../lib/utils'
import { currentVariant, useProject } from '../../state/project-store'
import { useSettings } from '../../state/settings-store'
import { useUI } from '../../state/ui-store'
import {
  dismissGroup,
  generateElementVariants,
  generateScreenVariants,
  getVariantCount,
  moreLikeThis,
  regenerateGroup,
  reopenGroup,
  restoreVariant,
} from '../../state/generation'
import { compareGroup, compareWithCurrent, mixGroup, pickOption } from './actions'
import { useDifferences } from './useDifferences'
import {
  STATUS_LABEL,
  buildHistory,
  findSectionId,
  groupTitle,
  groupVariants,
  openGroupOf,
  tagOf,
  timeAgo,
  variantLetter,
} from './model'

/**
 * Inspect tab: what is selected, make variants of the page, the element or
 * its whole section, choose from the open group, and the screen's history
 * (every group and version, restore any of them, reopen a dismissed group).
 */
export function InspectPanel() {
  const sel = useUI((s) => s.selectedElement)
  const screenId = useUI((s) => s.selectedElement?.screenId ?? s.selectedScreenIds[0])
  const screen = useProject((s) => s.project?.screens.find((x) => x.id === screenId))
  useSettings((s) => s.settings.variantCount) // re-render when the count changes
  const openSettings = useUI((s) => s.openSettings)
  const [prompt, setPrompt] = useState('')
  if (!screen)
    return <div className="p-4 text-ui-md text-ink-3">Select a screen or an element.</div>

  const variant = currentVariant(screen)
  const html = variant?.html ?? ''
  const elementId = sel?.screenId === screen.id ? sel.elementId : null
  const sectionId = elementId && html ? findSectionId(html, elementId) : null
  const sectionTag = sectionId && sectionId !== elementId ? tagOf(html, sectionId) : null
  const open = openGroupOf(screen)
  const count = getVariantCount()

  const varyPage = () =>
    void generateScreenVariants(screen.id, prompt.trim() || `Fresh take on ${screen.name}`)
  const varyElement = (id: typeof elementId) => {
    if (id) void generateElementVariants(screen.id, id, prompt.trim())
  }

  return (
    <div className="h-full space-y-5 overflow-y-auto p-3" data-testid="inspect-panel">
      <div>
        <div className="text-ui text-ink-3">{elementId ? 'Element' : 'Screen'}</div>
        <div className="truncate text-ui-lg">
          {elementId ? describeElement(html, elementId) : screen.name}
        </div>
      </div>

      <div className="space-y-2">
        <Input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            if (elementId) varyElement(elementId)
            else varyPage()
          }}
          placeholder="Direction (optional), e.g. “more playful”"
        />
        {elementId ? (
          <div className="flex gap-2">
            <Button variant="primary" className="flex-1" onClick={() => varyElement(elementId)}>
              <Shuffle className="h-3.5 w-3.5" /> Vary element
            </Button>
            {sectionId && sectionTag && (
              <Button
                className="flex-1"
                title="Make variants of the whole section this element is in"
                onClick={() => varyElement(sectionId)}
              >
                <SquareDashed className="h-3.5 w-3.5" /> Vary {sectionTag}
              </Button>
            )}
          </div>
        ) : (
          <Button variant="primary" className="w-full" onClick={varyPage}>
            <Shuffle className="h-3.5 w-3.5" /> Vary page
          </Button>
        )}
        <div className="text-ui text-ink-3">
          {count} {count === 1 ? 'variant' : 'variants'} per request ·{' '}
          <button className="underline hover:text-ink-2" onClick={() => openSettings('generation')}>
            Change
          </button>
        </div>
      </div>

      {open && <OpenGroup screen={screen} group={open} />}

      <ScreenHistory screen={screen} />
    </div>
  )
}

function OpenGroup({ screen, group }: { screen: Screen; group: VariantGroup }) {
  const options = groupVariants(screen, group)
  const diffs = useDifferences(
    options,
    group.scope.kind === 'element' ? group.scope.elementId : null,
  )
  return (
    <div className="space-y-1.5" data-testid="open-group">
      <div className="flex items-center gap-1 text-ui text-ink-3">
        {group.status === 'generating' && <Loader2 className="h-3 w-3 animate-spin" />}
        <span className="min-w-0 flex-1 truncate">{groupTitle(group)}</span>
        <IconBtn title="Compare side by side" onClick={() => compareGroup(screen, group)}>
          <Columns2 className="h-3.5 w-3.5" />
        </IconBtn>
        {group.scope.kind === 'screen' && (
          <IconBtn title="Mix sections" onClick={() => mixGroup(screen, group)}>
            <Blend className="h-3.5 w-3.5" />
          </IconBtn>
        )}
        <IconBtn title="Regenerate" onClick={() => void regenerateGroup(screen.id, group.id)}>
          <RefreshCw className="h-3.5 w-3.5" />
        </IconBtn>
        <IconBtn title="Dismiss" onClick={() => dismissGroup(screen.id, group.id)}>
          <X className="h-3.5 w-3.5" />
        </IconBtn>
      </div>
      {options.map((v, i) => (
        <div
          key={v.id}
          className="flex items-center gap-2 rounded bg-panel-2 px-2 py-1 text-ui-md"
          title={v.rationale}
        >
          <span className="w-3 font-semibold">{variantLetter(i)}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate">
              {v.status === 'ready' ? v.label : v.status === 'error' ? `Failed: ${v.error}` : '…'}
            </span>
            {diffs[i] && <span className="block truncate text-ui text-ink-3">{diffs[i]}</span>}
          </span>
          {v.status === 'ready' && (
            <>
              <IconBtn title="More like this" onClick={() => void moreLikeThis(screen.id, v.id)}>
                <Sparkles className="h-3.5 w-3.5" />
              </IconBtn>
              <Button
                size="sm"
                variant="primary"
                title={`Pick (${i + 1})`}
                onClick={() => pickOption(screen.id, group.id, v.id)}
              >
                <Check className="h-3 w-3" /> Pick
              </Button>
            </>
          )}
        </div>
      ))}
    </div>
  )
}

function ScreenHistory({ screen }: { screen: Screen }) {
  const entries = buildHistory(screen)
  const currentId = screen.currentVariantId
  return (
    <div data-testid="history">
      <div className="mb-1 flex items-center gap-1 text-ui text-ink-3">
        <History className="h-3 w-3" /> History
      </div>
      {entries.length === 0 && <div className="text-ui text-ink-3">Nothing yet.</div>}
      <div className="space-y-3">
        {entries.map((e) =>
          e.kind === 'single' ? (
            <VersionRow
              key={e.variant.id}
              screen={screen}
              v={e.variant}
              current={e.variant.id === currentId}
              caption={sourceCaption(e.variant)}
            />
          ) : (
            <div key={e.group.id}>
              <div className="flex items-center gap-1 text-ui text-ink-3">
                <span className="min-w-0 flex-1 truncate" title={groupTitle(e.group)}>
                  {groupTitle(e.group)}
                </span>
                <span className="shrink-0">
                  {STATUS_LABEL[e.group.status]} · {timeAgo(e.at)}
                </span>
                {(e.group.status === 'cancelled' || e.group.status === 'resolved') &&
                  e.variants.some((v) => v.status === 'ready') && (
                    <IconBtn
                      title="Reopen to choose again"
                      onClick={() => reopenGroup(screen.id, e.group.id)}
                    >
                      <RotateCcw className="h-3 w-3" />
                    </IconBtn>
                  )}
              </div>
              {e.variants
                .filter((v) => v.status === 'ready')
                .map((v) => (
                  <VersionRow
                    key={v.id}
                    screen={screen}
                    v={v}
                    current={v.id === currentId}
                    chosen={v.id === e.group.chosenVariantId}
                    letter={variantLetter(e.group.variantIds.indexOf(v.id))}
                  />
                ))}
              {e.variants.some((v) => v.status === 'error') && (
                <div className="px-2 text-ui text-ink-3">
                  {e.variants.filter((v) => v.status === 'error').length} failed
                </div>
              )}
            </div>
          ),
        )}
      </div>
    </div>
  )
}

function VersionRow({
  screen,
  v,
  current,
  chosen,
  letter,
  caption,
}: {
  screen: Screen
  v: Variant
  current: boolean
  chosen?: boolean
  letter?: string
  caption?: string
}) {
  return (
    <div
      data-testid="history-row"
      className={cn(
        'group flex items-center gap-2 rounded px-2 py-1 text-ui-md',
        current ? 'bg-brand/20' : 'hover:bg-panel-hover',
      )}
      title={v.rationale}
    >
      {letter && <span className="w-3 text-ink-3">{letter}</span>}
      <span className="min-w-0 flex-1 truncate">
        {v.label}
        {caption && <span className="text-ink-3"> · {caption}</span>}
        {chosen && !current && <span className="text-ink-3"> · picked</span>}
      </span>
      {current ? (
        <span className="text-ui text-brand">Current</span>
      ) : (
        <span className="flex items-center gap-1 opacity-0 focus-within:opacity-100 group-hover:opacity-100">
          <IconBtn title="Compare with current" onClick={() => compareWithCurrent(screen, v.id)}>
            <Columns2 className="h-3 w-3" />
          </IconBtn>
          <Button size="sm" variant="ghost" onClick={() => restoreVariant(screen.id, v.id)}>
            Restore
          </Button>
        </span>
      )}
    </div>
  )
}

function sourceCaption(v: Variant): string {
  switch (v.source.kind) {
    case 'edit':
      return `edit “${v.source.prompt}”`
    case 'element':
      return 'element change'
    case 'manual':
      return 'manual edit'
    case 'import':
      return 'imported'
    default:
      return timeAgo(v.createdAt)
  }
}

function IconBtn({
  title,
  onClick,
  children,
}: {
  title: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-ink-3 hover:bg-panel-hover hover:text-ink"
      title={title}
      aria-label={title}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
