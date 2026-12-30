import type { AppSettings } from '@shared/types'

/** Settings as written to an exported file: never includes secrets. */
export function settingsForExport(settings: AppSettings): AppSettings {
  const copy = structuredClone(settings)
  delete copy.providers.anthropic.apiKey
  delete copy.designSystemLibrary
  return copy
}
