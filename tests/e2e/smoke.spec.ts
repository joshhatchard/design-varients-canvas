import { expect, test } from '@playwright/test'

// Web build + mock provider: create a project, skip the interview, ask for a screen,
// skip the page questions, get variants, pick one.
test('create a project and generate variants with the mock provider', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('new-project').click()
  await page.getByRole('button', { name: 'Skip for now' }).click({ timeout: 15_000 })
  await page.getByTestId('chat-input').fill('Add a landing page for a design tool')
  await page.getByTestId('chat-input').press('Enter')
  // A short page interview runs first (interview depth defaults to standard).
  await page.getByRole('button', { name: 'Skip, design it now' }).click({ timeout: 15_000 })
  // The variants panel is the picker: choose an option, then confirm it.
  const panel = page.getByTestId('variant-tray')
  await expect(panel.getByTestId('tray-thumb').nth(1)).toBeEnabled({ timeout: 20_000 })
  await panel.getByTestId('tray-thumb').nth(1).click()
  await panel.getByRole('button', { name: 'Confirm variant' }).click({ timeout: 20_000 })
  await expect(panel).toHaveCount(0)
  // The big side-by-side frames are off unless asked for.
  await expect(page.getByTestId('variant-card')).toHaveCount(0)
  await expect(page.locator('iframe').first()).toBeVisible()
})
