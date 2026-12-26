import { expect, test } from '@playwright/test'

// Web build + mock AI: home → Design systems → New design system → 3 options →
// pick one → change radius and spacing → save → back on home with the new card.
test('pick a design system from three, fine-tune it and save it', async ({ page }) => {
  await page.goto('/')
  const sidebar = page.getByRole('navigation', { name: 'Home sections' })
  const systemsNav = sidebar.getByRole('button', { name: /Design systems/ })
  await systemsNav.click()
  await page.getByTestId('new-design-system').click()

  await page.getByLabel('Describe the feel').fill('calm fintech')
  await page.getByTestId('generate-systems').click()
  const options = page.getByTestId('system-option')
  await expect(options).toHaveCount(3, { timeout: 20_000 })
  // Every option shows a live preview of its own system.
  await expect(options.first().locator('iframe')).toBeVisible()
  await options.nth(1).getByRole('button', { name: /^Use / }).click()

  // Fine-tune: a few controls beside a big preview.
  const controls = page.getByRole('complementary', { name: 'Fine-tune' })
  await expect(controls).toBeVisible()
  await controls.getByRole('radio', { name: 'Pill' }).click()
  await expect(controls.getByRole('radio', { name: 'Pill' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await controls.getByRole('radio', { name: 'Roomy' }).click()
  await expect(controls.getByRole('radio', { name: 'Roomy' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await page.getByLabel('Design system name').fill('Ledger calm')
  await page.getByTestId('save-design-system').click()

  // Back on home, Design systems page, with the new system's card.
  const cards = page.getByTestId('design-system-card')
  await expect(cards).toHaveCount(1, { timeout: 15_000 })
  await expect(cards.first()).toContainText('Ledger calm')
  await expect(systemsNav).toHaveAttribute('aria-current', 'page')

  // Opening it goes to fine-tune (not the canvas) and keeps the saved tweaks.
  await cards.first().getByRole('button', { name: 'Open Ledger calm' }).click()
  await expect(controls.getByRole('radio', { name: 'Pill' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await page.getByRole('button', { name: 'Back to design systems' }).click()
  await expect(cards).toHaveCount(1)
})
