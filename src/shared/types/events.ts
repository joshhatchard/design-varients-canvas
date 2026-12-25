import type { ElementId, ScreenId, VariantGroupId, VariantId } from './ids'
import type { TokenSection } from './design-system'

/**
 * Renderer-wide UI events. Features talk through the store for state and
 * through this bus for one-off intents (focus this, open that) so modules stay
 * decoupled. See renderer/src/lib/event-bus.ts.
 */
export type AppEvent =
  | { type: 'canvas/focus-screen'; screenId: ScreenId }
  | { type: 'canvas/zoom-to-fit' }
  | { type: 'canvas/focus-group'; screenId: ScreenId; groupId: VariantGroupId }
  | {
      type: 'selection/element'
      screenId: ScreenId
      variantId: VariantId
      elementId: ElementId | null
    }
  | { type: 'chat/focus-input'; prefill?: string }
  | { type: 'design-system/open'; section?: TokenSection }
  | { type: 'settings/open'; tab?: SettingsTab }
  | { type: 'export/open'; screenIds?: ScreenId[] }
  | { type: 'toast'; level: 'info' | 'success' | 'error'; message: string }

export type SettingsTab =
  | 'general'
  | 'ai'
  | 'generation'
  | 'canvas'
  | 'shortcuts'
  | 'export'
  | 'usage'
  | 'privacy'
  | 'about'

export type AppEventType = AppEvent['type']
export type AppEventOf<T extends AppEventType> = Extract<AppEvent, { type: T }>
