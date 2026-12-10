import React, { useCallback, useEffect, useState } from 'react';
import {
  getOperatorOrdersApi,
  updateOperatorOrderStatusApi,
  type OperatorOrderFilters,
  type OrderResponse,
  type OrderStatus,
  type PaymentStatus,
} from '../services/api';
import { OperatorOrderRow } from '../components/OperatorOrderRow';

const STATUS_PRIORITY: Record<OrderStatus, number> = {
  PENDING: 0,
  ACCEPTED: 1,
  BAKING: 2,
  READY_FOR_PICKUP: 3,
  COMPLETED: 4,
  CANCELLED: 5,
};

const ORDER_STATUS_OPTIONS: Array<{ value: OrderStatus; label: string }> = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: 'BAKING', label: 'Baking' },
  { value: 'READY_FOR_PICKUP', label: 'Ready for Pickup' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const PAYMENT_STATUS_OPTIONS: Array<{ value: PaymentStatus; label: string }> = [
  { value: 'UNPAID', label: 'Unpaid' },
  { value: 'PAID', label: 'Paid' },
  { value: 'FAILED', label: 'Failed' },
];

function sortOperatorOrders(orders: OrderResponse[]): OrderResponse[] {
  return [...orders].sort((a, b) => {
    const pA = STATUS_PRIORITY[a.status] ?? 99;
    const pB = STATUS_PRIORITY[b.status] ?? 99;
    if (pA !== pB) return pA - pB;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

const MAX_INT4 = 2_147_483_647;

function parseThbToSatang(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return Number.NaN;
  const satang = Math.round(parsed * 100);
  if (!Number.isSafeInteger(satang) || satang > MAX_INT4) return Number.NaN;
  return satang;
}

export const OperatorOrderQueuePage: React.FC = () => {
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [filterError, setFilterError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Filter form inputs
  const [searchInput, setSearchInput] = useState<string>('');
  const [statusInput, setStatusInput] = useState<OrderStatus | ''>('');
  const [paymentInput, setPaymentInput] = useState<PaymentStatus | ''>('');
  const [fromInput, setFromInput] = useState<string>('');
  const [toInput, setToInput] = useState<string>('');
  const [minThbInput, setMinThbInput] = useState<string>('');
  const [maxThbInput, setMaxThbInput] = useState<string>('');

  // Currently committed API query filters
  const [appliedFilters, setAppliedFilters] = useState<OperatorOrderFilters>({});

  const fetchOrders = useCallback(async (filters: OperatorOrderFilters) => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await getOperatorOrdersApi(filters);
      setOrders(data.orders);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to load operator orders';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders(appliedFilters);
  }, [fetchOrders, appliedFilters]);

  const buildValidatedFilters = (
    overrides?: Partial<{
      q: string;
      status: OrderStatus | '';
      paymentStatus: PaymentStatus | '';
      from: string;
      to: string;
      minThb: string;
      maxThb: string;
    }>
  ): OperatorOrderFilters | null => {
    const q = overrides?.q ?? searchInput;
    const status = overrides?.status ?? statusInput;
    const paymentStatus = overrides?.paymentStatus ?? paymentInput;
    const from = overrides?.from ?? fromInput;
    const to = overrides?.to ?? toInput;
    const minThb = overrides?.minThb ?? minThbInput;
    const maxThb = overrides?.maxThb ?? maxThbInput;

    if (from && to && from > to) {
      setFilterError(
        'Invalid date range: "From" date must not be after "To" date.'
      );
      return null;
    }

    const minTotal = parseThbToSatang(minThb);
    const maxTotal = parseThbToSatang(maxThb);
    if (
      (minTotal !== undefined && Number.isNaN(minTotal)) ||
      (maxTotal !== undefined && Number.isNaN(maxTotal))
    ) {
      setFilterError(
        'Min and Max total must be valid THB amounts between 0 and 21,474,836.47.'
      );
      return null;
    }
    if (
      minTotal !== undefined &&
      maxTotal !== undefined &&
      minTotal > maxTotal
    ) {
      setFilterError(
        'Invalid total range: Min Total must not exceed Max Total.'
      );
      return null;
    }

    setFilterError(null);
    return {
      q: q.trim() || undefined,
      status: status || undefined,
      paymentStatus: paymentStatus || undefined,
      from: from || undefined,
      to: to || undefined,
      minTotal,
      maxTotal,
    };
  };

  const handleApplyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    const next = buildValidatedFilters();
    if (next) {
      setAppliedFilters(next);
    }
  };

  const handleStatusDropdownChange = (value: OrderStatus | '') => {
    setStatusInput(value);
    const next = buildValidatedFilters({ status: value });
    if (next) {
      setAppliedFilters(next);
    }
  };

  const handlePaymentDropdownChange = (value: PaymentStatus | '') => {
    setPaymentInput(value);
    const next = buildValidatedFilters({ paymentStatus: value });
    if (next) {
      setAppliedFilters(next);
    }
  };

  const handleClearFilters = () => {
    setFilterError(null);
    setSearchInput('');
    setStatusInput('');
    setPaymentInput('');
    setFromInput('');
    setToInput('');
    setMinThbInput('');
    setMaxThbInput('');
    setAppliedFilters({});
  };

  const handleUpdateStatus = async (orderId: string, nextStatus: OrderStatus) => {
    try {
      setActionError(null);
      setUpdatingId(orderId);
      const res = await updateOperatorOrderStatusApi(orderId, nextStatus);

      setOrders((prev) =>
        sortOperatorOrders(
          prev
            .map((order) => (order.id === orderId ? res.order : order))
            .filter(
              (order) =>
                !appliedFilters.status || order.status === appliedFilters.status
            )
        )
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to update order status';
      setActionError(msg);
    } finally {
      setUpdatingId(null);
    }
  };

  const pendingCount = orders.filter((o) => o.status === 'PENDING').length;
  const hasActiveFilters = Boolean(
    appliedFilters.q ||
      appliedFilters.status ||
      appliedFilters.paymentStatus ||
      appliedFilters.from ||
      appliedFilters.to ||
      appliedFilters.minTotal !== undefined ||
      appliedFilters.maxTotal !== undefined
  );

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">
            Incoming Order Queue
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            {hasActiveFilters
              ? `Storewide incoming orders (${orders.length} matching orders)`
              : `Storewide incoming orders (${pendingCount} pending fulfillment)`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => fetchOrders(appliedFilters)}
          className="self-start sm:self-auto px-3.5 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-100 text-stone-700 text-xs font-semibold"
        >
          ↻ Refresh Queue
        </button>
      </div>

      {/* Multi-Criteria Filter Bar (F-09) */}
      <section
        aria-label="Order Search and Filters"
        className="mb-6 bg-white rounded-xl border border-stone-200 p-4 shadow-sm"
      >
        <form onSubmit={handleApplyFilters} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2 min-w-0">
              <label
                htmlFor="orders-filter-q"
                className="block text-xs font-semibold text-stone-700 uppercase tracking-wide mb-1"
              >
                Search
              </label>
              <input
                id="orders-filter-q"
                data-testid="orders-filter-q"
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search customer or order ID..."
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="orders-filter-status"
                className="block text-xs font-semibold text-stone-700 uppercase tracking-wide mb-1"
              >
                Order Status
              </label>
              <select
                id="orders-filter-status"
                data-testid="orders-filter-status"
                value={statusInput}
                onChange={(e) =>
                  handleStatusDropdownChange(e.target.value as OrderStatus | '')
                }
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="">All Statuses</option>
                {ORDER_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label
                htmlFor="orders-filter-payment"
                className="block text-xs font-semibold text-stone-700 uppercase tracking-wide mb-1"
              >
                Payment Status
              </label>
              <select
                id="orders-filter-payment"
                data-testid="orders-filter-payment"
                value={paymentInput}
                onChange={(e) =>
                  handlePaymentDropdownChange(
                    e.target.value as PaymentStatus | ''
                  )
                }
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="">All Payments</option>
                {PAYMENT_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div className="min-w-0">
              <label
                htmlFor="orders-filter-from"
                className="block text-xs font-semibold text-stone-700 uppercase tracking-wide mb-1"
              >
                From Date
              </label>
              <input
                id="orders-filter-from"
                data-testid="orders-filter-from"
                type="date"
                value={fromInput}
                onChange={(e) => setFromInput(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="orders-filter-to"
                className="block text-xs font-semibold text-stone-700 uppercase tracking-wide mb-1"
              >
                To Date
              </label>
              <input
                id="orders-filter-to"
                data-testid="orders-filter-to"
                type="date"
                value={toInput}
                onChange={(e) => setToInput(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="orders-filter-min-total"
                className="block text-xs font-semibold text-stone-700 uppercase tracking-wide mb-1"
              >
                Min Total (THB)
              </label>
              <input
                id="orders-filter-min-total"
                data-testid="orders-filter-min-total"
                type="number"
                min="0"
                step="0.01"
                value={minThbInput}
                onChange={(e) => setMinThbInput(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="orders-filter-max-total"
                className="block text-xs font-semibold text-stone-700 uppercase tracking-wide mb-1"
              >
                Max Total (THB)
              </label>
              <input
                id="orders-filter-max-total"
                data-testid="orders-filter-max-total"
                type="number"
                min="0"
                step="0.01"
                value={maxThbInput}
                onChange={(e) => setMaxThbInput(e.target.value)}
                placeholder="Any"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
              <button
                type="submit"
                data-testid="orders-filter-apply"
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold transition-colors"
              >
                Apply Filters
              </button>
              <button
                type="button"
                data-testid="orders-filter-clear"
                onClick={handleClearFilters}
                className="px-4 py-2 rounded-lg border border-stone-300 hover:bg-stone-100 text-stone-700 text-sm font-semibold transition-colors"
              >
                Clear Filters
              </button>
            </div>
          </div>

          {filterError && (
            <div
              role="alert"
              data-testid="orders-filter-error"
              className="p-2.5 bg-red-50 border border-red-200 text-red-800 rounded-lg text-xs font-medium"
            >
              {filterError}
            </div>
          )}
        </form>
      </section>

      {/* Action error banner */}
      {actionError && (
        <div
          role="alert"
          className="mb-4 p-3 bg-red-50 border border-red-200 text-red-800 rounded-lg text-sm flex items-center justify-between"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-red-600 hover:text-red-900 text-xs font-bold ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {/* Loading state */}
      {isLoading && (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="bg-white rounded-xl border border-stone-200 p-6 animate-pulse flex flex-col gap-3"
            >
              <div className="h-4 bg-stone-200 rounded w-1/4"></div>
              <div className="h-3 bg-stone-100 rounded w-1/2"></div>
            </div>
          ))}
        </div>
      )}

      {/* Error state */}
      {!isLoading && error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl p-6 text-center text-red-800"
        >
          <p className="font-semibold">Unable to load orders</p>
          <p className="text-xs mt-1 text-red-600">{error}</p>
          <button
            type="button"
            onClick={() => fetchOrders(appliedFilters)}
            className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg text-xs font-semibold hover:bg-red-700"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Empty filtered state */}
      {!isLoading && !error && orders.length === 0 && hasActiveFilters && (
        <div
          data-testid="orders-empty-filtered"
          className="bg-white rounded-2xl border border-stone-200 p-10 text-center"
        >
          <div className="text-3xl mb-2">🔍</div>
          <h3 className="text-base font-semibold text-stone-800">
            No orders match your current filters
          </h3>
          <p className="text-xs text-stone-500 mt-1">
            Try adjusting your search criteria or clear active filters to view all incoming orders.
          </p>
          <button
            type="button"
            data-testid="orders-filter-reset"
            onClick={handleClearFilters}
            className="mt-4 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors"
          >
            Reset Filters
          </button>
        </div>
      )}

      {/* Empty queue state (no filters active) */}
      {!isLoading && !error && orders.length === 0 && !hasActiveFilters && (
        <div className="bg-white rounded-2xl border border-stone-200 p-12 text-center">
          <div className="text-4xl mb-2">📦</div>
          <h3 className="text-base font-semibold text-stone-800">
            No incoming orders in the queue right now.
          </h3>
          <p className="text-xs text-stone-500 mt-1">
            New customer pre-orders will appear here automatically.
          </p>
        </div>
      )}

      {/* Orders list */}
      {!isLoading && !error && orders.length > 0 && (
        <div className="space-y-3">
          {orders.map((order) => (
            <OperatorOrderRow
              key={order.id}
              order={order}
              onUpdateStatus={handleUpdateStatus}
              isUpdating={updatingId === order.id}
            />
          ))}
        </div>
      )}
    </div>
  );
};
