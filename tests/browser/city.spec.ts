import { expect, test } from '@playwright/test';

test('the city loads and the buttons move the camera', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes', { timeout: 20_000 });
  await expect(page.locator('#message')).toBeHidden();
  await expect(page.locator('.label', { hasText: 'Castello di Arechi' })).toBeVisible();
  const canvas = page.locator('canvas');
  const before = await canvas.screenshot();
  expect(before.length).toBeGreaterThan(100_000); // an empty picture is much smaller
  await page.getByRole('button', { name: 'Castello' }).click();
  await page.waitForTimeout(300);
  expect((await canvas.screenshot()).equals(before)).toBe(false);
  expect(errors).toEqual([]);
});

test('if a landmark is missing, the city still loads', async ({ page }) => {
  await page.route('**/castle.glb', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes', { timeout: 20_000 });
  await expect(page.locator('#message')).toBeHidden();
});

test('without WebGL there is a clear message', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('WebGL non disponibile');
});

test('on a phone the panel starts closed and nothing covers the buttons', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await expect(page.locator('#cityBox')).not.toHaveAttribute('open');
  const button = page.getByRole('button', { name: 'Lungomare' });
  await expect(button).toBeVisible({ timeout: 20_000 });
  const [b, f] = [await button.boundingBox(), await page.locator('footer').boundingBox()];
  expect(b!.y + b!.height).toBeLessThanOrEqual(f!.y);
});
