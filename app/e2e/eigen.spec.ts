import { test, expect } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
const route = (n: number) => '/#/walk/eigenvalue-tour?step=' + n;
for (const colorScheme of ['dark', 'light'] as const) {
  test('all seven experiments support ' + colorScheme + ' and reduced motion', async ({ page }) => {
    test.setTimeout(90000);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: colorScheme === 'dark' ? 360 : 1280, height: 900 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    for (let i = 1; i <= 7; i++) {
      await page.goto(route(i));
      const lab = page.locator('.ev');
      await expect(lab.locator('h2').first()).toHaveText(
        [
          'Hidden directions',
          'Hidden harmony',
          'A walk in steps',
          'The weakest link',
          'Heat finds a path',
          'A spectrum of waves',
          'Does order matter?',
        ][i - 1]!,
      );
      await expect(lab.getByRole('combobox')).toHaveValue('0.25');
      await expect(lab.locator('.ev-board svg')).toBeVisible();
      const clock = lab.locator('.ev-clock'),
        before = await clock.innerText();
      await lab.getByRole('button', { name: 'Step', exact: true }).press('Enter');
      await expect(clock).not.toHaveText(before);
      await lab.getByText('Show the math').click();
      await expect(lab.locator('details[open] p')).toBeVisible();
      await lab.getByRole('button', { name: 'Reset' }).click();
      await expect(clock).toHaveText(before);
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
test('network transfers are explicit, reversible and local', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const weight = page.getByLabel('Edge weight');
  await page.goto(route(3));
  await button('Cut bridge').click();
  await page.getByRole('link', { name: 'Next →' }).click();
  await expect(weight).toHaveValue('0.35');
  await button('Preview from Markov chains').click();
  await button('Cancel').click();
  await expect(weight).toHaveValue('0.35');
  await button('Preview from Markov chains').click();
  await button('Apply copy').click();
  await expect(weight).toHaveValue('0');
  await page.reload();
  await expect(weight).toHaveValue('0');
  await button('Restore previous').click();
  await expect(weight).toHaveValue('0.35');
  await page.goto(route(3));
  await expect(weight).toHaveValue('0');
  await page.goto(route(5));
  await button('Preview from Laplacian').click();
  await button('Apply copy').click();
  await expect(weight).toHaveValue('0.35');
});
test('drawing, playback and importing a wave', async ({ page }) => {
  await page.goto(route(6));
  const plot = page.locator('.ev-board svg');
  const box = (await plot.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.2, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByLabel('Sample height')).toHaveValue('0.75');
  await page.locator('.ev').getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('.ev-clock')).not.toHaveText('t = 0.0');
  await page.goto(route(7));
  await page.getByText('Preview from Fourier').click();
  await page.getByText('Apply copy').click();
  await page.getByText('Break symmetry').click();
  await page.getByLabel('Progress', { exact: true }).press('End');
  await expect(page.locator('.ev-readout')).not.toContainText('Max difference 0 ·');
  await page.getByText('Uniform ring', { exact: true }).click();
  await expect(page.locator('.ev-readout')).toContainText('Max difference 0 ·');
});
test('touch direction and keyboard alternatives work without storage', async ({ browser }) => {
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 375, height: 812 } });
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('disabled');
      },
    }),
  );
  await page.goto(route(1));
  const box = (await page.locator('.ev-board svg').boundingBox())!;
  await page.touchscreen.tap(box.x + box.width * 0.25, box.y + box.height * 0.5);
  await expect(page.getByLabel('Direction (°)')).toHaveValue(/^(179|180|181)$/);
  await page.getByLabel('Direction (°)').press('Home');
  await page.getByText('Reverse', { exact: true }).click();
  await expect(page.locator('.ev-readout')).toContainText('λ = 2');
  await page.goto(route(2));
  await page.goto(route(1));
  await expect(page.getByLabel('Direction (°)')).toHaveValue('0');
  await page.close();
});

test('invalid snapshots fall back and a paused oscillator reloads', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('atlas:eigen:v1:harmonic-oscillator', '{'));
  await page.goto(route(2));
  await page.getByRole('button', { name: 'Opposite' }).click();
  await page.getByLabel('Playback speed').selectOption('2');
  await page.getByRole('button', { name: 'Step', exact: true }).click();
  await page.reload();
  await expect(page.getByLabel('Playback speed')).toHaveValue('2');
  await expect(page.getByLabel('Right displacement')).toHaveValue('-0.8');
  await expect(page.locator('.ev-clock')).toHaveText('t = 0.1');
});
test('builds and restores complex and real eigenpairs without applying invalid drafts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 850 });
  await page.goto(route(1));
  await page.getByText('Quarter turn', { exact: true }).click();
  const summary = page.getByText('Build from eigenpairs', { exact: true });
  await summary.click();
  const inputs = page.locator('.eig-inputs input'),
    apply = page.getByRole('button', { name: 'Generate matrix' });
  await expect(page.locator('.eig-spectrum')).toContainText('λ₁ = i');
  await inputs.nth(1).fill('0');
  await expect(apply).toBeDisabled();
  await expect(page.locator('.eig-preview')).toContainText('nonzero imaginary');
  await inputs.nth(1).fill('-3');
  await inputs.nth(5).fill('2');
  await apply.click();
  await expect(page.locator('.eig-spectrum')).toContainText('λ₁ = 3i');
  await page.reload();
  await summary.click();
  await expect(inputs.nth(5)).toHaveValue('2');
  await expect(inputs.nth(1)).toHaveValue('-3');
  await page.getByRole('button', { name: 'Two real' }).click();
  await inputs.nth(5).fill('0');
  await expect(apply).toBeDisabled();
  await expect(page.locator('.eig-spectrum')).toContainText('λ₁ = 3i');
  await inputs.nth(5).fill('1');
  await apply.click();
  await expect(page.locator('.eig-spectrum')).toContainText('Two real modes');
  await page.getByText('Shear', { exact: true }).click();
  await expect(apply).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
