import { expect, test } from '@playwright/test'

// Web build + mock provider: copy, paste and drag elements inside a frame drawn by hand.
test('copy, paste and drag an element, with undo', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('new-project').click()
  await page.getByRole('button', { name: 'Skip for now' }).click({ timeout: 15_000 })
  await expect(page.locator('[role="dialog"], [data-state="closed"].fixed.inset-0')).toHaveCount(0)

  const box = (await page.getByTestId('canvas').boundingBox())!
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  await page.mouse.click(cx, cy)
  await page.keyboard.press('f')
  await expect(page.getByTestId('frame-presets')).toBeVisible()
  await page.mouse.move(cx - 200, cy - 160)
  await page.mouse.down()
  await page.mouse.move(cx + 80, cy + 140, { steps: 6 })
  await page.mouse.up()

  const frame = page.frameLocator('iframe[title$=":canvas"]').first()
  for (const block of [/Heading/, /Paragraph/]) {
    await page.keyboard.press('/')
    await page.getByRole('option', { name: block }).click()
  }
  const heading = frame.locator('h2')
  const paragraph = frame.locator('p')
  await expect(paragraph).toHaveCount(1, { timeout: 10_000 })
  const order = () => frame.locator('main > *').evaluateAll((els) => els.map((e) => e.tagName))
  const ids = () =>
    frame.locator('main > *').evaluateAll((els) => els.map((e) => e.getAttribute('data-dv-id')))
  await expect.poll(order).toEqual(['H2', 'P'])
  const [headingId, paragraphId] = await ids()

  // Typing in the chat first: selecting an element must take the keys away from it.
  const chat = page.getByTestId('chat-input')
  await chat.fill('hello')
  await heading.click()
  await expect(page.getByTestId('dv-selection-box')).toContainText('h2')
  await page.keyboard.press('ControlOrMeta+c')
  await page.keyboard.press('ControlOrMeta+v')
  await expect.poll(order).toEqual(['H2', 'H2', 'P'])
  expect(new Set(await ids()).size).toBe(3)
  await expect(chat).toHaveValue('hello')
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(ids).toEqual([headingId, paragraphId])

  // Drag the heading below the paragraph.
  await heading.click()
  await expect(page.getByTestId('dv-selection-box')).toContainText('h2')
  const from = (await heading.boundingBox())!
  const to = (await paragraph.boundingBox())!
  await page.mouse.move(from.x + 10, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + 10, to.y + to.height - 1, { steps: 8 })
  await expect(page.getByTestId('dv-drop-indicator')).toBeVisible()
  await page.mouse.up()
  await expect(page.getByTestId('dv-drop-indicator')).toHaveCount(0)
  await expect.poll(ids).toEqual([paragraphId, headingId])
  await expect(page.getByTestId('dv-selection-box')).toContainText('h2')

  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(ids).toEqual([headingId, paragraphId])
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect.poll(ids).toEqual([paragraphId, headingId])

  // Text copy and paste still belong to the chat input.
  await chat.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('ControlOrMeta+c')
  await page.keyboard.press('End')
  await page.keyboard.press('ControlOrMeta+v')
  await expect(chat).toHaveValue('hellohello')
  await expect.poll(ids).toEqual([paragraphId, headingId])
})
