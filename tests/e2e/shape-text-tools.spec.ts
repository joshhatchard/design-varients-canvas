import { expect, test } from '@playwright/test'

// Web build: draw shapes and text by hand, move and delete them, keep them after a reload.
test('draw a rectangle, an ellipse and text, move and delete, and reopen', async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto('/')
  await page.getByTestId('new-project').click()
  await page.getByRole('button', { name: 'Skip for now' }).click({ timeout: 15_000 })
  await expect(page.locator('[role="dialog"], [data-state="closed"].fixed.inset-0')).toHaveCount(0)

  const box = (await page.getByTestId('canvas').boundingBox())!
  const cx = Math.round(box.x + box.width / 2)
  const cy = Math.round(box.y + box.height / 2)
  const drag = async (x1: number, y1: number, x2: number, y2: number) => {
    await page.mouse.move(x1, y1)
    await page.mouse.down()
    await page.mouse.move(x2, y2, { steps: 6 })
    await page.mouse.up()
  }
  const pill = page.getByTestId('tool-pill')
  // A key pressed inside a frame reaches the app a little later, so wait for the tool.
  const pickTool = async (key: string, name: string) => {
    await page.keyboard.press(key)
    await expect(pill.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true')
  }
  await page.mouse.click(cx, cy)
  await page.keyboard.press('f')
  await drag(cx - 200, cy - 160, cx + 100, cy + 140)
  await expect(page.locator('iframe[title$=":canvas"]')).toHaveCount(1)

  // A dragged rectangle lands exactly where it was drawn.
  await pill.getByRole('button', { name: 'Rectangle (R)' }).click()
  await drag(cx - 150, cy - 100, cx - 50, cy - 40)
  const frame = page.frameLocator('iframe[title$=":canvas"]').first()
  const rect = frame.locator('main > div').first()
  const near = async (x: number, y: number, width: number, height: number) => {
    await expect
      .poll(async () => {
        const b = await rect.boundingBox()
        return (
          !!b &&
          Math.max(
            Math.abs(b.x - x),
            Math.abs(b.y - y),
            Math.abs(b.width - width),
            Math.abs(b.height - height),
          ) <= 1.5
        )
      })
      .toBe(true)
  }
  await near(cx - 150, cy - 100, 100, 60)
  await expect(rect).toHaveCSS('background-color', /^(?!rgba\(0, 0, 0, 0\))/)
  await expect(page.getByTestId('dv-selection-box')).toContainText('div')

  // Dragging it moves it freely, in one undo step.
  await drag(cx - 100, cy - 70, cx - 60, cy - 20)
  await near(cx - 110, cy - 50, 100, 60)
  // The frame already shows the move while dragging; let the app commit it before undoing.
  await page.waitForTimeout(200)
  await page.keyboard.press('ControlOrMeta+z')
  await near(cx - 150, cy - 100, 100, 60)

  // Text takes the keys straight away, then can be edited again.
  await pickTool('t', 'Text (T)')
  await page.mouse.click(cx - 150, cy + 40)
  const text = frame.locator('p')
  await expect(text).toHaveAttribute('contenteditable', 'plaintext-only')
  await page.keyboard.type('Hello there')
  await page.keyboard.press('Enter')
  await expect(text).toHaveText('Hello there')
  await text.dblclick()
  await expect(text).toHaveAttribute('contenteditable', 'plaintext-only')
  await page.keyboard.type('Hi again')
  await page.keyboard.press('Enter')
  await expect(text).toHaveText('Hi again')

  // An ellipse, deleted again.
  await pickTool('o', 'Ellipse (O)')
  await drag(cx, cy, cx + 60, cy + 40)
  await expect(frame.locator('main > div')).toHaveCount(2)
  await page.keyboard.press('Backspace')
  await expect(frame.locator('main > div')).toHaveCount(1)

  // Text outside every frame gets a frame of its own, and typing works there too.
  await pickTool('t', 'Text (T)')
  await page.mouse.click(cx - 200, cy + 220)
  await expect(page.locator('iframe[title$=":canvas"]')).toHaveCount(2)
  const loose = page.frameLocator('iframe[title$=":canvas"]').nth(1).locator('p')
  await expect(loose).toHaveAttribute('contenteditable', 'plaintext-only', { timeout: 10_000 })
  await page.keyboard.type('Loose')
  await page.keyboard.press('Enter')
  await expect(loose).toHaveText('Loose')

  // Saved with the project.
  await page.waitForTimeout(1500)
  await page.reload()
  await page
    .getByTestId('sidebar-project')
    .first()
    .click({ timeout: 15_000 })
    .catch(() => {})
  await expect(text).toHaveText('Hi again', { timeout: 15_000 })
  await expect(rect).toHaveAttribute('style', /position:\s*absolute/)
  await expect(loose).toHaveText('Loose')
})
