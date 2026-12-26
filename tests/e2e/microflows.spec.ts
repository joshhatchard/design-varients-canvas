import { expect, test } from '@playwright/test'

// Web build + mock provider: start a microflow from Variant's own variants
// picker and play it as a real prototype, try 3 ways, swipe the carousel way
// with the mouse, switch to Edit and select an element, then pick the carousel.
test('microflow: play the picker, try 3 ways, swipe the carousel, edit, pick', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('new-project').click()
  await page.getByRole('button', { name: 'Skip for now' }).click({ timeout: 15_000 })
  // Radix dialogs keep a closing overlay for a moment; it takes the pointer until then.
  await expect(page.locator('[role="dialog"]')).toHaveCount(0)

  const canvas = page.getByTestId('canvas')
  const box = (await canvas.boundingBox())!
  // Focus the app (not the chat input) so single-key shortcuts reach the canvas.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.keyboard.press('f')
  await page.getByTestId('frame-preset-microflow').click()
  await page.getByTestId('microflow-template-variants-picker').click()
  await expect(page.locator('[role="dialog"]')).toHaveCount(0)

  // Play mode by default: the template runs as a prototype in its own sandboxed frame.
  await expect(page.getByTestId('flow-badge')).toBeVisible()
  await expect(page.locator('iframe[title$=":canvas"][data-prototype]')).toHaveCount(1)
  const flow = page.frameLocator('iframe[title$=":canvas"]').first()
  const root = flow.locator('[data-part="root"]')
  const tabB = flow.getByRole('tab', { name: /^B\b/ })
  await expect(tabB).toHaveAttribute('data-state', 'inactive', { timeout: 10_000 })
  await tabB.click()
  await expect(tabB).toHaveAttribute('data-state', 'active')
  await expect(root).toHaveAttribute('data-active-index', '1')
  await expect(flow.locator('[data-part="panel"]').nth(1)).toHaveAttribute('data-state', 'active')

  // Try 3 ways: three playable prototypes side by side, each with its rationale.
  await page.getByTestId('try-3-ways').click()
  const cards = page.getByTestId('variant-card')
  await expect(cards).toHaveCount(3, { timeout: 20_000 })
  await expect(page.getByTestId('way-rationale')).toHaveCount(3, { timeout: 20_000 })
  await expect(page.locator('iframe[title$=":alt"][data-prototype]')).toHaveCount(3)
  // Labels read as letter + name.
  await expect(page.getByTestId('variant-card-label').nth(2)).toContainText('Carousel')

  // Swipe the carousel way: drag across its track with the mouse.
  const card = cards.filter({ hasText: 'Carousel' })
  const frameEl = card.locator('iframe')
  const carousel = frameEl.contentFrame()
  const carouselRoot = carousel.locator('[data-part="root"]')
  await expect(carouselRoot).toHaveAttribute('data-active-index', '0', { timeout: 10_000 })
  await expect(carousel.locator('[data-part="track"]')).toBeVisible()
  await expect(page.locator('[role="dialog"]')).toHaveCount(0)
  const f = (await frameEl.boundingBox())!
  const y = f.y + f.height * 0.5
  await page.mouse.move(f.x + f.width * 0.72, y)
  await page.mouse.down()
  await page.mouse.move(f.x + f.width * 0.5, y, { steps: 6 })
  await page.mouse.move(f.x + f.width * 0.24, y, { steps: 6 })
  await page.mouse.up()
  await expect(carouselRoot).toHaveAttribute('data-active-index', '1')
  await expect(carousel.locator('[data-part="dot"]').nth(1)).toHaveAttribute('data-state', 'active')

  // Edit: the microflow becomes a plain screen frame where elements can be selected.
  await page.getByRole('radio', { name: 'Edit' }).click()
  await expect(page.locator('iframe[title$=":canvas"][data-prototype]')).toHaveCount(0)
  const editFrame = page.frameLocator('iframe[title$=":canvas"]').first()
  await editFrame.getByText('Pick one to replace the page').click()
  await expect(page.getByTestId('dv-selection-box')).toBeVisible()

  // Pick the carousel: the strip closes and the microflow is now the carousel, still a prototype.
  await card.hover()
  await card.getByRole('button', { name: 'Pick' }).click()
  await expect(cards).toHaveCount(0)
  await expect(editFrame.locator('[data-part="slide"]')).toHaveCount(3)
  await page.getByRole('radio', { name: 'Play' }).click()
  await expect(page.locator('iframe[title$=":canvas"][data-prototype]')).toHaveCount(1)
})
