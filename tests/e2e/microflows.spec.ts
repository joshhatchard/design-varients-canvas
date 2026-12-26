import { expect, test } from '@playwright/test'

// Web build + mock provider: start a microflow from Variant's own variants
// picker, click a tab, try 3 ways, click through the carousel way and pick it.
test('microflow: play the variants picker, try 3 ways, pick the carousel', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('new-project').click()
  await page.getByRole('button', { name: 'Skip for now' }).click({ timeout: 15_000 })
  // Radix dialogs keep a closing overlay for a moment; it takes the pointer until then.
  await expect(page.locator('[role="dialog"]')).toHaveCount(0)

  const canvas = page.getByTestId('canvas')
  const box = (await canvas.boundingBox())!
  // Focus the app (not the chat input) so single-key shortcuts reach the canvas.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.keyboard.press('f')
  await page.getByTestId('frame-preset-microflow').click()
  await page.getByTestId('microflow-template-variants-picker').click()
  await expect(page.locator('[role="dialog"]')).toHaveCount(0)

  // Play mode by default: a tab click runs the interaction.
  await expect(page.getByTestId('flow-badge')).toBeVisible()
  const flow = page.frameLocator('iframe[title$=":canvas"]').first()
  const tabB = flow.getByRole('button', { name: /^B\b/ })
  await expect(tabB).toHaveAttribute('data-dv-state', 'inactive', { timeout: 10_000 })
  await tabB.click()
  await expect(tabB).toHaveAttribute('data-dv-state', 'active')
  await expect(flow.getByText('Variant B · Three plans')).toBeVisible()

  // Try 3 ways: three live frames side by side, each with its rationale.
  await page.getByTestId('try-3-ways').click()
  const cards = page.getByTestId('variant-card')
  await expect(cards).toHaveCount(3, { timeout: 20_000 })
  await expect(page.getByTestId('way-rationale')).toHaveCount(3, { timeout: 20_000 })
  await expect(page.locator('iframe[title$=":alt"]')).toHaveCount(3)

  // Click through the carousel way.
  const card = cards.filter({ hasText: 'Carousel' })
  const carousel = card.locator('iframe').contentFrame()
  const slides = carousel.locator('[data-dv-name="slides"] > article')
  await expect(slides.nth(0)).toHaveAttribute('data-dv-state', 'active', { timeout: 10_000 })
  // DEBUG(temporary): what the frame sees around the click.
  await carousel.locator('html').evaluate(() => {
    const w = window as unknown as { __log: string[] }
    w.__log = []
    for (const t of ['pointerdown', 'click'])
      document.addEventListener(
        t,
        (e) => w.__log.push(t + ':' + ((e.target as Element).outerHTML || '').slice(0, 60)),
        true,
      )
  })
  const nb = (await carousel.getByRole('button', { name: 'Next' }).boundingBox())!
  console.log(
    'top hit',
    JSON.stringify(nb),
    await page.evaluate(
      ([x, y]) => {
        const out: string[] = []
        for (let el = document.elementFromPoint(x!, y!); el; el = el.parentElement)
          out.push(
            el.tagName +
              '[' +
              (el.getAttribute('data-testid') || el.getAttribute('title') || '') +
              '] ' +
              String(el.className).slice(0, 50) +
              ' pe=' +
              getComputedStyle(el).pointerEvents,
          )
        return out.slice(0, 12).join(' < ')
      },
      [nb.x + nb.width / 2, nb.y + nb.height / 2],
    ),
  )
  await carousel.getByRole('button', { name: 'Next' }).click()
  await page.waitForTimeout(300)
  console.log(
    'carousel debug',
    await carousel.locator('html').evaluate(() => ({
      cls: document.documentElement.className,
      log: (window as unknown as { __log: string[] }).__log,
      states: Array.from(document.querySelectorAll('[data-dv-name="slides"] > article')).map((a) =>
        a.getAttribute('data-dv-state'),
      ),
    })),
  )
  await expect(slides.nth(1)).toHaveAttribute('data-dv-state', 'active')
  await expect(slides.nth(0)).toHaveAttribute('data-dv-state', 'inactive')

  // Pick it: the strip closes and the microflow is now the carousel.
  await card.hover()
  await card.getByRole('button', { name: 'Pick' }).click()
  await expect(cards).toHaveCount(0)
  await expect(flow.locator('[data-dv-action="next:slides"]')).toHaveCount(1)
})
