import { expect, test, type Page } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
const random = 'random-walk-to-renormalization',
  sar = 'sar-tour',
  eigen = 'eigenvalue-tour';
const walk = (id: string, n: number) => '/#/walk/' + id + '?step=' + n;
async function ready(page: Page) {
  const stage = page.locator('.ev-board [role=img]').first();
  await expect(stage).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('.ev-readout').first()).not.toContainText(/NaN|Infinity|Updating/);
}
for (const colorScheme of ['dark', 'light'] as const)
  for (const id of [random, sar]) {
    test(id + ' chapters · ' + colorScheme, async ({ page }) => {
      test.setTimeout(90000);
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await page.setViewportSize({ width: colorScheme === 'dark' ? 360 : 1200, height: 850 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      for (let n = 1; n <= (id === sar ? 6 : 5); n++) {
        await page.goto(walk(id, n));
        const lab = page.locator('.ev');
        await expect(lab.locator('.ev-eyebrow')).toContainText('0' + n + ' /');
        await ready(page);
        const clock = lab.locator('.ev-clock'),
          start = await clock.innerText();
        await lab.getByRole('button', { name: 'Step', exact: true }).press('Enter');
        await expect(clock).not.toHaveText(start);
        await ready(page);
        await lab.getByText('Show the math').click();
        await expect(lab.locator('details[open] p')).toBeVisible();
        await lab.locator('.ev-fields input').first().press('End');
        await lab.getByText('Reset', { exact: true }).click();
        await expect(clock).toHaveText(start);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        const result = await new AxeBuilder({ page })
          .include('.ev')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze();
        expect(
          result.violations.map((v) => [v.id, v.nodes.map((node) => node.failureSummary)]),
        ).toEqual([]);
      }
      expect(errors).toEqual([]);
    });
  }
test('two independent views, shared clock and image differences', async ({ page }) => {
  await page.goto(walk(sar, 1));
  await page.getByText('Compare', { exact: true }).click();
  const modal = page.getByRole('dialog'),
    left = modal.locator('.lab-slot').first(),
    right = modal.locator('.lab-slot').last();
  await expect(modal).toContainText('Max absolute difference 0.');
  await right.getByText('90 views').click();
  await expect(right.locator('.ev-clock')).toHaveText('Views 90');
  await expect(left.locator('.ev-clock')).toHaveText('Views 12');
  await modal.getByText('Show difference').click();
  await expect(modal.locator('.lab-delta canvas')).toBeVisible();
  await modal.getByText('Step together').click();
  await expect(right.locator('.ev-clock')).toHaveText('Views 13');
  await modal.getByText('Play together').click();
  await expect(left.locator('.ev-clock')).not.toHaveText('Views 13');
  await modal.getByText('Pause together').click();
  await modal.getByLabel('Right experiment').selectOption(random + '/markov-chains');
  await expect(modal.getByText('Step together')).toBeDisabled();
  await expect(modal.locator('.lab-delta canvas')).toBeHidden();
  await modal.getByText('Close', { exact: true }).click();
  await expect(page.locator('.ev-clock')).toHaveText('Views 12');
});
test('named copies, import preview, duplicate names and rejection are isolated', async ({
  page,
}) => {
  await page.goto(walk(random, 1));
  await page.getByText('All right').click();
  await page.getByText('Collections', { exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Experiment name').fill('Drift');
  await dialog.getByText('Save copy').click();
  await expect(dialog.locator('.lab-save-row')).toHaveCount(1);
  const download = page.waitForEvent('download');
  await dialog.getByText('Export collection').click();
  const path = await (await download).path();
  await page.reload();
  await page.getByText('Balanced').click();
  await page.getByText('Collections', { exact: true }).click();
  await expect(dialog.locator('.lab-save-row')).toHaveCount(1);
  await dialog.locator('[type=file]').setInputFiles(path!);
  await dialog.getByText('Import copies').click();
  await expect(dialog.locator('.lab-save-row')).toHaveCount(2);
  await dialog.locator('[type=file]').setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":1}'),
  });
  await expect(dialog).toContainText('Could not import');
  await expect(dialog.locator('.lab-save-row')).toHaveCount(2);
  await dialog.getByText('Open', { exact: true }).first().click();
  await expect(page.getByLabel('Right-step chance')).toHaveValue('1');
  await page.getByText('Restore previous').click();
  await expect(page.getByLabel('Right-step chance')).toHaveValue('0.5');
});
test('progress, direct links, fullscreen, storage fallback and resume', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'indexedDB', {
      get() {
        throw Error('disabled');
      },
    }),
  );
  await page.goto(walk(random, 2));
  await page.getByText('Fullscreen', { exact: true }).click();
  await page.getByText('Exit fullscreen').click();
  await page.getByText('Mark complete').click();
  await page.locator('.lab-toolbar a').click();
  await expect(page.locator('.lab-progress.complete')).toHaveCount(1);
  await page.locator('.lab-progress.complete').click();
  await page.getByText('Completed · Undo').click();
  await page.goBack();
  await expect(page.locator('.lab-progress.complete')).toHaveCount(0);
  await expect(page.locator('.lab-progress.explored')).toHaveCount(1);
  await page.goForward();
  await page.getByText('Collections', { exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Storage unavailable');
  await page.getByText('Save copy').click();
  await expect(page.locator('.lab-save-row')).toHaveCount(1);
});
for (const [src, n, dst, m, name] of [
  [random, 1, random, 2, 'Random walks'],
  [random, 1, random, 3, 'Random walks'],
  [random, 4, random, 5, 'Scale'],
  [eigen, 6, sar, 4, 'Fourier'],
  [sar, 2, sar, 3, 'Radon'],
  [sar, 3, sar, 5, 'Fourier'],
  [sar, 5, sar, 6, 'Radar'],
] as const) {
  test(`preview, cancel, copy and restore ${name} into ${dst} ${m}`, async ({ page }) => {
    await page.goto(walk(src, n));
    await ready(page);
    await page.getByRole('button', { name: 'Step', exact: true }).click();
    await ready(page);
    const original = await page.locator('.ev-readout').innerText();
    await page.goto(walk(dst, m));
    await ready(page);
    const before = await page.locator('.ev-readout').innerText();
    const preview = page.getByRole('button', { name: 'Preview from ' + name, exact: true });
    await preview.click();
    await page.getByText('Cancel', { exact: true }).click();
    await preview.click();
    await page.getByText('Apply copy').click();
    await page.getByText('Restore previous').click();
    await ready(page);
    await expect(page.locator('.ev-readout')).toHaveText(before);
    await page.goto(walk(src, n));
    await ready(page);
    await expect(page.locator('.ev-readout')).toHaveText(original);
  });
}
test('touch position, theme and playback cleanup', async ({ browser }) => {
  const p = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 900 } });
  await p.goto(walk(sar, 1));
  const stage = p.locator('.ev-board canvas');
  await stage.scrollIntoViewIfNeeded();
  const rect = (await stage.boundingBox())!;
  await p.touchscreen.tap(rect.x + rect.width * 0.25, rect.y + rect.height * 0.5);
  await expect(p.getByLabel('Horizontal', { exact: true })).toHaveValue('0');
  await p.goto(walk(sar, 5));
  await ready(p);
  await p.getByText('Play', { exact: true }).click();
  await p.goto(walk(random, 4));
  await ready(p);
  await p.getByText('Hot', { exact: true }).click();
  await p.getByText('Cold', { exact: true }).click();
  await ready(p);
  await expect(p.getByLabel('Temperature')).toHaveValue('1');
  await p.close();
});
