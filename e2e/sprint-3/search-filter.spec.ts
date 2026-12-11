import { test, expect, request, type Page } from '@playwright/test';

const ADMIN_EMAIL = 'admin@crustcraft.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'supersecret_admin_pass';

async function loginAs(page: Page, email: string, password: string, expectedUrl: string) {
  await page.context().clearCookies();
  await page.goto('/login');
  await page.fill('#email', email);
  await page.fill('#password', password);
  await page.click('button[type="submit"]');
  await page.waitForURL(expectedUrl);
}

async function seedSearchScenarioViaApi(
  viewport: string,
  baseURL: string = 'http://localhost:5173'
) {
  const uniqueTag = `srche2e${viewport}${Date.now()}`;
  const buyerEmail = `${uniqueTag}@test.com`;
  const buyerPassword = 'SearchE2EPass123!';

  const opContext = await request.newContext({ baseURL });
  const opLogin = await opContext.post('/api/auth/login', {
    data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  expect(opLogin.ok()).toBe(true);

  const createItemRes = await opContext.post('/api/operator/catalog', {
    data: {
      name: `E2E Search Bun ${uniqueTag}`,
      description: 'Deterministic item for SRCH-04 filter E2E verification.',
      price: 10000,
      stockQuantity: 20,
      category: 'Sweet Bread',
      isAvailable: true,
    },
  });
  expect(createItemRes.status()).toBe(201);
  const { item } = await createItemRes.json();

  const custContext = await request.newContext({ baseURL });
  const regRes = await custContext.post('/api/auth/register', {
    data: {
      name: `Search Buyer ${uniqueTag}`,
      email: buyerEmail,
      password: buyerPassword,
    },
  });
  expect(regRes.status()).toBe(201);

  const custLogin = await custContext.post('/api/auth/login', {
    data: { email: buyerEmail, password: buyerPassword },
  });
  expect(custLogin.ok()).toBe(true);

  // Order 1: PENDING, UNPAID, ฿100.00 (10000 satang)
  const pendingOrderRes = await custContext.post('/api/customer/orders', {
    data: {
      items: [{ bakeryItemId: item.id, quantity: 1 }],
      pickupNote: 'SRCH-04 pending order for status eviction check',
    },
  });
  expect(pendingOrderRes.status()).toBe(201);
  const { order: pendingOrder } = await pendingOrderRes.json();

  // Order 2: READY_FOR_PICKUP, PAID, ฿200.00 (20000 satang)
  const readyOrderRes = await custContext.post('/api/customer/orders', {
    data: {
      items: [{ bakeryItemId: item.id, quantity: 2 }],
      pickupNote: 'SRCH-04 ready order for status+payment+total filter check',
    },
  });
  expect(readyOrderRes.status()).toBe(201);
  const { order: readyOrder } = await readyOrderRes.json();

  for (const nextStatus of ['ACCEPTED', 'BAKING', 'READY_FOR_PICKUP']) {
    const stepRes = await opContext.patch(`/api/operator/orders/${readyOrder.id}/status`, {
      data: { status: nextStatus },
    });
    expect(stepRes.status()).toBe(200);
  }
  const payRes = await opContext.patch(`/api/operator/orders/${readyOrder.id}/payment`, {
    data: { paymentStatus: 'PAID' },
  });
  expect(payRes.status()).toBe(200);

  await custContext.dispose();
  await opContext.dispose();

  return {
    uniqueTag,
    pendingOrderId: pendingOrder.id as string,
    readyOrderId: readyOrder.id as string,
  };
}

test.describe('F-09 Operator Order Search & Multi-Criteria Filtering E2E (SRCH-04)', () => {
  test('SRCH-04: Operator filters queue by status, payment, total bounds & keyword, clears/resets filters, sees evicted row on status update, and passes NFR-04 overflow check', async ({
    page,
    baseURL,
  }, testInfo) => {
    const viewport = testInfo.project.name.toLowerCase();
    const { uniqueTag, pendingOrderId, readyOrderId } =
      await seedSearchScenarioViaApi(viewport, baseURL);

    // 1. Operator logs in and lands on /operator/orders
    await loginAs(page, ADMIN_EMAIL, ADMIN_PASSWORD, '/operator/orders');
    await expect(page.locator('h1')).toContainText('Incoming Order Queue');

    // NFR-04 check on initial filter bar layout
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth
      )
    ).toBe(true);

    // 2. Filter by keyword q + Status (READY_FOR_PICKUP) + Payment Status (PAID) + Min/Max THB Total (150..250)
    await page.fill('[data-testid="orders-filter-q"]', uniqueTag.toUpperCase());
    await page.selectOption('[data-testid="orders-filter-status"]', 'READY_FOR_PICKUP');
    await page.selectOption('[data-testid="orders-filter-payment"]', 'PAID');
    await page.fill('[data-testid="orders-filter-min-total"]', '150');
    await page.fill('[data-testid="orders-filter-max-total"]', '250');
    await page.click('[data-testid="orders-filter-apply"]');

    await expect(page.locator(`[data-order-id="${readyOrderId}"]`)).toBeVisible();
    await expect(page.locator(`[data-order-id="${pendingOrderId}"]`)).toHaveCount(0);
    await expect(page.locator('text=(1 matching orders)')).toBeVisible();

    // 3. Toolbar "Clear Filters" button restores both orders and clears inputs
    await page.click('[data-testid="orders-filter-clear"]');
    await expect(page.locator('[data-testid="orders-filter-q"]')).toHaveValue('');
    await expect(page.locator('[data-testid="orders-filter-payment"]')).toHaveValue('');
    await expect(page.locator('[data-testid="orders-filter-min-total"]')).toHaveValue('');
    await expect(page.locator(`[data-order-id="${pendingOrderId}"]`)).toBeVisible();
    await expect(page.locator(`[data-order-id="${readyOrderId}"]`)).toBeVisible();

    // 4. Empty filtered state + click "Reset Filters"
    await page.fill('[data-testid="orders-filter-q"]', 'nonexistent-order-xyz-999999');
    await page.click('[data-testid="orders-filter-apply"]');

    const emptyBanner = page.locator('[data-testid="orders-empty-filtered"]');
    await expect(emptyBanner).toBeVisible();
    await expect(emptyBanner).toContainText('No orders match your current filters');

    await page.click('[data-testid="orders-filter-reset"]');
    await expect(emptyBanner).toHaveCount(0);
    await expect(page.locator(`[data-order-id="${pendingOrderId}"]`)).toBeVisible();
    await expect(page.locator(`[data-order-id="${readyOrderId}"]`)).toBeVisible();

    // 5. Status transition eviction check: filter by PENDING + uniqueTag, accept order -> immediately evicted
    await page.fill('[data-testid="orders-filter-q"]', uniqueTag);
    await page.selectOption('[data-testid="orders-filter-status"]', 'PENDING');
    await page.click('[data-testid="orders-filter-apply"]');

    const pendingRow = page.locator(`[data-order-id="${pendingOrderId}"]`);
    await expect(pendingRow).toBeVisible();
    await expect(page.locator(`[data-order-id="${readyOrderId}"]`)).toHaveCount(0);

    await pendingRow.locator('button:has-text("Accept Order")').click();
    await expect(pendingRow).toHaveCount(0);
    await expect(emptyBanner).toBeVisible();

    // Re-verify NFR-04 zero horizontal overflow after interactions
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth
      )
    ).toBe(true);
  });
});
