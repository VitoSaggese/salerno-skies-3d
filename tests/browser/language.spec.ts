import { expect, test } from '@playwright/test';

test.use({ locale: 'en-US' });

test('follows the browser language, then switches without losing the time', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByLabel('Date and time').fill('2026-01-15T22:30');
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('link', { name: 'Italiano' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'it');
  await expect(page.locator('.time')).toHaveText(/^22:30:/);
  await expect(page.getByRole('button', { name: 'Pausa' })).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/'); // the choice is remembered
  await expect(page.getByRole('link', { name: 'English' })).toBeVisible();
});
