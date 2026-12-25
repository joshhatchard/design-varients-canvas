import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import '@testing-library/jest-dom/vitest'
import { Avatar } from './avatar'
import { initials } from './initials'
import { Button, IconButton } from './button'
import { Checkbox } from './checkbox'
import { ConfirmDialog, Dialog } from './dialog'
import { Kbd } from './kbd'
import { formatShortcut, shortcutKeys } from './shortcut-format'
import { Menu } from './menu'
import { SegmentedControl } from './segmented'
import { Select } from './select'
import { Slider } from './slider'
import { Switch } from './switch'
import { Tabs } from './tabs'

afterEach(cleanup)

describe('formatShortcut', () => {
  it('uses symbols on macOS and words elsewhere', () => {
    expect(formatShortcut('mod+shift+k', 'mac')).toBe('⌘⇧K')
    expect(formatShortcut('mod+shift+k', 'other')).toBe('Ctrl+Shift+K')
    expect(formatShortcut('mod+,', 'mac')).toBe('⌘,')
    expect(shortcutKeys('alt+plus', 'other')).toEqual(['Alt', '+'])
    expect(shortcutKeys('escape', 'mac')).toEqual(['Esc'])
  })
  it('renders a Kbd with an accessible name', () => {
    render(<Kbd binding="mod+k" os="other" />)
    expect(screen.getByLabelText('Ctrl+K')).toBeInTheDocument()
  })
})

describe('Button', () => {
  it('defaults to type=button', () => {
    render(<Button>Go</Button>)
    expect(screen.getByRole('button', { name: 'Go' })).toHaveAttribute('type', 'button')
  })
  it('IconButton has an accessible name and pressed state', () => {
    render(<IconButton label="Grid" active onClick={() => {}} />)
    expect(screen.getByRole('button', { name: 'Grid' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('Switch and Checkbox', () => {
  it('toggles', () => {
    const onChange = vi.fn()
    render(<Switch aria-label="Snap" checked={false} onCheckedChange={onChange} />)
    const sw = screen.getByRole('switch', { name: 'Snap' })
    expect(sw).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(sw)
    expect(onChange).toHaveBeenCalledWith(true)
  })
  it('checkbox label toggles it', () => {
    const onChange = vi.fn()
    render(<Checkbox checked={false} onCheckedChange={onChange} label="Include tokens" />)
    fireEvent.click(screen.getByLabelText('Include tokens'))
    expect(onChange).toHaveBeenCalledWith(true)
  })
})

describe('SegmentedControl', () => {
  function Harness() {
    const [v, setV] = useState<'dark' | 'light' | 'system'>('dark')
    return (
      <SegmentedControl
        aria-label="Theme"
        value={v}
        onValueChange={setV}
        options={[
          { value: 'dark', label: 'Dark' },
          { value: 'light', label: 'Light' },
          { value: 'system', label: 'System' },
        ]}
      />
    )
  }
  it('selects on click and moves with arrow keys', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('radio', { name: 'Light' }))
    expect(screen.getByRole('radio', { name: 'Light' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowRight' })
    expect(screen.getByRole('radio', { name: 'System' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowRight' })
    expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true')
  })
})

describe('Tabs', () => {
  it('switches tabs and renders the panel', () => {
    function Harness() {
      const [v, setV] = useState<'chat' | 'inspect'>('chat')
      return (
        <Tabs
          aria-label="Right panel"
          value={v}
          onValueChange={setV}
          items={[
            { value: 'chat', label: 'Chat' },
            { value: 'inspect', label: 'Inspect' },
          ]}
        >
          {(val) => <div>panel {val}</div>}
        </Tabs>
      )
    }
    render(<Harness />)
    expect(screen.getByRole('tabpanel')).toHaveTextContent('panel chat')
    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'End' })
    expect(screen.getByRole('tab', { name: 'Inspect' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel')).toHaveTextContent('panel inspect')
  })
})

describe('Select and Slider', () => {
  it('select reports the new value', () => {
    const onChange = vi.fn()
    render(
      <Select
        aria-label="Device"
        value={'desktop' as 'desktop' | 'mobile'}
        onValueChange={onChange}
        options={[
          { value: 'desktop', label: 'Desktop' },
          { value: 'mobile', label: 'Mobile' },
        ]}
      />,
    )
    fireEvent.change(screen.getByLabelText('Device'), { target: { value: 'mobile' } })
    expect(onChange).toHaveBeenCalledWith('mobile')
  })
  it('slider reports numbers', () => {
    const onChange = vi.fn()
    render(<Slider aria-label="Count" value={3} min={1} max={8} onValueChange={onChange} />)
    fireEvent.change(screen.getByLabelText('Count'), { target: { value: '5' } })
    expect(onChange).toHaveBeenCalledWith(5)
  })
})

describe('Menu', () => {
  it('opens, picks an item and closes', () => {
    const rename = vi.fn()
    render(
      <Menu
        trigger={(p) => <Button {...p}>More</Button>}
        items={[
          { label: 'Rename', onSelect: rename },
          'separator',
          { label: 'Delete', danger: true, onSelect: () => {} },
        ]}
      />,
    )
    expect(screen.queryByRole('menu')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Rename' })).toHaveFocus()
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' })
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveFocus()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }))
    expect(rename).toHaveBeenCalled()
    expect(screen.queryByRole('menu')).toBeNull()
  })
  it('closes on Escape', () => {
    render(
      <Menu
        trigger={(p) => <Button {...p}>More</Button>}
        items={[{ label: 'A', onSelect: () => {} }]}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
  })
})

describe('Dialog', () => {
  it('is labelled, focuses inside and closes on Escape', () => {
    const onClose = vi.fn()
    render(
      <Dialog open onClose={onClose} title="Export" description="Pick a format">
        <input aria-label="Name" data-autofocus />
      </Dialog>,
    )
    const dlg = screen.getByRole('dialog', { name: 'Export' })
    expect(dlg).toHaveAttribute('aria-modal', 'true')
    expect(screen.getByLabelText('Name')).toHaveFocus()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })
  it('renders nothing when closed', () => {
    render(
      <Dialog open={false} onClose={() => {}} title="X">
        body
      </Dialog>,
    )
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('confirm dialog focuses the confirm button', () => {
    const onConfirm = vi.fn()
    render(
      <ConfirmDialog
        open
        title="Delete?"
        confirmLabel="Delete"
        danger
        onConfirm={onConfirm}
        onCancel={() => {}}
      />,
    )
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onConfirm).toHaveBeenCalled()
  })
})

describe('Avatar', () => {
  it('derives initials', () => {
    expect(initials('Josh Hatchard')).toBe('JH')
    expect(initials('variant')).toBe('V')
    expect(initials('  ')).toBe('?')
    render(<Avatar name="Ada Lovelace" />)
    expect(screen.getByRole('img', { name: 'Ada Lovelace' })).toHaveTextContent('AL')
  })
})
