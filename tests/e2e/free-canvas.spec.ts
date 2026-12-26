import { expect, test } from '@playwright/test'

// Web build + mock provider: draw a frame by hand, add a heading from the block
// menu, edit its text in place, undo.
test('draw a frame, insert a heading and edit its text', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('new-project').click()
  await page.getByRole('button', { name: 'Skip for now' }).click({ timeout: 15_000 })

  const canvas = page.getByTestId('canvas')
  const box = (await canvas.boundingBox())!
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  // Focus the app (not the chat input) so single-key shortcuts reach the canvas.
  await page.mouse.click(cx, cy)
  await page.keyboard.press('f')
  await expect(page.getByTestId('frame-presets')).toBeVisible()

  await page.mouse.move(cx - 160, cy - 120)
  // Debug: what's under the pointer where the drag starts.
  console.log(
    'canvas box',
    JSON.stringify(box),
    'at drag start:',
    await page.evaluate(
      ([x, y]) => {
        const el = document.elementFromPoint(x!, y!)
        const chain: string[] = []
        for (let e: Element | null = el; e && chain.length < 6; e = e.parentElement)
          chain.push(
            `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}[${e.getAttribute('data-testid') ?? ''}] .${String(e.className).slice(0, 60)}`,
          )
        return chain.join(' < ')
      },
      [cx - 160, cy - 120],
    ),
  )
  await page.mouse.down()
  await page.mouse.move(cx + 80, cy + 100, { steps: 6 })
  await expect(page.getByTestId('frame-draft')).toBeVisible()
  await page.mouse.up()

  // The new, selected frame invites a description and offers the toolbar.
  await expect(page.getByTestId('blank-frame-ask')).toBeVisible()
  await expect(page.getByTestId('selection-toolbar')).toBeVisible()

  await page.keyboard.press('/')
  await page.getByRole('option', { name: /Heading/ }).click()

  const frame = page.frameLocator('iframe[title$=":canvas"]').first()
  const heading = frame.locator('h2')
  await expect(heading).toHaveText('Heading', { timeout: 10_000 })

  await heading.dblclick()
  await expect(heading).toHaveAttribute('contenteditable', 'plaintext-only')
  await page.keyboard.type('Hello canvas')
  await page.keyboard.press('Enter')
  await expect(heading).not.toHaveAttribute('contenteditable')
  await expect(heading).toHaveText('Hello canvas')

  // One undo step per edit.
  await page.keyboard.press('ControlOrMeta+z')
  await expect(heading).toHaveText('Heading')
})
