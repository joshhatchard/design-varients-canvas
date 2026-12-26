import { expect, test } from '@playwright/test'

// Josh's flow: one sidebar everywhere. Project → Design systems (home) → open one → close
// (back on home, not the canvas) → project from the sidebar → Home.
test('navigation between home, design systems and projects', async ({ page }) => {
  await page.goto('/')
  const sidebar = page.getByRole('navigation', { name: 'Sidebar' })
  await expect(sidebar).toBeVisible()
  await page.getByTestId('new-project').click()
  await page.getByRole('button', { name: 'Skip for now' }).click({ timeout: 15_000 })
  await expect(page.getByTestId('chat-input')).toBeVisible()

  // Inside the project the same sidebar stays, with the open project expanded.
  await expect(sidebar).toBeVisible()
  await expect(sidebar.getByLabel('Project name')).toBeVisible()
  await expect(sidebar.getByRole('tree', { name: 'Pages' })).toBeVisible()

  // A home section from inside the project goes home to it.
  const systems = sidebar.getByRole('button', { name: /^Design systems/ })
  await systems.click()
  await expect(page.getByTestId('chat-input')).toBeHidden()
  await expect(systems).toHaveAttribute('aria-current', 'page')
  await expect(sidebar.getByTestId('sidebar-project')).toHaveCount(1)

  // Open a design system (fine-tune on home) → back: still on Design systems.
  await page.getByTestId('design-system-card').first().getByRole('button').first().click()
  const tune = page.getByRole('complementary', { name: 'Fine-tune' })
  await expect(tune).toBeVisible()
  await page.getByRole('button', { name: 'Back to design systems' }).click()
  await expect(tune).toBeHidden()
  await expect(systems).toHaveAttribute('aria-current', 'page')

  // Open the project from the sidebar, then Home takes you back.
  await sidebar.getByTestId('sidebar-project').first().click()
  await expect(page.getByTestId('chat-input')).toBeVisible()
  await sidebar.getByRole('button', { name: 'Home', exact: true }).click()
  await expect(page.getByTestId('chat-input')).toBeHidden()
  await expect(sidebar.getByRole('button', { name: 'Home', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )

  // The sidebar collapses and comes back.
  await sidebar.getByRole('button', { name: 'Hide sidebar' }).click()
  await expect(sidebar).toBeHidden()
  await page.getByRole('button', { name: 'Show sidebar' }).click()
  await expect(sidebar).toBeVisible()
})
