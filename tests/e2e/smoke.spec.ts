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
  await expect(page.getByRole('button', { name: 'Pick' }).first()).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: 'Pick' }).first().click()
  await expect(page.locator('iframe').first()).toBeVisible()
})
