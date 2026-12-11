# S3-ISSUE-01 — F-09 (`FR-09-01`): Multi-Criteria Order Search & Filtering (API + UI + TDD)

> **GitHub Issue:** [#93](https://github.com/meebotsompurin-stack/crustcraft-bakery-order/issues/93)  
> **Wave:** 1 (Final Sprint 3 Feature Increment)  
> **Depends on:** `sprint-3-staging` initialized from `main` (`b5409c6` / `v2.1.0-s3-progress`)  
> **Branch:** `feat/s3-issue-01-f09-order-search` → `sprint-3-staging`  
> **Assignee:** `@meebotsompurin-stack` | **Reviewer:** `@poom2548`

---

## Objective
Implement and verify **`F-09` (`FR-09-01`: Multi-Criteria Order Search & Filtering)** across `GET /api/operator/orders` and `OperatorOrderQueuePage.tsx` per `docs/sprints/sprint-3/{specification,api-spec,ui-spec,tests}.md`, using strict **TDD RED → GREEN** workflow with zero database schema changes.

---

## Contract Summary (`docs/sprints/sprint-3/api-spec.md` §2.1 & `ui-spec.md` §2.2)

### Backend: `GET /api/operator/orders`
- **Auth:** `authenticate` + `requireRole(['OPERATOR'])` (`401 UNAUTHORIZED` / `403 FORBIDDEN`).
- **Optional Query Parameters (logical `AND`; omitting all params preserves Sprint 1/2 default priority sorting):**
  - `status`: `PENDING | ACCEPTED | BAKING | READY_FOR_PICKUP | COMPLETED | CANCELLED`
  - `paymentStatus`: `UNPAID | PAID | FAILED`
  - `q`: trimmed search string matching `order.id`, `customer.name`, or `customer.email` (case-insensitive)
  - `from` / `to`: valid calendar `YYYY-MM-DD` bounds on `order.createdAt` (UTC `00:00:00.000Z` to `23:59:59.999Z`; reject `from > to`)
  - `minTotal` / `maxTotal`: non-negative integer satang bounds on `order.totalAmount` (reject negative, non-integer, or `minTotal > maxTotal`)
- **Errors:** Any invalid enum, malformed/impossible calendar date, negative/non-integer satang value, or inverted range (`from > to` or `minTotal > maxTotal`) returns `400 VALIDATION_ERROR` with standard error envelope.

### Frontend: `OperatorOrderQueuePage.tsx`
- Filter toolbar with:
  - Search input (`placeholder="Search customer or order ID..."`)
  - Status select (`All` + 6 statuses)
  - Payment Status select (`All` + 3 statuses)
  - Date From (`YYYY-MM-DD`) and Date To (`YYYY-MM-DD`) inputs
  - Min/Max Total inputs (THB or integer satang cleanly validated before query) and `"Clear Filters"` button
- Responsive layout: flex-wrap on Desktop/Tablet, stacked full-width controls on Mobile (`375px`) with zero horizontal overflow (`NFR-04`).
- Empty filtered state: `"No orders match your current filters"` with one-click `"Reset Filters"` button.

---

## Mandatory TDD Order
1. **RED Commit:** Add failing integration tests (`SRCH-01`, `SRCH-02`, `SRCH-03` + `400` / `401` / `403` guards) in `server/src/__tests__/sprint-3/search.api.test.ts` and confirm expected failures against unmodified code.
2. **GREEN Commit:**
   - Parse and validate query filters in `server/src/controllers/operator.controller.ts` and `server/src/services/operator.service.ts`.
   - Extend `getOperatorOrdersApi(filters?)` in `client/src/services/api.ts` and add the responsive filter bar to `client/src/pages/OperatorOrderQueuePage.tsx`.
   - Verify `npm test`, `npm run test --workspace=client`, and `npm run build` pass with zero skipped tests.

---

## Acceptance Criteria Checklist
- [ ] **AC-S3-F09-01 (`SRCH-01`):** `GET /api/operator/orders?status=READY_FOR_PICKUP` and `?paymentStatus=PAID` return only matching orders.
- [ ] **AC-S3-F09-02 (`SRCH-02`):** `GET /api/operator/orders?q=<term>` matches customer name, email, or order ID case-insensitively.
- [ ] **AC-S3-F09-03 (`SRCH-03`):** Combined filters (`status`, `paymentStatus`, `q`, `from`, `to`, `minTotal`, `maxTotal`) compose via logical `AND`; invalid params/bounds return `400 VALIDATION_ERROR`; unauth/`CUSTOMER` return `401`/`403`.
- [ ] **AC-S3-F09-04 (`OperatorOrderQueuePage.tsx`):** Filter controls, empty/reset state, and validation banner render cleanly across `1280px`, `768px`, and `375px` with zero horizontal overflow (`NFR-04`).

---

## Files Allowed
- `server/src/controllers/operator.controller.ts`
- `server/src/services/operator.service.ts`
- `server/src/__tests__/sprint-3/search.api.test.ts`
- `client/src/services/api.ts`
- `client/src/pages/OperatorOrderQueuePage.tsx`
