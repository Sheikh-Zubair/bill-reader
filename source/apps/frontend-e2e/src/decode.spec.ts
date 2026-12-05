import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const REPO = resolve(__dirname, '../../../..');
const KESC_0008 = resolve(REPO, 'docs/train/bills/KESC_0008.png');

test.describe('decode a bill', () => {
  test('upload, see the image and details, ask questions', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Understand your electricity bill',
    );
    await page.getByLabel('Bill image').setInputFiles(KESC_0008);

    await expect(
      page.getByRole('heading', { name: 'Bill for Apr 2026' }),
    ).toBeVisible();
    await expect(
      page.getByRole('img', { name: /Uploaded KE bill/ }),
    ).toBeVisible();
    await expect(page.getByText('PKR 3,430', { exact: true })).toBeVisible();
    await expect(page.getByText('151 units')).toBeVisible();

    await page.getByRole('tab', { name: 'Charges & taxes' }).click();
    await expect(page.getByRole('table', { name: 'Charges' })).toBeVisible();
    await expect(page.getByText('PKR 569.62')).toBeVisible();

    await page.getByRole('tab', { name: 'History' }).click();
    await page.getByRole('button', { name: 'Show as table' }).click();
    await expect(
      page.getByRole('table', { name: 'Units consumed by month' }),
    ).toContainText('Jul 2025');

    await page
      .getByRole('button', { name: 'How much of my bill is taxes?' })
      .click();
    await expect(page.getByRole('log')).toContainText('PKR 3430.24');
    await page
      .getByLabel('Your question')
      .fill('And what is payable by the due date?');
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('log').getByText(/amount payable by the due date/),
    ).toHaveCount(2);
  });

  test('rejects a non-image file with a clear message', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Bill image').setInputFiles({
      name: 'bill.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF'),
    });
    await expect(page.getByRole('alert')).toContainText(
      'Only PNG or JPEG images are accepted.',
    );
  });

  test('shows the AI-not-configured banner', async ({ page }) => {
    await page.route('**/api/health', (route) =>
      route.fulfill({
        json: {
          status: 'ok',
          aiConfigured: false,
          provider: 'anthropic',
          extractionModel: 'x',
          answerModel: 'y',
          maxUploadMb: 10,
        },
      }),
    );
    await page.goto('/');
    await expect(page.getByRole('alert')).toContainText(
      'The AI service is not configured',
    );
  });

  test('is keyboard reachable and has no serious accessibility issues', async ({
    page,
  }) => {
    // Entry animations fade content in; axe would measure contrast mid-fade.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.keyboard.press('Tab');
    await expect(
      page.getByRole('link', { name: 'Skip to content' }),
    ).toBeFocused();
    const upload = page.getByRole('button', { name: 'Choose an image' });
    for (
      let i = 0;
      i < 8 && !(await upload.evaluate((el) => el === document.activeElement));
      i++
    ) {
      await page.keyboard.press('Tab');
    }
    await expect(upload).toBeFocused();

    const results = await new AxeBuilder({ page }).analyze();
    expect(
      results.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      ),
    ).toEqual([]);

    await page.getByLabel('Bill image').setInputFiles(KESC_0008);
    await expect(
      page.getByRole('heading', { name: 'Bill for Apr 2026' }),
    ).toBeVisible();
    const after = await new AxeBuilder({ page }).analyze();
    expect(
      after.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      ),
    ).toEqual([]);
  });

  test('works on a 390px mobile screen without horizontal scrolling', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByLabel('Bill image').setInputFiles(KESC_0008);
    await expect(
      page.getByRole('heading', { name: 'Bill for Apr 2026' }),
    ).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
