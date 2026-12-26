import { expect, test } from '@playwright/test'

// The variants panel beside the screen: try an option on the page, then confirm it.
test('pick a variant in the panel and confirm it', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('new-project').click()
  await page.getByRole('button', { name: 'Skip for now' }).click({ timeout: 15_000 })
  await page.getByTestId('chat-input').fill('Add a landing page for a design tool')
  await page.getByTestId('chat-input').press('Enter')
  await page.getByRole('button', { name: 'Skip, design it now' }).click({ timeout: 15_000 })

  const panel = page.getByTestId('variant-tray')
  await expect(panel).toBeVisible({ timeout: 20_000 })
  await expect(panel).toContainText('variants')
  const thumbs = panel.getByTestId('tray-thumb')
  await expect(thumbs).toHaveCount(3, { timeout: 20_000 })
  await expect(thumbs.nth(1)).toBeEnabled({ timeout: 20_000 })

  await thumbs.nth(1).click()
  await expect(thumbs.nth(1)).toHaveAttribute('aria-pressed', 'true')
  await expect(panel).toContainText('2 of 3')
  const confirm = panel.getByRole('button', { name: 'Confirm variant' })
  await expect(confirm).toBeEnabled({ timeout: 20_000 })
  await confirm.click()
  await expect(panel).toHaveCount(0)

  // The set isn't lost: the chat message brings it back, and so does the screen's toolbar.
  await page.getByRole('button', { name: 'Show variants' }).click()
  await expect(thumbs).toHaveCount(3)
  await panel.getByRole('button', { name: 'Cancel' }).click()
  await expect(panel).toHaveCount(0)
  await page.getByTestId('earlier-variants').click()
  await page.getByRole('menuitem').first().click()
  await expect(thumbs).toHaveCount(3)
})
