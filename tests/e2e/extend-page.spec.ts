import { expect, test, type Locator } from '@playwright/test'

/**
 * Josh's flow: make a landing page (its hero fills the 1024px viewport), then
 * ask for the sections underneath. Each option must show the page with the
 * new sections, not just the hero: the frame grows to the whole page and the
 * new section is inside the visible frame.
 */
test('options for new sections show the whole page, not just the hero', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('new-project').click()
  await page.getByRole('button', { name: 'Skip for now' }).click({ timeout: 15_000 })
  await page.getByTestId('chat-input').fill('Add a landing page for a design tool')
  await page.getByTestId('chat-input').press('Enter')
  await page.getByRole('button', { name: 'Skip, design it now' }).click({ timeout: 15_000 })
  const panel = page.getByTestId('variant-tray')
  await expect(panel.getByTestId('tray-thumb').nth(0)).toBeEnabled({ timeout: 20_000 })
  await panel.getByTestId('tray-thumb').nth(0).click()
  await panel.getByRole('button', { name: 'Confirm variant' }).click({ timeout: 20_000 })
  await expect(panel).toHaveCount(0)

  await page
    .getByTestId('chat-input')
    .fill('Build the next sections of the landing page underneath')
  await page.getByTestId('chat-input').press('Enter')
  await expect(panel.getByTestId('tray-thumb')).toHaveCount(3, { timeout: 20_000 })
  await expect(panel.getByTestId('tray-thumb').nth(0)).toBeEnabled({ timeout: 20_000 })
  // Try the first option on the screen: the flip view shows that option in place.
  const thumb = panel.getByTestId('tray-thumb').nth(0)
  if ((await thumb.getAttribute('aria-pressed')) !== 'true') await thumb.click()
  const frame = page.getByTestId('variant-flip').locator('iframe')
  const added = frame.contentFrame().getByText(/Mock features \d/)
  await expect(added).toBeAttached({ timeout: 15_000 })
  const last = frame.contentFrame().getByText(/Mock showcase \d/)
  // What was there (the hero) is still at the top; the new sections come after it.
  await expect(frame.contentFrame().locator('#dv-root > * > *').first()).not.toContainText(
    'Mock features',
  )

  // The frame grows past the 1024px viewport to fit the page, and the new
  // section sits inside it.
  await expect.poll(async () => (await frameHeight(frame)) > 1024, { timeout: 10_000 }).toBe(true)
  const f = await frame.boundingBox()
  const a = await last.boundingBox()
  expect(f && a).toBeTruthy()
  expect(a!.y + a!.height).toBeLessThanOrEqual(f!.y + f!.height + 1)
})

async function frameHeight(frame: Locator): Promise<number> {
  return frame.evaluate((el) => parseFloat((el as HTMLIFrameElement).style.height))
}
