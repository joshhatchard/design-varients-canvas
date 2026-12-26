import { test, type Page } from '@playwright/test'

/**
 * Screenshots of every main screen, dark and light, for design review
 * (DESIGN.md). Runs only in CI's `screens` job (SCREENS=1), which uploads
 * test-results/screens as an artifact and to the ci-screens branch. Each shot is best-effort: a screen
 * that can't be reached is skipped, never failed.
 */
test.skip(!process.env.SCREENS, 'Set SCREENS=1 to take design screenshots')
test.setTimeout(180_000)

// Style candidates to shoot (DESIGN.md); 'classic' is the current look.
const styles = (process.env.SCREENS_DS ?? 'classic,linear,techy,balanced').split(',')

for (const ds of styles)
  for (const scheme of ['dark', 'light'] as const) {
    test(`screens (${ds}, ${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      const shot = async (name: string, prepare?: () => Promise<unknown>) => {
        try {
          if (prepare) await prepare()
          await page.waitForTimeout(400)
          await page.screenshot({
            path: `test-results/screens/${ds}/${scheme}-${name}.jpg`,
            type: 'jpeg',
            quality: 82,
          })
        } catch (e) {
          console.log(`skipped ${name}: ${(e as Error).message.split('\n')[0]}`)
        }
      }
      const t = 15_000
      await page.goto(`/?ds=${ds}&theme=${scheme}`)
      await shot('01-home-empty')
      await shot('02-onboarding', () => page.getByTestId('new-project').click({ timeout: t }))
      await page
        .getByRole('button', { name: 'Skip for now' })
        .click({ timeout: t })
        .catch(() => {})
      await shot('03-canvas-empty')
      await page.getByTestId('chat-input').fill('Add a landing page for a design tool')
      await page.getByTestId('chat-input').press('Enter')
      await shot('04-page-interview', () =>
        page.getByTestId('page-interview').waitFor({ timeout: t }),
      )
      await page
        .getByRole('button', { name: 'Skip, design it now' })
        .click({ timeout: t })
        .catch(() => {})
      await shot('05-generating', () =>
        page.getByTestId('variant-card').first().waitFor({ timeout: t }),
      )
      await shot('06-variants', () =>
        page.getByRole('button', { name: 'Pick' }).first().waitFor({ timeout: 30_000 }),
      )
      await shot('07-canvas-picked', async () => {
        await page.getByRole('button', { name: 'Pick' }).first().click({ timeout: t })
        await page.keyboard.press('Shift+1')
      })
      await shot('08-element-selected', () =>
        page
          .locator('iframe')
          .first()
          .contentFrame()
          .locator('[data-dv-id]')
          .nth(3)
          .click({ timeout: t }),
      )
      await page.keyboard.press('Escape')
      // The design system editor opens from the command palette (no right-panel tab any more).
      await shot('09-design-system', async () => {
        await openPalette(page)
        await page.getByPlaceholder('Search actions and screens').fill('Open design system')
        await page.keyboard.press('Enter')
        await page.getByRole('dialog', { name: 'Design system' }).waitFor({ timeout: t })
      })
      await page.keyboard.press('Escape')
      await shot('10-export', () =>
        page.getByRole('button', { name: 'Export' }).first().click({ timeout: t }),
      )
      await page.keyboard.press('Escape')
      await shot('11-command-palette', () => openPalette(page))
      await page.keyboard.press('Escape')
      await shot('12-settings', () => page.keyboard.press('ControlOrMeta+Comma'))
      for (const section of ['Appearance', 'AI engine', 'Shortcuts']) {
        await shot(`13-settings-${section.toLowerCase().replace(/\s+/g, '-')}`, () =>
          page.getByRole('button', { name: section }).first().click({ timeout: 5_000 }),
        )
      }
      await page.keyboard.press('Escape')
      await shot('14-canvas-sidebar-hidden', () =>
        page.getByRole('button', { name: 'Hide sidebar' }).click({ timeout: 5_000 }),
      )
      await page
        .getByRole('button', { name: 'Show sidebar' })
        .click({ timeout: 5_000 })
        .catch(() => {})
      await shot('15-home-projects', () =>
        page
          .getByRole('navigation', { name: 'Sidebar' })
          .getByRole('button', { name: /^Recents/ })
          .click({ timeout: 5_000 }),
      )
      // Microflows: a fresh project, Variant's own variants picker, then its 3 ways.
      await shot('19-microflows', async () => {
        await page.getByTestId('new-project').click({ timeout: t })
        await page
          .getByRole('button', { name: 'Skip for now' })
          .click({ timeout: t })
          .catch(() => {})
        await page.locator('[role="dialog"]').first().waitFor({ state: 'detached', timeout: t })
        const box = (await page.getByTestId('canvas').boundingBox())!
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
        await page.keyboard.press('f')
        await page.getByTestId('frame-preset-microflow').click({ timeout: t })
        await page.getByTestId('microflow-template-variants-picker').click({ timeout: t })
        await page.locator('[role="dialog"]').first().waitFor({ state: 'detached', timeout: t })
        await page.getByTestId('try-3-ways').click({ timeout: t })
        await page.getByTestId('way-rationale').nth(2).waitFor({ timeout: 30_000 })
      })
    })
  }

async function openPalette(page: Page) {
  await page.keyboard.press('ControlOrMeta+Shift+P')
  if (!(await page.getByRole('dialog').count())) await page.keyboard.press('ControlOrMeta+P')
}
