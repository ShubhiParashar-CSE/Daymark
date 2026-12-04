import { test, expect, type Page } from '@playwright/test';

async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(/\/slots$/);
}

test('demo customer account fills a valid email and signs in', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Customer', exact: true }).click();
  await expect(page.locator('input[type="email"]')).toHaveValue('rhea@example.com');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(/\/slots$/);
  await expect(page.getByText('Page not found')).toHaveCount(0);
});

test('expired hold offers a working link back to slot browsing', async ({ page }) => {
  await login(page, 'rhea@example.com', 'password123');

  const now = Date.now();
  await page.route('**/api/bookings/my', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        bookings: [
          {
            id: '00000000-0000-4000-8000-000000000001',
            slot_id: '00000000-0000-4000-8000-000000000002',
            customer_id: '00000000-0000-4000-8000-000000000003',
            status: 'pending',
            hold_expires_at: new Date(now - 60000).toISOString(),
            hold_seconds_remaining: 0,
            created_at: new Date(now - 120000).toISOString(),
            slot_title: 'Expired hold slot',
            starts_at: new Date(now + 86400000).toISOString(),
            ends_at: new Date(now + 90000000).toISOString(),
            capacity: 1,
            price_note: null,
            provider_id: '00000000-0000-4000-8000-000000000004',
            business_name: 'Test Clinic',
            category: 'Health & Medical',
            city: 'Bengaluru',
          },
        ],
      }),
    })
  );

  await page.goto('/my-bookings');
  const bookAgain = page.getByRole('button', { name: /Hold expired, book again/i });
  await expect(bookAgain).toBeVisible();
  await bookAgain.click();
  await expect(page).toHaveURL(/\/slots$/);
  await expect(page.getByText('Page not found')).toHaveCount(0);
});

test('customer can hold and confirm an open slot', async ({ page }) => {
  await login(page, 'rhea@example.com', 'password123');

  const chip = page.locator('[role="radiogroup"] [role="radio"]:not([disabled])').first();
  await expect(chip).toBeVisible();
  await chip.click();

  await page.getByRole('button', { name: /Hold this slot/i }).click();
  await expect(page.getByText('Temporary Hold Active')).toBeVisible();

  const confirm = page.getByRole('button', { name: 'Confirm Booking' });
  await expect(confirm).toBeVisible();
  const [confirmResponse] = await Promise.all([
    page.waitForResponse(
      (response) => response.url().includes('/confirm') && response.request().method() === 'POST'
    ),
    confirm.click(),
  ]);
  const { booking } = await confirmResponse.json();

  await page.goto('/my-bookings');
  await expect(page.getByText(/confirmed/i).first()).toBeVisible();

  const cleanup = await page.request.post(`/api/bookings/${booking.id}/cancel`);
  expect(cleanup.ok()).toBeTruthy();
});

test('provider dashboard loads for a provider account', async ({ page }) => {
  await login(page, 'meera@raintreeclinic.in', 'password123');
  await page.goto('/provider');
  await expect(page.getByRole('heading', { name: /Raintree Family Clinic/i })).toBeVisible();
  await expect(page.getByText("Today's Appointments")).toBeVisible();
});

test('admin console lists users for an admin account', async ({ page }) => {
  await login(page, 'admin@daymark.com', 'admin123');
  await page.goto('/admin');
  await expect(page.getByText('Users Directory')).toBeVisible();
  await expect(page.getByText('rhea@example.com').first()).toBeVisible();
});
