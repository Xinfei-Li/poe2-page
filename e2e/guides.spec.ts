import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

const savedProgress = JSON.parse(
  readFileSync(new URL('../tests/fixtures/guide-progress-saves.json', import.meta.url), 'utf8'),
) as {
  savedProgress: Record<string, string[]>;
  legacyCode: string;
  currentCode: string;
};
const act4Path = '/poe2_act4_guide.html';

async function seedStorage(page: Page, entries: Record<string, string>) {
  await page.goto('/');
  await page.evaluate((saved) => {
    for (const [key, value] of Object.entries(saved)) localStorage.setItem(key, value);
  }, entries);
}

test('legacy chapter progress restores and a new completion survives refresh', async ({ page }) => {
  await seedStorage(
    page,
    Object.fromEntries(
      Object.entries(savedProgress.savedProgress).map(([key, steps]) => [
        key,
        JSON.stringify(steps),
      ]),
    ),
  );
  await page.goto(act4Path);
  await expect(page.getByRole('heading', { name: 'Act IV — Wraeclast Awakens' })).toBeVisible();
  await expect(page.locator('#progressTextComplete')).toHaveText('3 / 69');
  for (const id of ['1', '42', '67'])
    await expect(page.locator(`.step[data-step="${id}"]`).first()).toHaveClass(/completed/);

  const secondStep = page.locator('.step[data-step="2"]');
  await expect(secondStep).not.toHaveClass(/completed/);
  await secondStep.locator('.step-check').click();
  await expect(secondStep).toHaveClass(/completed/);
  await expect(page.locator('#progressTextComplete')).toHaveText('4 / 69');

  await page.reload();
  await expect(page.locator('#progressTextComplete')).toHaveText('4 / 69');
  await expect(page.locator('.step[data-step="2"]')).toHaveClass(/completed/);
  await page.getByRole('link', { name: 'Act I', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Act I — Clearfell to Ogham' })).toBeVisible();
  await expect(page.locator('#progressTextComplete')).toHaveText('3 / 66');
});

test('theme and text size stay selected after refresh and chapter navigation', async ({ page }) => {
  await seedStorage(page, { 'poe2-theme': 'light', 'poe2-font-scale': '1' });
  await page.goto(act4Path);
  await expect(page.locator('#theme-label')).toHaveText('Light');
  await expect(page.locator('#scale-label')).toHaveText('100%');
  await page.getByRole('button', { name: 'Toggle theme' }).click();
  await expect(page.locator('#theme-label')).toHaveText('Dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Increase text size' }).click();
  await page.getByRole('button', { name: 'Increase text size' }).click();
  await expect(page.locator('#scale-label')).toHaveText('110%');

  await page.reload();
  await expect(page.locator('#theme-label')).toHaveText('Dark');
  await expect(page.locator('#scale-label')).toHaveText('110%');
  await page.getByRole('link', { name: '← Leveling Hub', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'POE 2 Leveling Guide', exact: true }),
  ).toBeVisible();
  await expect(page.locator('#theme-label')).toHaveText('Dark');
  await expect(page.locator('#scale-label')).toHaveText('110%');
});

test('legacy import updates multiple chapters and an invalid import preserves saved progress', async ({
  page,
}) => {
  await seedStorage(page, { 'poe2-act4-v05': '["2"]' });
  await page.goto(act4Path);
  await expect(page.locator('#progressTextComplete')).toHaveText('1 / 69');
  await page.getByRole('button', { name: 'Import Progress', exact: true }).click();
  await page.getByPlaceholder('Paste progress code…').fill(savedProgress.legacyCode);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.locator('#importDialog')).toBeHidden();
  await expect(page.locator('.toast')).toHaveText('Imported 15 completed steps');
  await expect(page.locator('#progressTextComplete')).toHaveText('3 / 69');
  await expect(page.locator('.step[data-step="2"]')).not.toHaveClass(/completed/);

  await page.getByRole('link', { name: 'Act I', exact: true }).click();
  await expect(page.locator('#progressTextComplete')).toHaveText('3 / 66');
  await page.getByRole('button', { name: 'Import Progress', exact: true }).click();
  await page.getByPlaceholder('Paste progress code…').fill('PoE2v05_not-valid-base64!');
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.locator('.toast')).toHaveText('Failed to import — invalid code');
  await expect(page.locator('#importDialog')).toBeVisible();
  await expect(page.locator('#progressTextComplete')).toHaveText('3 / 66');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.reload();
  await expect(page.locator('#progressTextComplete')).toHaveText('3 / 66');
  await page.getByRole('link', { name: 'Act IV', exact: true }).click();
  await expect(page.locator('#progressTextComplete')).toHaveText('3 / 69');
});
