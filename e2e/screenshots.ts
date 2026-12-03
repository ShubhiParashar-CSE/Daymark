import { chromium } from '@playwright/test';

const baseURL = process.env.BASE_URL || 'http://localhost:5173';

async function waitForToastsGone(page: import('@playwright/test').Page) {
  await page.waitForFunction(
    () => document.querySelectorAll('div[role="status"], div[role="alert"]').length === 0,
    undefined,
    { timeout: 10000 }
  );
}

async function waitForLoadingGone(page: import('@playwright/test').Page) {
  await page.waitForFunction(
    () => document.querySelectorAll('.animate-pulse').length === 0,
    undefined,
    { timeout: 15000 }
  );
}

async function login(page: import('@playwright/test').Page, email: string, password: string) {
  await page.goto(`${baseURL}/login`);
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL(/\/slots$/);
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  await page.goto(baseURL);
  await page.waitForLoadState('networkidle');
  await waitForLoadingGone(page);
  await waitForToastsGone(page);
  await page.screenshot({ path: 'docs/screenshots/landing.png', fullPage: true });

  await login(page, 'rhea@example.com', 'password123');
  await page.waitForLoadState('networkidle');
  await waitForLoadingGone(page);
  await waitForToastsGone(page);

  const firstAvailableChip = page.locator('[role="radiogroup"] [role="radio"]:not([disabled])').first();
  await firstAvailableChip.waitFor();
  await firstAvailableChip.click();
  const checkedAttr = await firstAvailableChip.getAttribute('aria-checked');
  if (checkedAttr !== 'true') {
    throw new Error(`Expected clicked time chip to have aria-checked="true", got ${checkedAttr}`);
  }
  await page.screenshot({ path: 'docs/screenshots/browse.png', fullPage: true });

  await page.getByRole('button', { name: /Hold this slot/i }).click();
  await page.getByText('Temporary Hold Active').waitFor();
  const countdown = page.locator('[role="timer"] strong');
  const countdownText = await countdown.textContent();
  if (!countdownText || /expired/i.test(countdownText)) throw new Error(`Invalid hold countdown: ${countdownText}`);
  await page.waitForTimeout(1100);
  const nextCountdownText = await countdown.textContent();
  if (!nextCountdownText || nextCountdownText === countdownText || /expired/i.test(nextCountdownText)) {
    throw new Error(`Hold countdown did not run: ${countdownText} -> ${nextCountdownText}`);
  }
  await waitForLoadingGone(page);
  await waitForToastsGone(page);
  await page.screenshot({ path: 'docs/screenshots/booking-hold.png', fullPage: false });

  const confirmButton = page.getByRole('button', { name: 'Confirm Booking' });
  if (await confirmButton.isVisible()) await confirmButton.click();
  await page.waitForTimeout(500);
  await page.goto(`${baseURL}/my-bookings`);
  await page.waitForLoadState('networkidle');
  await waitForLoadingGone(page);
  await waitForToastsGone(page);
  await page.screenshot({ path: 'docs/screenshots/my-bookings.png', fullPage: true });

  await login(page, 'meera@raintreeclinic.in', 'password123');
  await page.goto(`${baseURL}/provider`);
  await page.waitForLoadState('networkidle');
  await waitForLoadingGone(page);
  await waitForToastsGone(page);
  await page.screenshot({ path: 'docs/screenshots/provider-dashboard.png', fullPage: true });

  await browser.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
