import { expect, test } from '@playwright/test'

// Josh's flow: home → design system → back (to home, not the canvas) → project → home.
test('navigation between home, design systems and projects', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('new-project').click()
  await page.getByRole('button', { name: 'Skip for now' }).click({ timeout: 15_000 })
  await expect(page.getByTestId('chat-input')).toBeVisible()

  // Home button in the top bar.
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  const sidebar = page.getByRole('navigation', { name: 'Home sections' })
  await expect(sidebar).toBeVisible()
  // The project is in the sidebar's project list.
  await expect(page.getByTestId('sidebar-projects').getByRole('button')).toHaveCount(1)

  // Design systems → open one → close: back on home, still on Design systems.
  await sidebar.getByRole('button', { name: /Design systems/ }).click()
  await page.getByTestId('design-system-card').first().getByRole('button').first().click()
  const editor = page.getByRole('dialog', { name: 'Design system' })
  await expect(editor).toBeVisible()
  await page.getByRole('button', { name: 'Close design system' }).click()
  await expect(editor).toBeHidden()
  await expect(sidebar).toBeVisible()
  await expect(sidebar.getByRole('button', { name: /Design systems/ })).toHaveAttribute(
    'aria-current',
    'page',
  )

  // Open the project from the sidebar, then back home with the breadcrumb.
  await page.getByTestId('sidebar-projects').getByRole('button').first().click()
  await expect(page.getByTestId('chat-input')).toBeVisible()
  await page.getByRole('button', { name: 'Variant', exact: true }).click()
  await expect(sidebar).toBeVisible()
})
