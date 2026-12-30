import { useState } from 'react'
import type { DesignSystem } from '@shared/types'
import { Button } from '../../components/ui/button'
import { emit } from '../../lib/event-bus'
import { saveToLibrary } from './library'

export function SaveToLibraryButton({ system }: { system: DesignSystem }) {
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    try {
      await saveToLibrary(system)
      emit({ type: 'toast', level: 'success', message: `Saved “${system.name}” to the library.` })
    } catch {
      emit({ type: 'toast', level: 'error', message: "Couldn't save to the library." })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Button variant="outline" disabled={saving} onClick={() => void save()}>
      Save to library
    </Button>
  )
}
