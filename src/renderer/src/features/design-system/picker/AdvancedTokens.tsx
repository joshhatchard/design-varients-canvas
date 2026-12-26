import { useEffect, useState } from 'react'
import { SECTION_LABELS } from '@shared/design-system/normalize'
import type { DesignTokens, TokenSection } from '@shared/types'
import { Tabs } from '../../../components/ui/tabs'
import { redirectTokenPatches } from '../actions'
import { ColorEditor } from '../editors/ColorEditor'
import { ComponentEditor, RadiusEditor, ShadowEditor, SpacingEditor } from '../editors/ShapeEditors'
import { TypographyEditor } from '../editors/TypographyEditor'

const SECTIONS: TokenSection[] = [
  'colors',
  'typography',
  'spacing',
  'radius',
  'shadows',
  'components',
]

/**
 * Every token, for people who want them: the existing section editors, with
 * their edits sent to the fine-tune draft instead of an open project.
 */
export function AdvancedTokens({
  tokens,
  onPatch,
}: {
  tokens: DesignTokens
  onPatch(edit: (draft: DesignTokens) => void): void
}) {
  const [section, setSection] = useState<TokenSection>('colors')
  useEffect(() => redirectTokenPatches(onPatch), [onPatch])
  return (
    <div data-testid="advanced-tokens">
      <Tabs<TokenSection>
        aria-label="Token sections"
        className="px-0"
        value={section}
        onValueChange={setSection}
        items={SECTIONS.map((s) => ({ value: s, label: SECTION_LABELS[s] }))}
      />
      <div className="pt-5">
        {section === 'colors' && <ColorEditor tokens={tokens} />}
        {section === 'typography' && <TypographyEditor tokens={tokens} />}
        {section === 'spacing' && <SpacingEditor tokens={tokens} />}
        {section === 'radius' && <RadiusEditor tokens={tokens} />}
        {section === 'shadows' && <ShadowEditor tokens={tokens} />}
        {section === 'components' && <ComponentEditor tokens={tokens} />}
      </div>
    </div>
  )
}
