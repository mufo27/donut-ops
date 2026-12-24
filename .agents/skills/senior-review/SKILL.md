---
name: senior-review
description: >-
  Use this skill when reviewing code changes, a git diff, or a PR in
  `donut-ops/`, or right before finishing an implementation. Checks RBAC/outlet
  scoping, cache isolation, FEFO/transaction integrity, API conventions,
  security, performance, and maintainability.
---

# Senior Engineer Review Checklist (`donut-ops/`)

Review `git diff` (or the target files) against every applicable section below.
Report concrete findings with file/line references and severity (`HIGH` / `MEDIUM` / `LOW`).
If a section is clean, say so briefly; do not invent issues.

## 1. Auth, RBAC & Outlet Scoping

- Every `src/app/api/v1/**` handler uses `handler()` + `requireAuth()` or
  `requirePerm("<perm.key>")`.
- Every outlet-bound query or mutation applies `outletFilter()`,
  `resolveScopeFilter()`, or `assertScope()` from `@/lib/scope`.
- `NETWORK_MANAGER` stays restricted to `user.region`; `DC_STAFF` to their
  `DISTRIBUTION_CENTER` outlet; store roles to non-DC outlets.
- New/changed permissions in `src/lib/rbac.ts` note syncing via
  `npx tsx prisma/sync-rbac.ts`.
- `BRANCHFLOW_PORTFOLIO=1` demo protections are not weakened.

## 2. Cache & Data Leak Prevention

- Cached GET routes use `buildCacheKey()`, `getOrSetCache()`, and `okCached()`.
- Cache keys always include `scope` and `perm` so data never leaks across users
  or outlets.
- Mutations invalidate affected caches where applicable.

## 3. Inventory, FEFO & Data Integrity

- Multi-step stock or document writes run inside `prisma.$transaction(...)`.
- Stock issuance uses `pickFefo()` / `consumeFefo()` / `allocationCost()` from
  `@/lib/fefo` (skips expired lots, guards concurrent decrements with
  conditional `updateMany`).
- Document codes use `documentCode(prefix, tx)` from `@/lib/document`.
- Prisma `Decimal` values are converted with `num()` before JSON responses or
  arithmetic.
- State-changing mutations call `audit()` from `@/lib/audit`.

## 4. Safety & Environment Guards

- No bypass of `canSeed()` or demo password blocks in `src/lib/runtime.ts` /
  `src/lib/auth.ts`.
- No secrets, connection strings, `.env*` (except `.env.example`), `*.log`,
  `.next/`, or `tsconfig.tsbuildinfo` in the diff.
- `donut-ops/docker-entrypoint.sh` keeps LF line endings.

## 5. Correctness, Performance & Maintainability

- Inputs are validated with Zod; errors return `{ error: { code, message } }`
  with Thai messages via `fail()` / `ApiError`.
- Client components call `/api/v1/*` via `api<T>()` from `@/lib/client`, not
  raw `fetch`.
- No N+1 queries or unbounded `findMany` on hot/dashboard paths.
- UI copy and error messages are in Thai; internal keys/enums are in English.
- Changes stay strictly within scope (no unrelated refactors, unused helpers, or
  leftover debug logs).

## Output Format

```markdown
### Findings
- **[HIGH|MEDIUM|LOW]** `path/to/file:line` — Issue, impact, and suggested fix.

### Checks Passed
- Brief list of categories checked with no issues found.

### Verification Gaps
- Any unverified behavior (e.g., missing unit/integration tests, untested DB migration).
```
