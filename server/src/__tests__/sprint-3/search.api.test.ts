import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { execSync } from 'child_process';
import path from 'path';

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL =
    'postgresql://crustcraft:crustcraft_test_password@localhost:5432/crustcraft_test?schema=public';
}
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = 'crustcraft-api-test-jwt-secret-2026';
}

import { app } from '../../app';
import { prisma } from '../../lib/db';
import { signToken } from '../../services/auth.service';

const STATUS_PRIORITY: Record<string, number> = {
  PENDING: 0,
  ACCEPTED: 1,
  BAKING: 2,
  READY_FOR_PICKUP: 3,
  COMPLETED: 4,
  CANCELLED: 5,
};

describe('F-09 Multi-Criteria Operator Order Search & Filtering API Tests (SRCH-01 to SRCH-03)', () => {
  const testRunId = `srch${Date.now()}`;

  let operatorToken: string;
  let customerToken: string;

  let operatorUser: { id: string };
  let aliceUser: { id: string; name: string; email: string };
  let bobUser: { id: string; name: string; email: string };
  let testItem: { id: string };

  let orderReadyPaidId: string;
  let orderPendingUnpaidId: string;
  let orderCompletedPaidId: string;
  let orderCancelledFailedId: string;

  const createdOrderIds: string[] = [];

  beforeAll(async () => {
    const schemaPath = path.resolve(__dirname, '../../../../prisma/schema.prisma');
    execSync(`npx prisma migrate deploy --schema="${schemaPath}"`, {
      env: { ...process.env },
      stdio: 'pipe',
    });

    operatorUser = await prisma.user.create({
      data: {
        name: 'Search Test Operator',
        email: `${testRunId}.op@test.com`,
        passwordHash: '$2b$10$abcdefghijklmnopqrstuvwxyz123456',
        role: 'OPERATOR',
      },
    });

    aliceUser = await prisma.user.create({
      data: {
        name: `Alice SearchRun ${testRunId}`,
        email: `${testRunId}.alice@test.com`,
        passwordHash: '$2b$10$abcdefghijklmnopqrstuvwxyz123456',
        role: 'CUSTOMER',
      },
    });

    bobUser = await prisma.user.create({
      data: {
        name: `Bob FilterRun ${testRunId}`,
        email: `${testRunId}.bob@test.com`,
        passwordHash: '$2b$10$abcdefghijklmnopqrstuvwxyz123456',
        role: 'CUSTOMER',
      },
    });

    operatorToken = signToken({ userId: operatorUser.id, role: 'OPERATOR' });
    customerToken = signToken({ userId: aliceUser.id, role: 'CUSTOMER' });

    testItem = await prisma.bakeryItem.create({
      data: {
        name: `SRCH Brioche ${testRunId}`,
        description: 'Artisan brioche for F-09 search filter tests',
        price: 10000,
        stockQuantity: 100,
        isAvailable: true,
        category: 'Sweet Bread',
      },
    });

    const readyPaid = await prisma.order.create({
      data: {
        customerId: aliceUser.id,
        status: 'READY_FOR_PICKUP',
        paymentStatus: 'PAID',
        totalAmount: 25000,
        createdAt: new Date('2024-06-10T00:00:00.000Z'), // inclusive lower bound
        items: {
          create: [{ bakeryItemId: testItem.id, quantity: 2, unitPriceAtOrder: 12500 }],
        },
      },
    });
    orderReadyPaidId = readyPaid.id;
    createdOrderIds.push(readyPaid.id);

    const pendingUnpaid = await prisma.order.create({
      data: {
        customerId: bobUser.id,
        status: 'PENDING',
        paymentStatus: 'UNPAID',
        totalAmount: 15000,
        createdAt: new Date('2024-06-15T12:00:00.000Z'),
        items: {
          create: [{ bakeryItemId: testItem.id, quantity: 1, unitPriceAtOrder: 15000 }],
        },
      },
    });
    orderPendingUnpaidId = pendingUnpaid.id;
    createdOrderIds.push(pendingUnpaid.id);

    const completedPaid = await prisma.order.create({
      data: {
        customerId: bobUser.id,
        status: 'COMPLETED',
        paymentStatus: 'PAID',
        totalAmount: 45000,
        createdAt: new Date('2024-06-20T23:59:59.999Z'), // inclusive upper bound
        items: {
          create: [{ bakeryItemId: testItem.id, quantity: 3, unitPriceAtOrder: 15000 }],
        },
      },
    });
    orderCompletedPaidId = completedPaid.id;
    createdOrderIds.push(completedPaid.id);

    const cancelledFailed = await prisma.order.create({
      data: {
        customerId: aliceUser.id,
        status: 'CANCELLED',
        paymentStatus: 'FAILED',
        totalAmount: 10000,
        createdAt: new Date('2024-06-05T10:00:00.000Z'),
        items: {
          create: [{ bakeryItemId: testItem.id, quantity: 1, unitPriceAtOrder: 10000 }],
        },
      },
    });
    orderCancelledFailedId = cancelledFailed.id;
    createdOrderIds.push(cancelledFailed.id);
  });

  afterAll(async () => {
    try {
      if (createdOrderIds.length > 0) {
        await prisma.orderItem.deleteMany({
          where: { orderId: { in: createdOrderIds } },
        });
        await prisma.order.deleteMany({
          where: { id: { in: createdOrderIds } },
        });
      }
      if (testItem?.id) {
        await prisma.bakeryItem.deleteMany({ where: { id: testItem.id } });
      }
      const userIds = [operatorUser?.id, aliceUser?.id, bobUser?.id].filter(Boolean);
      if (userIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    } catch {
      // Ignore cleanup errors
    } finally {
      await prisma.$disconnect();
    }
  });

  it('SRCH-01: GET /api/operator/orders filters accurately by status and paymentStatus', async () => {
    const statusRes = await request(app)
      .get('/api/operator/orders?status=READY_FOR_PICKUP')
      .set('Authorization', `Bearer ${operatorToken}`);

    expect(statusRes.status).toBe(200);
    const statusOrders = statusRes.body.orders as Array<{ id: string; status: string }>;
    expect(statusOrders.length).toBeGreaterThanOrEqual(1);
    expect(statusOrders.every((o) => o.status === 'READY_FOR_PICKUP')).toBe(true);
    expect(statusOrders.map((o) => o.id)).toContain(orderReadyPaidId);
    expect(statusOrders.map((o) => o.id)).not.toContain(orderPendingUnpaidId);
    expect(statusOrders.map((o) => o.id)).not.toContain(orderCompletedPaidId);
    expect(statusOrders.map((o) => o.id)).not.toContain(orderCancelledFailedId);

    const paymentRes = await request(app)
      .get('/api/operator/orders?paymentStatus=PAID')
      .set('Authorization', `Bearer ${operatorToken}`);

    expect(paymentRes.status).toBe(200);
    const paidOrders = paymentRes.body.orders as Array<{ id: string; paymentStatus: string }>;
    expect(paidOrders.length).toBeGreaterThanOrEqual(2);
    expect(paidOrders.every((o) => o.paymentStatus === 'PAID')).toBe(true);
    expect(paidOrders.map((o) => o.id)).toContain(orderReadyPaidId);
    expect(paidOrders.map((o) => o.id)).toContain(orderCompletedPaidId);
    expect(paidOrders.map((o) => o.id)).not.toContain(orderPendingUnpaidId);
    expect(paidOrders.map((o) => o.id)).not.toContain(orderCancelledFailedId);
  });

  it('SRCH-02: GET /api/operator/orders?q= filters case-insensitively across customer name, email, and partial order ID with trimming', async () => {
    // 1. Customer name substring (mixed case + surrounding whitespace)
    const nameRes = await request(app)
      .get('/api/operator/orders')
      .query({ q: `  ALICE SEARCHRUN ${testRunId.toUpperCase()}  ` })
      .set('Authorization', `Bearer ${operatorToken}`);

    expect(nameRes.status).toBe(200);
    const nameIds = (nameRes.body.orders as Array<{ id: string }>).map((o) => o.id);
    expect(nameIds).toEqual(
      expect.arrayContaining([orderReadyPaidId, orderCancelledFailedId])
    );
    expect(nameIds).toHaveLength(2);

    // 2. Customer email substring (uppercase)
    const emailRes = await request(app)
      .get('/api/operator/orders')
      .query({ q: `${testRunId.toUpperCase()}.BOB@TEST.COM` })
      .set('Authorization', `Bearer ${operatorToken}`);

    expect(emailRes.status).toBe(200);
    const emailIds = (emailRes.body.orders as Array<{ id: string }>).map((o) => o.id);
    expect(emailIds).toEqual(
      expect.arrayContaining([orderPendingUnpaidId, orderCompletedPaidId])
    );
    expect(emailIds).toHaveLength(2);

    // 3. Partial order ID substring
    const partialId = orderReadyPaidId.slice(-10).toUpperCase();
    const idRes = await request(app)
      .get('/api/operator/orders')
      .query({ q: partialId })
      .set('Authorization', `Bearer ${operatorToken}`);

    expect(idRes.status).toBe(200);
    const idMatches = (idRes.body.orders as Array<{ id: string }>).map((o) => o.id);
    expect(idMatches).toContain(orderReadyPaidId);
    expect(idMatches).not.toContain(orderPendingUnpaidId);
  });

  it('SRCH-03: supports combined logical-AND filters, inclusive date/total bounds, unfiltered priority sort, 400 validation errors, and 401/403 RBAC', async () => {
    // 1. Inclusive UTC date bounds (2024-06-10T00:00:00.000Z .. 2024-06-20T23:59:59.999Z)
    const dateRangeRes = await request(app)
      .get('/api/operator/orders?from=2024-06-10&to=2024-06-20')
      .set('Authorization', `Bearer ${operatorToken}`);

    expect(dateRangeRes.status).toBe(200);
    const rangedIds = (dateRangeRes.body.orders as Array<{ id: string }>).map((o) => o.id);
    expect(rangedIds).toContain(orderReadyPaidId);
    expect(rangedIds).toContain(orderPendingUnpaidId);
    expect(rangedIds).toContain(orderCompletedPaidId);
    expect(rangedIds).not.toContain(orderCancelledFailedId);

    // 2. Combined AND filters: status + paymentStatus + q + date range + satang total range
    const combinedRes = await request(app)
      .get('/api/operator/orders')
      .query({
        status: 'COMPLETED',
        paymentStatus: 'PAID',
        q: testRunId,
        from: '2024-06-10',
        to: '2024-06-20',
        minTotal: '30000',
        maxTotal: '50000',
      })
      .set('Authorization', `Bearer ${operatorToken}`);

    expect(combinedRes.status).toBe(200);
    const combinedIds = (combinedRes.body.orders as Array<{ id: string }>).map((o) => o.id);
    expect(combinedIds).toEqual([orderCompletedPaidId]);

    // 2b. Boundary checks: minTotal=0, exact total equality (minTotal === maxTotal), and whitespace-only optional params
    const zeroMinRes = await request(app)
      .get('/api/operator/orders')
      .query({ q: testRunId, minTotal: '0' })
      .set('Authorization', `Bearer ${operatorToken}`);

    expect(zeroMinRes.status).toBe(200);
    expect((zeroMinRes.body.orders as Array<{ id: string }>).map((o) => o.id)).toEqual(
      expect.arrayContaining([
        orderReadyPaidId,
        orderPendingUnpaidId,
        orderCompletedPaidId,
        orderCancelledFailedId,
      ])
    );

    const exactTotalRes = await request(app)
      .get('/api/operator/orders')
      .query({ q: testRunId, minTotal: '25000', maxTotal: '25000' })
      .set('Authorization', `Bearer ${operatorToken}`);

    expect(exactTotalRes.status).toBe(200);
    expect((exactTotalRes.body.orders as Array<{ id: string }>).map((o) => o.id)).toEqual([
      orderReadyPaidId,
    ]);

    const whitespaceRes = await request(app)
      .get('/api/operator/orders')
      .query({
        status: '   ',
        paymentStatus: '  ',
        from: '  ',
        to: '  ',
        minTotal: '  ',
        maxTotal: '  ',
        q: testRunId,
      })
      .set('Authorization', `Bearer ${operatorToken}`);

    expect(whitespaceRes.status).toBe(200);
    expect((whitespaceRes.body.orders as Array<{ id: string }>).length).toBe(4);

    // 3. Unfiltered query preserves operational status priority sorting
    const unfilteredRes = await request(app)
      .get('/api/operator/orders')
      .set('Authorization', `Bearer ${operatorToken}`);

    expect(unfilteredRes.status).toBe(200);
    const unfilteredStatuses = (unfilteredRes.body.orders as Array<{ status: string }>).map(
      (o) => STATUS_PRIORITY[o.status] ?? 99
    );
    for (let i = 1; i < unfilteredStatuses.length; i += 1) {
      expect(unfilteredStatuses[i]).toBeGreaterThanOrEqual(unfilteredStatuses[i - 1]);
    }

    // 4. Strict 400 VALIDATION_ERROR checks (including INT4 overflow guard and non-empty error.details)
    const invalidCases = [
      { query: { status: 'SHIPPED' }, label: 'invalid status enum' },
      { query: { paymentStatus: 'REFUNDED' }, label: 'invalid paymentStatus enum' },
      { query: { from: 'not-a-date' }, label: 'malformed from date' },
      { query: { to: '2026-02-30' }, label: 'impossible calendar date' },
      { query: { from: '2026-12-10', to: '2026-12-01' }, label: 'from > to' },
      { query: { minTotal: '-100' }, label: 'negative minTotal' },
      { query: { maxTotal: '125.5' }, label: 'non-integer maxTotal' },
      { query: { minTotal: '9999999999999' }, label: 'INT4 overflow minTotal' },
      { query: { maxTotal: '9999999999999' }, label: 'INT4 overflow maxTotal' },
      { query: { minTotal: '50000', maxTotal: '10000' }, label: 'minTotal > maxTotal' },
    ];

    for (const invalidCase of invalidCases) {
      const errRes = await request(app)
        .get('/api/operator/orders')
        .query(invalidCase.query)
        .set('Authorization', `Bearer ${operatorToken}`);

      expect(errRes.status, `Expected 400 for ${invalidCase.label}`).toBe(400);
      expect(errRes.body.error).toBeDefined();
      expect(errRes.body.error.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(errRes.body.error.details)).toBe(true);
      expect(errRes.body.error.details.length).toBeGreaterThan(0);
    }

    // 5. RBAC enforcement preserved on filtered requests
    const unauthRes = await request(app).get('/api/operator/orders?status=PENDING');
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.body.error.code).toBe('UNAUTHORIZED');

    const custRes = await request(app)
      .get('/api/operator/orders?q=alice')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custRes.status).toBe(403);
    expect(custRes.body.error.code).toBe('FORBIDDEN');
  });
});
