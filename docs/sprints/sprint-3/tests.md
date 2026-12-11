# Sprint 3 Test Plan & Software Test Specification (STS)

> **Course:** CPE 334 Introduction to Software Engineering in the Age of AI Agents (Semester 1/2026)  
> **System:** CrustCraft Artisan Bakery Pre-Order & Fulfillment System  
> **Deliverable Section:** Deliverable 2 — Part C & Final Project Delivery (`v3.0.0`)  
> **Sprint 3 Status:** ✅ Released & Deployed (`v3.0.0` @ `main` `3986ae4`, Cloud Run `crustcraft-00016-w4q` at `https://crustcraft-d7wyiqxska-as.a.run.app`, `Deploy demo` Run `#48805983997` — `F-08` `RPT-01..06` **6/6 PASS**, `F-09` `SRCH-01..04` **4/4 PASS**, `REGRESS-01..02` **2/2 PASS**, **153/153** automated tests PASS, `TD-01`–`TD-03` Verified PASS; independent UAT & demo video pending)  
> **Total Sprint 3 Test IDs:** 12 (**12/12 PASS** on `main` `v3.0.0` — `RPT` × 6, `SRCH` × 4, `REGRESS` × 2)

---

## 1. Test Execution Matrix

> **Status Legend:** `⬜` Planned | `🟢 PASS` Verified | `🔴 FAIL` Failed

### 1.1 F-08: Sales & Order Summary Reporting (`RPT-01` to `RPT-06` — `S2-ISSUE-04` / `#64`)

| Test ID | Type | AC Reference | Precondition / Input | Expected Result | Test File | Status |
|---|---|---|---|---|---|:---:|
| **RPT-01** | Unit | `AC-S3-F08-01` | Mixed orders (`COMPLETED`, `PENDING`, `CANCELLED`) with integer satang totals passed to `buildSalesSummary()` | `totalRevenueSatang` sums ONLY `COMPLETED` orders with exact integer precision (`NFR-06`). | `server/src/__tests__/unit/reporting.test.ts` | 🟢 PASS |
| **RPT-02** | Unit | `AC-S3-F08-02` | Multiple `COMPLETED` orders containing overlapping bakery items at different `unitPriceAtOrder` snapshots | `ordersByStatus` counts all 6 statuses accurately; `topSellingItems` aggregates `quantitySold` and `revenueSatang` from `unitPriceAtOrder * quantity` and sorts descending. | `server/src/__tests__/unit/reporting.test.ts` | 🟢 PASS |
| **RPT-03** | API Integration | `AC-S3-F08-03` | Seeded + newly completed/cancelled orders in PostgreSQL; `OPERATOR` calls `GET /api/operator/reports/summary` (full and with `?from=&to=`) | Returns `200 OK` with matching DB revenue, status distribution, payment breakdown, and top-selling items. | `server/src/__tests__/sprint-3/reporting.api.test.ts` | 🟢 PASS |
| **RPT-04** | API Integration | `AC-S3-F08-04` | `OPERATOR` calls `GET /api/operator/reports/summary?from=invalid` or `?from=2026-12-10&to=2026-12-01` | Returns `400 VALIDATION_ERROR` with standard error envelope. | `server/src/__tests__/sprint-3/reporting.api.test.ts` | 🟢 PASS |
| **RPT-05** | API Integration | `AC-S3-F08-05` | Unauthenticated user and `CUSTOMER` call `GET /api/operator/reports/summary` | Returns `401 UNAUTHORIZED` and `403 FORBIDDEN` respectively. | `server/src/__tests__/sprint-3/reporting.api.test.ts` | 🟢 PASS |
| **RPT-06** | API Integration | `AC-S3-F08-06` | `OPERATOR` queries a future date range with zero orders (`?from=2099-01-01&to=2099-01-31`) | Returns `200 OK` with `totalRevenueSatang: 0`, zeroed status/payment counts, and `topSellingItems: []`. | `server/src/__tests__/sprint-3/reporting.api.test.ts` | 🟢 PASS |

---

### 1.2 F-09: Order Search, Filtering & Regression Hardening (`SRCH-01` to `SRCH-04`, `REGRESS-01` to `REGRESS-02` — `v3.0.0`)

| Test ID | Type | AC Reference | Precondition / Input | Expected Result | Test File | Status |
|---|---|---|---|---|---|:---:|
| **SRCH-01** | API Integration | `AC-S3-F09-01` | `OPERATOR` queries `GET /api/operator/orders?status=READY_FOR_PICKUP` and `?paymentStatus=PAID` | Returns only orders matching the requested status / paymentStatus. | `server/src/__tests__/sprint-3/search.api.test.ts` | 🟢 PASS |
| **SRCH-02** | API Integration | `AC-S3-F09-02` | `OPERATOR` queries `GET /api/operator/orders?q=customer1` or `?q=<partialOrderId>` (with whitespace trimming) | Case-insensitive match returns only orders matching customer name/email or order ID. | `server/src/__tests__/sprint-3/search.api.test.ts` | 🟢 PASS |
| **SRCH-03** | API Integration | `AC-S3-F09-03` | Combined filters (`status`, `paymentStatus`, `q`, `from`, `to`, `minTotal`, `maxTotal`), boundary checks (`minTotal=0`, exact equality, whitespace params), and invalid/overflow bounds (`INT4 > 2_147_483_647`, `minTotal > maxTotal`, `from > to`, impossible dates) | Valid combined filters intersect accurately; invalid bounds return `400 VALIDATION_ERROR` with non-empty `error.details`; RBAC returns `401`/`403`. | `server/src/__tests__/sprint-3/search.api.test.ts` | 🟢 PASS |
| **SRCH-04** | Playwright E2E | `AC-S3-F09-04` | Operator filters queue on `/operator/orders` by status & search text, resets empty state, verifies transitioned row eviction, and checks `NFR-04` overflow across Desktop/Tablet/Mobile | Table updates live (`3/3` viewports PASS), empty state resets cleanly, evicted row disappears, and `0` horizontal overflow. | `e2e/sprint-3/search-filter.spec.ts` | 🟢 PASS |
| **REGRESS-01** | API + Unit + RTL + Smoke Suite | `AC-S3-F09-05` | Full `npm test` (PostgreSQL 16), `npm run test --workspace=client`, `deploy/tests/test_smoke.py`, and `npm run build` | **102/102 PASS** (`95/95` backend across 13 files + `2/2` client RTL + `5/5` deploy smoke unit) & `0`-error production build (`0` failed, `0` skipped). | `npm test`, `npm run test --workspace=client`, `deploy/tests/test_smoke.py` | 🟢 PASS |
| **REGRESS-02** | Playwright E2E | `AC-S3-F09-05` | Full multi-viewport E2E regression across Desktop (`1280px`), Tablet (`768px`), and Mobile (`375px`) covering `sprint-1/`, `sprint-2/`, `sprint-3/`, and `lab-7/` | **51/51 PASS** (`17` specs × `3` viewports; `0` failed, `0` skipped) — combined suite total **153/153 PASS**. | `e2e/{sprint-1,sprint-2,sprint-3,lab-7}/*.spec.ts` | 🟢 PASS |

---

## 2. CI/CD Technical Debt Disposition (`TD-01`–`TD-04`)

| Debt ID | Disposition (`v3.0.0`) | Evidence |
|:---:|---|---|
| **TD-01** | **Resolved & Verified** | Added `sprint-3-staging` PR trigger and `Run Client RTL Tests` (`npm run test --workspace=client`) step to `.github/workflows/ci-docker.yml`; verified green in CI Run `#48682763697`. |
| **TD-02** | **Verified PASS on `main`** | Wired `SMOKE_EMAIL` / `SMOKE_PASSWORD` from GitHub `demo` environment secrets into `.github/workflows/deploy.yml` (`Smoke test public URL`) and documented in `docs/labs/lab-05/deployment.md` §4.2; verified live in `Deploy demo` Run `#48805983997` (`PASS login and authenticated /api/auth/me`, zero `SKIP login`) on `crustcraft-00016-w4q`. |
| **TD-03** | **Verified PASS on `main` *(Major npm bumps deferred)*** | Pinned `google-github-actions/auth` (`7c6bc770...` `# v3`) and `google-github-actions/setup-gcloud` (`aa5489c8...` `# v3`) in `.github/workflows/deploy.yml`; live WIF/gcloud execution verified green in `Deploy demo` Run `#48805983997` with zero Node 20 deprecation warnings for Google actions. Breaking major npm framework bumps (`vitest` `1→5`, `react`, `@testing-library/jest-dom` `6→8`, `autoprefixer`) intentionally deferred to protect `v3.0.0` stability. |
| **TD-04** | **Resolved** | `F-08` integrated on `main` at `v2.1.0-s3-progress` (`b09204f`) and carried forward into `v3.0.0`. |
