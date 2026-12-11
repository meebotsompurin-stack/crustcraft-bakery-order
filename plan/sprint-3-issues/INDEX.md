# Sprint 3 & Final Delivery (`v3.0.0`) — 2-Issue Execution Index

> **Repository:** `https://github.com/meebotsompurin-stack/crustcraft-bakery-order`  
> **Co-Developers:**
> - **Repo Owner:** Purin Mebotsom (`67070507214`, GitHub: `@meebotsompurin-stack`)
> - **Co-Developer:** Saksorn Buranatananun (`67070507208`, GitHub: `@poom2548`)
> **Base Integration Branch:** `sprint-3-staging` (branched from `origin/main` at `b5409c6`, following `v2.1.0-s3-progress`)  
> **Target Checkpoint:** Final Project Delivery (Due **13 December 2026 at 23:59 +07**, 100 points)  
> **Contracts & Debt References:** `docs/sprints/sprint-3/{specification,api-spec,ui-spec,tests}.md` + `docs/labs/lab-07/metrics-and-readiness.md` (`TD-01`–`TD-03`)  
> **Remaining Test IDs:** `SRCH-01..04`, `REGRESS-01..02` *(expanding `92` backend + `2` client RTL + `45` Playwright E2E baseline)*

---

## 1. Execution Order (`1 Issue = 1 Branch = 1 PR → sprint-3-staging`)

> **Completed Prior to Sprint 3 Init:** `F-01`–`F-08` and Lab 7 `CR-01` are already released on `main` (`v2.1.0-s3-progress` / `b5409c6`). `TD-04` (`F-08` integration) is **Resolved**.
> **Zero-Conflict Split:** `S3-ISSUE-01` (`#93`) owns `F-09` backend/frontend search & API tests; `S3-ISSUE-02` (`#92`) owns CI/CD (`TD-01`–`TD-03`), Playwright E2E (`SRCH-04`), full regression (`REGRESS-01..02`), `v3.0.0` docs sync, and final Release PR `sprint-3-staging` → `main`.

| Wave | Issue Code | GitHub Issue | Branch | Assignee | Reviewer | Parallel-Safe? | Final Delivery Coverage |
|:---:|---|:---:|---|---|---|---|---|
| **1** | [`S3-ISSUE-01`](./S3-ISSUE-01.md) | [#93](https://github.com/meebotsompurin-stack/crustcraft-bakery-order/issues/93) | `feat/s3-issue-01-f09-order-search` | `@meebotsompurin-stack` | `@poom2548` | ✅ File-disjoint with CI/E2E | `F-09` (`FR-09-01`): `GET /api/operator/orders` filters + `OperatorOrderQueuePage` filter bar + `SRCH-01..03` (TDD RED → GREEN) |
| **2** | [`S3-ISSUE-02`](./S3-ISSUE-02.md) | [#92](https://github.com/meebotsompurin-stack/crustcraft-bakery-order/issues/92) | `chore/s3-issue-02-ci-regression-release` | `@meebotsompurin-stack` | `@poom2548` | ❌ Integrates after `#93` *(CI trigger step can precede `#93` PR merge)* | `FR-09-02` + `TD-01`–`TD-03` + `SRCH-04` + `REGRESS-01..02` + `v3.0.0` docs & Cloud Run release |

### Merge & Release Sequence
```text
Init (Done): main (b5409c6) → sprint-3-staging + plan/sprint-3-issues/*
                 ↓
Wave 1:      #93 (feat/s3-issue-01-f09-order-search)           → sprint-3-staging  [TDD RED → GREEN: SRCH-01..03]
                 ↓
Wave 2:      #92 (chore/s3-issue-02-ci-regression-release)     → sprint-3-staging  [TD-01..03 + SRCH-04 + REGRESS-01..02 + v3.0.0 Docs]
                 ↓
Release:     Reviewed Release PR (sprint-3-staging → main)     → GCP Auto-Deploy (https://crustcraft-d7wyiqxska-as.a.run.app)
                 ↓                                                 + Annotated Tag v3.0.0 + Live Persistence & Independent UAT Re-test
```

---

## 2. File Conflict & Zero-Secrets Guard Matrix

| File / Directory | `#93` (`S3-ISSUE-01`: `FR-09-01`) | `#92` (`S3-ISSUE-02`: `FR-09-02` + `TD-01..03`) |
|---|:---:|:---:|
| `prisma/schema.prisma`, `prisma/migrations/*` | ❌ *(No schema changes)* | ❌ *(No schema changes)* |
| `server/src/controllers/operator.controller.ts` | ✅ owns | ❌ |
| `server/src/services/operator.service.ts` | ✅ owns | ❌ |
| `server/src/__tests__/sprint-3/search.api.test.ts` | ✅ owns | ❌ |
| `client/src/services/api.ts` | ✅ owns (`getOperatorOrdersApi`) | ❌ |
| `client/src/pages/OperatorOrderQueuePage.tsx` | ✅ owns | ❌ |
| `.github/workflows/ci-docker.yml`, `.github/workflows/deploy.yml` | ❌ | ✅ owns (`TD-01`–`TD-03`) |
| `e2e/sprint-3/search-filter.spec.ts` | ❌ | ✅ owns (`SRCH-04`) |
| `docs/features.md`, `docs/traceability.md`, `docs/sprints/plan.md`, `docs/sprints/sprint-3/*`, `README.md` | ❌ | ✅ owns (`v3.0.0` sync) |

- **Zero-Secrets Rule:** No `.env` files, hardcoded passwords, cookies, JWTs, API keys, or real `DATABASE_URL` credentials may be committed in code, tests, workflows, or documentation.

---

## 3. Verification & Release Exit Gates (`v3.0.0`)

| Gate | Requirement | Target Command / Verification | Target Status |
|---|---|---|:---:|
| **TDD RED → GREEN (`F-09`)** | `SRCH-01..03` fail before implementation, pass after | `npm test` (`server/src/__tests__/sprint-3/search.api.test.ts`) | Required |
| **CI Client Gate (`TD-01`)** | Automated client RTL check runs in `ci-docker.yml` | `npm run test --workspace=client` (`BakeryItemCard.test.tsx`) | Required |
| **CD Smoke Login (`TD-02`)** | Post-deploy Cloud Run smoke verifies authenticated login | `python3 deploy/smoke_test.py "$SERVICE_URL"` (`SMOKE_EMAIL` / `SMOKE_PASSWORD` secrets) | Required |
| **Full Regression (`REGRESS-01`)** | Backend + Client RTL + Deploy unit + Production build | `npm test` + `npm run test --workspace=client` + `npm run build` + `test_smoke.py` | `0` failed, `0` skipped |
| **Full E2E (`REGRESS-02`)** | Desktop (`1280px`), Tablet (`768px`), Mobile (`375px`) | `npm run test:e2e` (`sprint-1/`, `sprint-2/`, `sprint-3/`, `lab-7/`) | `0` failed, `0` skipped |
| **Production & UAT** | `v3.0.0` live persistence + independent UAT re-test | `Deploy demo` on `main` + `https://crustcraft-d7wyiqxska-as.a.run.app` + tag `v3.0.0` | Required |
