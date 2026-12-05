import { expect, test } from '@playwright/test';

test('generate CSV files for a folder of bills', async ({ page }) => {
  await page.goto('/batch');
  await page.getByLabel('Bills folder').fill('docs/train/bills');
  await page
    .getByLabel('Templates folder')
    .fill('source/apps/backend-e2e/fixtures/train-csv');
  await page.getByLabel('Output folder').fill('source/tmp/playwright-output');
  await page.getByLabel(/Ignore cached results/).check();
  await page.getByRole('button', { name: 'Generate CSV files' }).click();

  await expect(page.getByRole('heading', { name: 'Finished' })).toBeVisible({
    timeout: 30_000,
  });
  await expect(
    page.getByRole('list', { name: 'Bills' }).getByRole('listitem'),
  ).toHaveCount(5);
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: /level2.csv/ }).click();
  expect((await download).suggestedFilename()).toBe('level2.csv');
});

test('explains folders outside the project', async ({ page }) => {
  await page.goto('/batch');
  await page.getByLabel('Bills folder').fill('../..');
  await page.getByRole('button', { name: 'Generate CSV files' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'outside the allowed location',
  );
});
