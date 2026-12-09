# S3-ISSUE-02 — `FR-09-02` & CI/CD Hardening (`TD-01`–`TD-03`): Client CI Gate, Smoke Login, E2E `SRCH-04`, Docs & `v3.0.0` Release

> **GitHub Issue:** [#92](https://github.com/meebotsompurin-stack/crustcraft-bakery-order/issues/92)  
> **Wave:** 2 (CI/CD Debt Closure, Final Regression, Documentation & `v3.0.0` Production Release)  
> **Depends on:** [#93](https://github.com/meebotsompurin-stack/crustcraft-bakery-order/issues/93) (`S3-ISSUE-01`) merged into `sprint-3-staging` *(note: CI `ci-docker.yml` trigger update may land earlier or alongside)*  
> **Branch:** `chore/s3-issue-02-ci-regression-release` → `sprint-3-staging` → Release PR `sprint-3-staging` → `main`  
> **Assignee:** `@meebotsompurin-stack` | **Reviewer:** `@poom2548`

---

## Objective
Resolve all non-blocking technical debt promised in `docs/labs/lab-07/metrics-and-readiness.md` (`TD-01`–`TD-03`), verify `F-09` end-to-end across viewports (`SRCH-04`), pass full Sprint 1–3 + Lab 6/7 regression (`REGRESS-01..02`), synchronize all `v3.0.0` engineering docs, and deploy **`v3.0.0`** to GCP Cloud Run.

---

## Detailed Scope

### 1. CI/CD Technical Debt Closure (`TD-01`, `TD-02`, `TD-03`)
- **`TD-01` (`.github/workflows/ci-docker.yml`):**
  - Add `sprint-3-staging` to `on.pull_request.branches`.
  - Run `npm run test --workspace=client` inside CI alongside `npm run build` so React Testing Library (`BakeryItemCard.test.tsx`, etc.) gates every PR automatically.
- **`TD-02` (`.github/workflows/deploy.yml`):**
  - Configure least-privilege GitHub Environment Secrets (`SMOKE_EMAIL`, `SMOKE_PASSWORD` in `demo` environment — strictly non-privileged demo account, never committed) and pass them via `env:` to `python3 deploy/smoke_test.py "$SERVICE_URL"` so `Deploy demo` verifies `/api/auth/login`, `/api/auth/me`, authenticated `/api/catalog`, and `/api/auth/logout` automatically without `SKIP login`.
- **`TD-03` (Action & Dependency Maintenance Triage):**
  - Upgrade safe GitHub Actions versions where Dependabot PRs are open (`google-github-actions/auth@v3`, `google-github-actions/setup-gcloud@v3`, and verified Node 24-ready `actions/checkout`, `setup-node`, `setup-python` SHAs/tags if compatible).
  - Evaluate major framework bumps (`vitest` `1→5`, `react`, `@testing-library/jest-dom` `6→8`, `vite` `5→8`); defer risky breaking major upgrades cleanly with documented rationale in the Final Debt Register rather than destabilizing `v3.0.0`.

### 2. Multi-Viewport E2E (`SRCH-04`) & Full Regression (`REGRESS-01`, `REGRESS-02`)
- Add `e2e/sprint-3/search-filter.spec.ts` (`SRCH-04`) testing across Desktop (`1280px`), Tablet (`768px`), and Mobile (`375px`):
  - Operator filters queue by `status`, `paymentStatus`, search query `q`, and date/total range;
  - Empty filtered state (`"No orders match your current filters"`) and `"Reset Filters"` action restore the full queue;
  - `NFR-04` zero horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`).
- Execute and record full integrated regression against PostgreSQL 16:
  - **`REGRESS-01`:** `npm test` (all Sprint 1–3 + Lab 6/7 suites + `SRCH-01..03`), `npm run test --workspace=client`, `deploy/tests/test_smoke.py`, and `npm run build` (`0` failed, `0` skipped).
  - **`REGRESS-02`:** `npm run test:e2e` across `e2e/sprint-1/`, `e2e/sprint-2/`, `e2e/sprint-3/`, and `e2e/lab-7/` (`0` failed, `0` skipped).

### 3. `v3.0.0` Documentation Sync & Final Production Release
- Update with verified commit SHAs, test IDs, actual pass counts, and Zero Secrets:
  - `docs/features.md` (`v3.0.0` — `F-01`–`F-09` `✅ Released`)
  - `docs/traceability.md` (`v3.0.0` — `SRCH-01..04` and `REGRESS-01..02` `🟢 PASS`, 0 orphan requirements)
  - `docs/sprints/plan.md` (`v3.0.0`)
  - `docs/sprints/sprint-3/{specification,api-spec,ui-spec,tests}.md`
  - `README.md` (`v3.0.0` roadmap, exact setup, test commands, Zero Secrets)
- Merge reviewed Release PR `sprint-3-staging` → `main` (`Closes #93`, `Closes #92`), confirm `Deploy demo` passes on `https://crustcraft-d7wyiqxska-as.a.run.app`, verify durable PostgreSQL persistence across deployment + independent UAT re-test record, and push annotated tag **`v3.0.0`**.

---

## Acceptance Criteria Checklist
- [ ] **TD-01:** `ci-docker.yml` triggers on `sprint-3-staging` and runs `npm run test --workspace=client` cleanly.
- [ ] **TD-02:** `deploy.yml` passes `SMOKE_EMAIL` & `SMOKE_PASSWORD` from GitHub Secrets; `Deploy demo` logs `PASS login and authenticated /api/auth/me` (no `SKIP login`).
- [ ] **TD-03:** Safe GitHub Actions updates applied and any deferred Dependabot PRs documented with rationale.
- [ ] **AC-S3-F09-04 (`SRCH-04`):** `e2e/sprint-3/search-filter.spec.ts` passes across Desktop, Tablet, and Mobile (`NFR-04` zero overflow).
- [ ] **AC-S3-F09-05 (`REGRESS-01`, `REGRESS-02`):** Complete backend, client RTL, build, and Playwright E2E regression passes (`0` failed, `0` skipped).
- [ ] **`v3.0.0` Release & Docs Sync:** All Sprint 3 / baseline docs updated, Release PR merged to `main`, Cloud Run live verification + persistence confirmed, and annotated tag `v3.0.0` pushed.

---

## Files Allowed
- `.github/workflows/ci-docker.yml`
- `.github/workflows/deploy.yml`
- `e2e/sprint-3/search-filter.spec.ts`
- `docs/features.md`, `docs/traceability.md`, `docs/sprints/plan.md`
- `docs/sprints/sprint-3/*`
- `README.md`
