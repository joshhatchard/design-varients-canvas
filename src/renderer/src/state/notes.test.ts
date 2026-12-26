import { beforeEach, describe, expect, it } from 'vitest'
import { migrateProject } from '@shared/persistence/schema'
import { useProject } from './project-store'

beforeEach(() => {
  useProject.getState().close()
  useProject.getState().newProject('Notes')
})

const notes = () => useProject.getState().project!.notes ?? []

describe('canvas notes', () => {
  it('adds a sticky (yellow by default) and a comment', () => {
    const st = useProject.getState()
    const a = st.addNote({ kind: 'sticky', x: 10.4, y: 20.6 })
    const b = st.addNote({ kind: 'comment', x: 0, y: 0, text: 'Hi' })
    expect(a).toMatch(/^note_/)
    expect(notes()).toHaveLength(2)
    expect(notes()[0]).toMatchObject({ kind: 'sticky', x: 10, y: 21, color: 'yellow', text: '' })
    expect(notes()[1]).toMatchObject({ id: b, kind: 'comment', text: 'Hi' })
    expect(notes()[1]!.color).toBeUndefined()
  })

  it('edits, resolves and removes, with undo', () => {
    const st = useProject.getState()
    const id = st.addNote({ kind: 'comment', x: 0, y: 0 })!
    st.updateNote(id, { text: 'Tighten the hero' })
    st.updateNote(id, { resolved: true })
    expect(notes()[0]).toMatchObject({ text: 'Tighten the hero', resolved: true })
    st.removeNote(id)
    expect(notes()).toHaveLength(0)
    useProject.getState().undo()
    expect(notes()).toHaveLength(1)
  })

  it('survives a save and load, and drops broken notes', () => {
    const st = useProject.getState()
    st.addNote({ kind: 'sticky', x: 5, y: 6, text: 'Idea', color: 'pink' })
    const raw = JSON.parse(JSON.stringify(useProject.getState().project))
    raw.notes.push({ id: 'bad', kind: 'sticky' }, { id: 'note_x', kind: 'sticky', color: 'purple' })
    const loaded = migrateProject(raw)
    expect(loaded.notes).toHaveLength(2)
    expect(loaded.notes![0]).toMatchObject({ text: 'Idea', color: 'pink', x: 5, y: 6 })
    expect(loaded.notes![1]).toMatchObject({ id: 'note_x', color: 'yellow', text: '' })
    delete raw.notes
    expect(migrateProject(raw).notes).toBeUndefined()
  })
})
