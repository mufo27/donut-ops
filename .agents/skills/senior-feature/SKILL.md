---
name: senior-feature
description: >-
  Use this skill when implementing a non-trivial feature, bugfix, or refactor in
  `donut-ops/`. Enforces the Senior Engineer end-to-end workflow: explore and
  plan first, define spec and non-goals, implement in small verifiable slices,
  verify with real command output, run a critical review pass, and summarize
  risks/rollback before finishing.
---

# Senior Engineer Feature & Fix Workflow (`donut-ops/`)

Follow these phases in order. Do not skip straight to editing code on
multi-file or ambiguous tasks.

## 1. Explore & Frame the Problem

- Read only the relevant files in `donut-ops/src/`, `donut-ops/prisma/`, or
  config files before proposing changes.
- Summarize:
  1. Current behavior / root cause (cite exact files & functions).
  2. Files expected to change.
  3. Recommended approach, trade-offs, and key risks.

## 2. Lock Spec & Non-Goals (Before Coding)

Define and confirm (ask the user if requirements or trade-offs are ambiguous):

- **Scope:** exact behavior to add or change.
- **Non-goals:** what will explicitly stay untouched (no speculative refactors).
- **Contract:** Prisma schema changes, API request/response shape, Zod schemas,
  error codes (Thai messages), and required RBAC permissions / outlet scoping.
- **Edge cases:** unauthorized/out-of-scope access, duplicate/empty input,
  concurrent stock/document mutations, transaction rollback, cache invalidation.
- **Done criteria:** exact verification commands to run and expected outcome.

## 3. Implement in Small Slices

Execute incrementally in dependency order (run only necessary slices):

1. Schema / Prisma & RBAC (`prisma/schema.prisma`, `src/lib/rbac.ts`,
   `src/lib/navigation.ts`). Note `npx tsx prisma/sync-rbac.ts` if permissions
   changed.
2. Domain logic (`src/lib/*`) — reuse `fefo.ts`, `document.ts`, `scope.ts`,
   `prisma.$transaction(...)`.
3. API routes (`src/app/api/v1/**`) — wrap with `handler()`, enforce
   `requireAuth()` / `requirePerm()`, apply outlet scoping, convert decimals
   with `num()`, record mutations with `audit()`, include `scope` and `perm` in
   cache keys.
4. UI (`src/app/(dashboard)/**`, `src/components/**`) — use `api<T>()` from
   `@/lib/client` and Thai copy.

## 4. Verify with Real Evidence

Run commands **inside `donut-ops/`**:

1. `npx tsc --noEmit` (typecheck)
2. `npm run lint`
3. `npm run format:check` (only fail/fix files you touched if repo has pre-existing formatting drift)
4. `npm run build` (when routes, types, Prisma client, or server/client boundaries changed)
5. **Test caveat:** `donut-ops/tests/unit.test.ts` and
   `donut-ops/tests/integration.test.cjs` are currently absent in this checkout.
   Never claim `npm test` or `npm run test:integration` passed unless those
   files exist and actually execute.

Inspect `git status` and `git diff` to confirm no unrelated files, debug logs,
or secrets are included.

## 5. Critical Review Pass

Before finishing, run through the `senior-review` skill checklist on your diff
and call out any residual risks or follow-up items honestly.

## 6. Ship Summary

Present a concise final summary:

- **Problem / Goal**
- **Changes made** (key files linked)
- **Verification** (exact commands run + pass/fail/skipped reason)
- **Risk / Rollback / Follow-ups** (e.g., DB migration, `sync-rbac.ts`, missing tests)
