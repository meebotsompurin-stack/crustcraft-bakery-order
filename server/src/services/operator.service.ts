import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/db';
import {
  ORDER_STATUSES,
  ALLOWED_TRANSITIONS,
  isValidOrderStatus,
  isValidPaymentStatus,
  canTransitionOrderStatus,
  getStatusSortPriority,
  type OrderStatus,
  type PaymentStatus,
} from '../lib/orderStatus';
import { AppError } from './auth.service';

export type { OrderStatus, PaymentStatus };
export { ORDER_STATUSES as KNOWN_ORDER_STATUSES, ALLOWED_TRANSITIONS };

export interface OperatorOrdersFilterInput {
  status?: unknown;
  paymentStatus?: unknown;
  q?: unknown;
  from?: unknown;
  to?: unknown;
  minTotal?: unknown;
  maxTotal?: unknown;
}

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const NON_NEG_INT_REGEX = /^\d+$/;
const MAX_INT4 = 2_147_483_647;

function parseCalendarDateQuery(
  value: unknown,
  field: 'from' | 'to',
  details: Array<{ field: string; issue: string }>
): string | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value !== 'string') {
    details.push({
      field,
      issue: `${field} must be a single date string in YYYY-MM-DD format`,
    });
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  if (!ISO_DATE_REGEX.test(trimmed)) {
    details.push({
      field,
      issue: `${field} must be in YYYY-MM-DD format`,
    });
    return null;
  }

  const [yearStr, monthStr, dayStr] = trimmed.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    details.push({
      field,
      issue: `${field} is not a valid calendar date`,
    });
    return null;
  }

  return trimmed;
}

function parseSatangBoundQuery(
  value: unknown,
  field: 'minTotal' | 'maxTotal',
  details: Array<{ field: string; issue: string }>
): number | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value < 0 || value > MAX_INT4) {
      details.push({
        field,
        issue: `${field} must be an integer satang amount between 0 and ${MAX_INT4}`,
      });
      return null;
    }
    return value;
  }

  if (typeof value !== 'string') {
    details.push({
      field,
      issue: `${field} must be an integer satang amount between 0 and ${MAX_INT4}`,
    });
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  if (!NON_NEG_INT_REGEX.test(trimmed)) {
    details.push({
      field,
      issue: `${field} must be an integer satang amount between 0 and ${MAX_INT4}`,
    });
    return null;
  }

  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > MAX_INT4) {
    details.push({
      field,
      issue: `${field} must be an integer satang amount between 0 and ${MAX_INT4}`,
    });
    return null;
  }

  return parsed;
}

const operatorOrderInclude = {
  customer: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  items: {
    include: {
      bakeryItem: {
        select: {
          id: true,
          name: true,
          category: true,
        },
      },
    },
  },
} as const;

export async function listOperatorOrders(
  filters: OperatorOrdersFilterInput = {}
) {
  const details: Array<{ field: string; issue: string }> = [];

  let statusFilter: OrderStatus | null = null;
  const rawStatus =
    typeof filters.status === 'string' ? filters.status.trim() : filters.status;
  if (rawStatus !== undefined && rawStatus !== null && rawStatus !== '') {
    if (!isValidOrderStatus(rawStatus)) {
      details.push({
        field: 'status',
        issue: 'Invalid order status filter value',
      });
    } else {
      statusFilter = rawStatus;
    }
  }

  let paymentFilter: PaymentStatus | null = null;
  const rawPaymentStatus =
    typeof filters.paymentStatus === 'string'
      ? filters.paymentStatus.trim()
      : filters.paymentStatus;
  if (
    rawPaymentStatus !== undefined &&
    rawPaymentStatus !== null &&
    rawPaymentStatus !== ''
  ) {
    if (!isValidPaymentStatus(rawPaymentStatus)) {
      details.push({
        field: 'paymentStatus',
        issue: 'Invalid paymentStatus filter value',
      });
    } else {
      paymentFilter = rawPaymentStatus;
    }
  }

  let searchQuery: string | null = null;
  if (filters.q !== undefined && filters.q !== null) {
    if (typeof filters.q !== 'string') {
      details.push({
        field: 'q',
        issue: 'Search query must be a single string',
      });
    } else {
      const trimmed = filters.q.trim();
      if (trimmed.length > 0) {
        searchQuery = trimmed;
      }
    }
  }

  const from = parseCalendarDateQuery(filters.from, 'from', details);
  const to = parseCalendarDateQuery(filters.to, 'to', details);
  if (from && to && from > to) {
    details.push({
      field: 'from',
      issue: '"from" date must not be after "to" date',
    });
  }

  const minTotal = parseSatangBoundQuery(filters.minTotal, 'minTotal', details);
  const maxTotal = parseSatangBoundQuery(filters.maxTotal, 'maxTotal', details);
  if (minTotal !== null && maxTotal !== null && minTotal > maxTotal) {
    details.push({
      field: 'minTotal',
      issue: '"minTotal" must not exceed "maxTotal"',
    });
  }

  if (details.length > 0) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Invalid order search filter parameters',
      details
    );
  }

  const where: Prisma.OrderWhereInput = {};
  if (statusFilter) {
    where.status = statusFilter;
  }
  if (paymentFilter) {
    where.paymentStatus = paymentFilter;
  }
  if (searchQuery) {
    where.OR = [
      { id: { contains: searchQuery, mode: 'insensitive' } },
      { customer: { name: { contains: searchQuery, mode: 'insensitive' } } },
      { customer: { email: { contains: searchQuery, mode: 'insensitive' } } },
    ];
  }
  if (from || to) {
    where.createdAt = {
      ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
      ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
    };
  }
  if (minTotal !== null || maxTotal !== null) {
    where.totalAmount = {
      ...(minTotal !== null ? { gte: minTotal } : {}),
      ...(maxTotal !== null ? { lte: maxTotal } : {}),
    };
  }

  const orders = await prisma.order.findMany({
    where,
    include: operatorOrderInclude,
    orderBy: {
      createdAt: 'desc',
    },
  });

  return orders.sort((a, b) => {
    const priorityA = getStatusSortPriority(a.status);
    const priorityB = getStatusSortPriority(b.status);
    if (priorityA !== priorityB) {
      return priorityA - priorityB;
    }
    return b.createdAt.getTime() - a.createdAt.getTime();
  });
}

export async function getOperatorOrderById(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: operatorOrderInclude,
  });

  if (!order) {
    throw new AppError(404, 'NOT_FOUND', 'Order not found');
  }

  return order;
}

export async function updateOrderStatus(orderId: string, targetStatus: unknown) {
  if (!isValidOrderStatus(targetStatus)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid status value provided');
  }

  const existingOrder = await prisma.order.findUnique({
    where: { id: orderId },
  });

  if (!existingOrder) {
    throw new AppError(404, 'NOT_FOUND', 'Order not found');
  }

  if (!canTransitionOrderStatus(existingOrder.status, targetStatus)) {
    throw new AppError(
      409,
      'CONFLICT',
      `Cannot transition order from ${existingOrder.status} to ${targetStatus}`
    );
  }

  // Atomic cancellation from PENDING: conditionally update status and restore inventory (BR-03, BR-07)
  if (targetStatus === 'CANCELLED') {
    return prisma.$transaction(async (tx) => {
      const result = await tx.order.updateMany({
        where: { id: orderId, status: 'PENDING' },
        data: { status: 'CANCELLED' },
      });

      if (result.count === 0) {
        throw new AppError(
          409,
          'CONFLICT',
          'Order status was changed concurrently and can no longer be cancelled'
        );
      }

      const orderItems = await tx.orderItem.findMany({
        where: { orderId },
      });

      for (const item of orderItems) {
        await tx.bakeryItem.update({
          where: { id: item.bakeryItemId },
          data: {
            stockQuantity: { increment: item.quantity },
          },
        });
      }

      return tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: operatorOrderInclude,
      });
    });
  }

  // Atomic conditional update: only succeeds if the row still has the status we validated,
  // so concurrent operators cannot double-advance the same order (BR-06, BR-07).
  const result = await prisma.order.updateMany({
    where: { id: orderId, status: existingOrder.status },
    data: { status: targetStatus },
  });

  if (result.count === 0) {
    throw new AppError(
      409,
      'CONFLICT',
      'Order status was changed by another operator; please refresh the queue'
    );
  }

  return prisma.order.findUniqueOrThrow({
    where: { id: orderId },
    include: operatorOrderInclude,
  });
}
