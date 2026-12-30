import { expect, test } from '@playwright/test';

// The visitor is in New York, but must still see and enter Salerno time
test.use({ locale: 'it-IT', timezoneId: 'America/New_York' });

for (const [season, instant, time, type] of [
  ['winter', '2026-01-15T12:00:00Z', '13:00:00', 'ora solare'],
  ['summer', '2026-07-15T12:00:00Z', '14:00:00', 'ora legale'],
] as const) {
  test(`Salerno time from New York, ${season}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(instant));
    await page.goto('/');
    await expect(page.locator('.time')).toHaveText(time);
    await expect(page.locator('.date + .details')).toHaveText(`In diretta · ${type}`);
  });
}

test('chosen date, speeds and back to the present', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByLabel('Data e ora').fill('2026-08-12T22:30');
  await expect(page.locator('.time')).toHaveText(/^22:30:/);
  await expect(page.locator('.date')).toHaveText('mercoledì 12 agosto 2026');
  await expect(page.locator('.date + .details')).toHaveText('Tempo scelto · ora legale');
  await page.getByRole('button', { name: 'Veloce' }).click();
  await expect(page.locator('.effect')).toHaveText('1 secondo = 10 minuti');
  await expect(page.locator('.time')).toHaveText(/^(22:[45]|23:)/);
  await page.getByRole('button', { name: 'Pausa' }).click();
  const stopped = await page.locator('.time').textContent();
  await page.waitForTimeout(1200);
  await expect(page.locator('.time')).toHaveText(stopped!);
  await page.getByRole('button', { name: 'Adesso' }).click();
  await expect(page.locator('.date + .details')).toHaveText(/^In diretta/);
  expect(errors).toEqual([]);
});

test('nothing sticks out of the panel', async ({ page }) => {
  await page.goto('/');
  const box = page.locator('#cityBox');
  await expect(box.locator('.controls')).toBeVisible();
  expect(await box.evaluate((e) => {
    const right = e.getBoundingClientRect().right - parseFloat(getComputedStyle(e).paddingRight);
    return [...e.querySelectorAll('input, button')].filter((x) => x.getBoundingClientRect().right > right + 1).length;
  })).toBe(0);
});
