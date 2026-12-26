import { expect, test } from '@playwright/test'

// Web build: sticky notes and comments from the bottom bar, kept after a reload.
test('add a sticky note and a comment from the bottom bar', async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto('/')
  await page.getByTestId('new-project').click()
  await page
    .getByRole('button', { name: 'Skip for now' })
    .click({ timeout: 15_000 })
    .catch(() => {})
  await expect(page.locator('[role="dialog"]')).toHaveCount(0)

  const canvas = page.getByTestId('canvas')
  const box = (await canvas.boundingBox())!
  const pill = page.getByTestId('tool-pill')

  // Sticky: pick the tool, click the canvas, type.
  await pill.getByRole('button', { name: 'Sticky note (S)' }).click()
  await page.mouse.click(box.x + box.width * 0.35, box.y + box.height * 0.4)
  const sticky = page.locator('[data-testid="canvas-note"][data-kind="sticky"]')
  await expect(sticky).toHaveCount(1)
  await sticky.getByTestId('note-text').fill('Make the hero calmer')
  await page.keyboard.press('Escape')
  await expect(sticky).toContainText('Make the hero calmer')
  await sticky.hover()
  await sticky.getByTestId('note-color-pink').click()
  await expect(sticky).toHaveClass(/bg-pink-200/)

  // Comment: the C shortcut, click, type, resolve.
  await page.keyboard.press('c')
  await page.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.75)
  const comment = page.locator('[data-testid="canvas-note"][data-kind="comment"]')
  await expect(comment).toHaveCount(1)
  await comment.getByTestId('note-text').fill('Check this spacing')
  await comment.getByTestId('comment-resolve').click()
  await expect(comment).toHaveAttribute('data-resolved', 'true')

  // Both are saved with the project.
  await page.waitForTimeout(1500)
  await page.reload()
  await page
    .getByTestId('sidebar-project')
    .first()
    .click({ timeout: 15_000 })
    .catch(() => {})
  await expect(page.locator('[data-testid="canvas-note"][data-kind="sticky"]')).toContainText(
    'Make the hero calmer',
    { timeout: 15_000 },
  )
  await expect(page.locator('[data-testid="canvas-note"][data-kind="comment"]')).toHaveCount(1)
})
