import { expect, test, type Locator } from '@playwright/test'

// Web build: resize a shape and text by their handles; text wraps, undo and reopening work.
test('resize a rectangle and wrap text with the mouse', async ({ page }) => {
  test.setTimeout(60_000)
  // A web font arriving halfway would change the text's size.
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort())
  await page.goto('/')
  await page.getByTestId('new-project').click()
  await page.getByRole('button', { name: 'Skip for now' }).click({ timeout: 15_000 })
  await expect(page.locator('[role="dialog"], [data-state="closed"].fixed.inset-0')).toHaveCount(0)

  const box = (await page.getByTestId('canvas').boundingBox())!
  const cx = Math.round(box.x + box.width / 2)
  const cy = Math.round(box.y + box.height / 2)
  const drag = async (x1: number, y1: number, x2: number, y2: number, release = true) => {
    await page.mouse.move(x1, y1)
    await page.mouse.down()
    await page.mouse.move(x2, y2, { steps: 6 })
    if (release) await page.mouse.up()
  }
  const dragHandle = async (handle: string, dx: number, dy: number, release = true) => {
    const h = (await page.getByTestId(`element-resize-${handle}`).boundingBox())!
    const x = h.x + h.width / 2
    const y = h.y + h.height / 2
    await drag(x, y, x + dx, y + dy, release)
  }
  const size = (l: Locator) =>
    l.evaluate((e) => {
      const { offsetWidth, offsetHeight } = e as HTMLElement
      return { width: offsetWidth, height: offsetHeight }
    })
  // The handles sit on the outline, so this also says where they are.
  const outlined = (s: { width: number; height: number }) =>
    expect(page.getByTestId('dv-selection-box')).toContainText(`${s.width} × ${s.height}`)
  // The frame catches up with the mouse a little later: wait for the whole drag, not its first step.
  const settled = async (l: Locator, width: number) => {
    await expect
      .poll(async () => Math.abs((await size(l)).width - width), { timeout: 10_000 })
      .toBeLessThanOrEqual(1)
    return size(l)
  }

  await page.mouse.click(cx, cy)
  await page.keyboard.press('f')
  await drag(cx - 200, cy - 160, cx + 100, cy + 140)
  await expect(page.locator('iframe[title$=":canvas"]')).toHaveCount(1)
  await page.keyboard.press('r')
  await drag(cx - 150, cy - 100, cx - 50, cy - 40)
  const frame = page.frameLocator('iframe[title$=":canvas"]').first()
  const rect = frame.locator('main > div').first()
  const before = await size(rect)
  const zoom = (await rect.boundingBox())!.width / before.width
  await outlined(before)

  // The outline and label follow while dragging; Escape puts the size back.
  await dragHandle('se', 40, 30, false)
  const during = await settled(rect, before.width + 40 / zoom)
  expect(during.height).toBeGreaterThan(before.height)
  await outlined(during)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('element-resize-se')).toHaveCount(0)
  await page.mouse.up()
  await expect.poll(() => size(rect)).toEqual(before)

  // One undo step.
  await page.mouse.click(cx - 100, cy - 70)
  await outlined(before)
  await dragHandle('se', 40, 30)
  await expect.poll(() => size(rect)).toEqual(during)
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(() => size(rect)).toEqual(before)
  await outlined(before)
  await dragHandle('se', 40, 30)
  await expect.poll(() => size(rect)).toEqual(during)

  // Narrower text wraps and grows taller.
  await page.keyboard.press('t')
  // A key pressed inside the frame reaches the app a little later.
  await expect(page.getByRole('button', { name: 'Text (T)' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.mouse.click(cx - 150, cy + 40)
  const text = frame.locator('p')
  await expect(text).toHaveAttribute('contenteditable', 'plaintext-only')
  await page.keyboard.type('Hello there everyone')
  await page.keyboard.press('Enter')
  await expect(text).toHaveText('Hello there everyone')
  const line = await size(text)
  await outlined(line)
  const half = (await text.boundingBox())!.width / 2
  await dragHandle('e', -half, 0)
  const wrapped = await settled(text, line.width / 2)
  expect(wrapped.height).toBeGreaterThan(line.height)
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(() => size(text)).toEqual(line)
  await outlined(line)
  await dragHandle('e', -half, 0)
  await expect.poll(() => size(text)).toEqual(wrapped)
  await page.screenshot({ path: test.info().outputPath('wrapped.png') })

  // Saved with the project.
  await page.waitForTimeout(1500)
  await page.reload()
  await page
    .getByTestId('sidebar-project')
    .first()
    .click({ timeout: 15_000 })
    .catch(() => {})
  await expect(text).toHaveText('Hello there everyone', { timeout: 15_000 })
  await expect.poll(() => size(text)).toEqual(wrapped)
  await expect.poll(() => size(rect)).toEqual(during)
})
