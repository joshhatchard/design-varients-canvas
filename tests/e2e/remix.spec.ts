import { expect, test } from '@playwright/test'

// Remix: say what you like in two options and get a new set; stopping it brings the first set back.
test('remix two variants, then cancel a second remix', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('new-project').click()
  await page.getByRole('button', { name: 'Skip for now' }).click({ timeout: 15_000 })
  await page.getByTestId('chat-input').fill('Add a landing page for a design tool')
  await page.getByTestId('chat-input').press('Enter')
  await page.getByRole('button', { name: 'Skip, design it now' }).click({ timeout: 15_000 })

  const panel = page.getByTestId('variant-tray')
  const remix = panel.getByRole('button', { name: 'Remix' })
  const dialog = page.getByTestId('remix-dialog')
  const fillRemix = async () => {
    await remix.click({ timeout: 20_000 })
    await dialog.getByRole('button', { name: 'Overall look from A' }).click()
    await dialog.getByRole('textbox', { name: 'What you like about B' }).fill('the buttons')
  }

  await fillRemix()
  await dialog.getByRole('button', { name: 'Create remixes' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(panel.getByLabel('Generating')).toBeVisible()
  await expect(remix).toBeVisible({ timeout: 20_000 })

  await fillRemix()
  await dialog.getByRole('button', { name: 'Create remixes' }).click()
  await expect(panel.getByLabel('Generating')).toBeVisible()
  await panel.getByRole('button', { name: 'Cancel' }).click()
  await expect(remix).toBeVisible()
  await expect(panel.getByTestId('tray-thumb')).toHaveCount(3)
  await expect(panel).not.toContainText('Failed')
})
