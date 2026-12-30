import type { DesignSystem } from '@shared/types'
import { Button } from '../../components/ui/button'
import { Dialog } from '../../components/ui/dialog'
import { SaveToLibraryButton } from './SaveToLibraryButton'

/** Read-only view of every token in a design system. */
export function TokensDialog({
  system,
  onClose,
  onDelete,
}: {
  system: DesignSystem
  onClose: () => void
  onDelete: () => void
}) {
  const { colors, darkColors, typography, radius, spacing, shadows, components } = system.tokens
  const { fonts, ...type } = typography
  return (
    <Dialog
      open
      onClose={onClose}
      title={system.name}
      description="Design tokens"
      footer={
        <>
          <SaveToLibraryButton system={system} />
          <Button variant="danger" onClick={onDelete}>
            Delete
          </Button>
        </>
      }
    >
      <div className="space-y-5 px-6 py-5">
        <Colors title="Colour" colors={colors} />
        {darkColors && <Colors title="Dark colour" colors={darkColors} />}
        <Rows
          title="Typography"
          values={{
            sans: fonts.sans.family,
            display: fonts.display.family,
            mono: fonts.mono.family,
            ...type,
          }}
        />
        <Rows title="Radius" values={radius} />
        <Rows title="Spacing" values={spacing} />
        <Rows title="Shadows" values={shadows} />
        {components && <Rows title="Components" values={components} />}
      </div>
    </Dialog>
  )
}

function Colors({ title, colors }: { title: string; colors: Record<string, string | undefined> }) {
  return (
    <section>
      <h3 className="mb-2 text-ui-md font-semibold">{title}</h3>
      <div className="grid grid-cols-3 gap-2">
        {Object.entries(colors).map(([name, value]) => (
          <div key={name} className="flex min-w-0 items-center gap-2 text-ui">
            <span
              className="h-7 w-7 shrink-0 rounded-md border border-border"
              style={{ background: value }}
            />
            <span className="min-w-0">
              <span className="block truncate">{name}</span>
              <span className="block truncate text-muted-foreground">{value}</span>
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}

function Rows({ title, values }: { title: string; values: object }) {
  return (
    <section>
      <h3 className="mb-2 text-ui-md font-semibold">{title}</h3>
      <dl className="grid grid-cols-[140px_1fr] gap-x-3 gap-y-1 text-ui">
        {Object.entries(values).map(([name, value]) => (
          <div key={name} className="contents">
            <dt className="text-muted-foreground">{name}</dt>
            <dd className="break-words">{String(value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
