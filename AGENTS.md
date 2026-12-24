# AGENTS.md

Instructions and reference for AI coding agents working in this repository (`d:\web-app`).

## Repository Layout

- The application lives in `donut-ops/` (package name: `branchflow`, v2.0.0) — **run all `npm`, Prisma, and Docker commands from `donut-ops/`**, not the repo root.
- `.github/workflows/branchflow.yml` — CI workflow triggered on PRs and pushes affecting `donut-ops/**`.
- `.gitattributes` — enforces LF line endings on `donut-ops/docker-entrypoint.sh`.
- `donut-ops/src/app/` — Next.js 14 App Router:
  - `(auth)/login/` — credentials sign-in UI.
  - `(dashboard)/` — role-scoped operational pages (`pos`, `dispatch`, `stock-requests`, `wholesale`, `sales`, `shifts`, `receiving`, `trips`, `replenishment`, `stock`, `waste`, `master`, `promotions`, `expenses`, `approvals`, `settings`, `roles`, `audit`, `notifications`) and `executive/` (`warehouse`, `stores`, `finance`, `products`, `waste`).
  - `api/auth/[...nextauth]/route.ts` — NextAuth handler.
  - `api/v1/` — versioned REST API routes (OpenAPI spec at `/api/v1/openapi`, Swagger UI at `/api-docs`).
- `donut-ops/src/components/` — shared UI (`AppShell`, `CrudTable`, `FinanceTable`, `WorkQueue`, `ImportPanel`, etc.) and Radix-based primitives under `src/components/ui/`.
- `donut-ops/src/lib/` — server/shared domain logic (`api.ts`, `auth.ts`, `rbac.ts`, `scope.ts`, `runtime.ts`, `cache.ts`, `prisma.ts`, `audit.ts`, `document.ts`, `fefo.ts`, `stock.ts`, `inventory.ts`, `dispatch.ts`, `purchase.ts`, `replenish.ts`, `trip.ts`, `shift.ts`, `promo.ts`, `pricing.ts`, `forecast.ts`, `finance.ts`, `notify.ts`, `navigation.ts`, `client.ts`).
- `donut-ops/prisma/` — `schema.prisma`, `seed.ts`, `sync-rbac.ts`, `upgrade-branchflow.sql`, `wait-db.js`, `seed-check.js`, `portfolio.cjs`.
- `donut-ops/docker/` — pgAdmin server config.
- `donut-ops/docs/` and `donut-ops/tests/` — currently empty directories in this checkout (see Verification Caveats below).

## Tech Stack

- **Framework:** Next.js `14.2.35` (App Router, React 18, TypeScript strict mode, path alias `@/*` -> `./src/*`).
- **Styling & UI:** Tailwind CSS 3, Radix UI primitives, `lucide-react`, `recharts`, `sonner`, `next-themes`. Thai + Latin fonts via `next/font/google` (`IBM_Plex_Sans_Thai`, `Inter`).
- **State / Data Fetching:** TanStack React Query v5 (`staleTime: 15000`, `retry: 1`, `refetchOnWindowFocus: false`) with `src/lib/client.ts` (`api()` wraps `/api/v1/*` and unwraps `{ data }`).
- **Database:** PostgreSQL 16 + Prisma `5.19.1` (`binaryTargets: ["native", "rhel-openssl-3.0.x"]` for local/Windows and Vercel serverless).
- **Auth:** NextAuth v4 (`CredentialsProvider`, JWT strategy, 7-day `maxAge`, bcrypt password hashes).
- **Cache (optional, fail-open):** Redis via `@upstash/redis` (REST env vars) or `ioredis` (`REDIS_URL`). Falls back to `BYPASS` when unconfigured or on timeout (`1500ms`).
- **Validation & Exports:** Zod, `exceljs`, `swagger-ui-dist`.

## Key Commands (run inside `donut-ops/`)

```bash
npm run dev              # Next.js dev server on :3000
npm run build            # prisma generate && next build
npm run start            # Production server on :3000
npm run lint             # next lint (extends next/core-web-vitals)
npm run format           # prettier --write .
npm run format:check     # prettier --check .

npm run db:generate      # prisma generate
npm run db:push          # prisma db push
npm run db:seed          # tsx prisma/seed.ts (guarded by canSeed()!)
npx tsx prisma/sync-rbac.ts  # Non-destructive sync of Permission & RolePermission

npm test                 # tsx --test tests/unit.test.ts
npm run test:integration # node --test tests/integration.test.cjs

npm run docker:up        # docker compose up -d --build
npm run docker:down      # stop compose stack
npm run docker:logs      # follow compose logs
npm run docker:ps        # show compose status
```

CI (`.github/workflows/branchflow.yml`) runs on Node 22 with PostgreSQL 16 (`branchflow_test`):
`npm ci` -> `npm run db:push` -> `npm run db:seed` -> `npm test` -> `npm run build` -> `npm run test:integration`.

### Verification Caveats

- `donut-ops/tests/unit.test.ts` and `donut-ops/tests/integration.test.cjs` are referenced in `package.json` and CI, but `donut-ops/tests/` is currently empty in this checkout. Do not claim those suites passed unless the files exist and actually run.
- Do not commit `*.log`, `.env*` (except `.env.example`), `.next/`, or `tsconfig.tsbuildinfo`.

## Core Architecture & Conventions

### API Routes (`src/app/api/v1/**`)

- Wrap every route handler with `handler()` from `@/lib/api`.
- Authenticate and authorize using `requireAuth()` or `requirePerm("<perm.key>")`.
- Return success payloads with `ok(data, status)` (`{ data }`) and errors with `fail(code, message, status)` (`{ error: { code, message } }`) or by throwing `new ApiError(code, message, status)`.
- `handler()` automatically maps `ZodError` (`VALIDATION`, 400), JSON `SyntaxError` (`VALIDATION`, 400), Prisma `P2002` (`DUPLICATE`, 409), `P2025` (`NOT_FOUND`, 404), `P2003` (`FK`, 400), and rethrows Next.js `DYNAMIC_SERVER_USAGE`.
- For cached GET responses, use `buildCacheKey()`, `getOrSetCache()`, and `okCached()` from `@/lib/cache` (sets `X-Cache: HIT|MISS|BYPASS`). Always include `scope` and `perm` in cache keys so outlet-scoped data never leaks across users.
- Convert Prisma `Decimal` values to JS numbers with `num()` from `@/lib/api`.
- Record mutations with `audit()` from `@/lib/audit` (best-effort; never throws).
- Generate sequential document codes (monthly, `Asia/Bangkok`) with `documentCode(prefix, tx)` from `@/lib/document`.

### RBAC & Outlet Scoping

- Roles and permissions live in **`src/lib/rbac.ts`** (`PERMISSIONS`, `ROLE_PERMISSIONS`, `ROLE_LABELS`, `PERMISSION_LABELS`).
- Roles: `HQ_ADMIN`, `EXECUTIVE`, `NETWORK_MANAGER`, `DC_STAFF`, `STORE_MANAGER`, `CASHIER`, `ACCOUNTANT`.
- `GLOBAL_ROLES` (`HQ_ADMIN`, `EXECUTIVE`, `ACCOUNTANT`) have `scopeOutlets: null` (whole network).
- `NETWORK_MANAGER` is scoped to active outlets matching `user.region`.
- `DC_STAFF` is scoped to their `outletId` only if it is `DISTRIBUTION_CENTER`; store roles (`STORE_MANAGER`, `CASHIER`) are scoped to non-DC outlets.
- Always apply `outletFilter()`, `resolveScopeFilter()`, or `assertScope()` from `@/lib/scope` on outlet-bound queries and mutations.
- After adding or modifying permissions in `src/lib/rbac.ts`, keep DB tables in sync with `npx tsx prisma/sync-rbac.ts` (safe/additive) and update `src/lib/navigation.ts` if a new route should appear in the sidebar.
- In `BRANCHFLOW_PORTFOLIO=1` mode, `auth.ts` intentionally strips `user.write` and `user.delete` from session permissions to protect shared demo accounts.

### Inventory & FEFO

- Stock is tracked at two levels: aggregate `Stock` and lot-level `StockLot` with `StockMovement` history.
- Use `pickFefo()` / `consumeFefo()` / `allocationCost()` from `@/lib/fefo` when issuing stock so expiring lots are skipped (`LOT_EXPIRED`), nearest-expiry lots go out first, and concurrent decrements are guarded with conditional `updateMany`.
- Wrap multi-step stock/document mutations in `prisma.$transaction(...)`.

### Environment & Safety Guards (`src/lib/runtime.ts`)

- `BRANCHFLOW_ENV`: `development` | `test` | `demo` | `staging` | `production`.
- `BRANCHFLOW_PORTFOLIO=1`: portfolio/demo behavior (`vercel.json` sets this for deployment in `sin1`).
- `canSeed()` **rejects** running `prisma/seed.ts` unless targeting either:
  - local test DB (`127.0.0.1` / `branchflow_test` with `BRANCHFLOW_ENV` unset or `test`), or
  - Docker demo DB (`postgres` / `donutops` with `BRANCHFLOW_ENV=demo` and `BRANCHFLOW_SEED_DEMO=1`).
- Do **not** bypass `canSeed()` or point seed scripts at production/remote databases.
- In non-dev/non-demo/non-test environments, `auth.ts` blocks the demo password `"123456"`, and `loginEnabled()` requires `DATABASE_URL`, `NEXTAUTH_SECRET` (>= 32 chars), and an `https://` `NEXTAUTH_URL`.
- On Docker Compose (`docker-compose.yml`), PostgreSQL is exposed on `127.0.0.1:5433`, Redis on `6379`, app on `3000`, pgAdmin on `5050`.
- `docker-entrypoint.sh` must keep LF line endings (covered by `.gitattributes`).

### UI, Language & Formatting

- UI copy, metadata, validation errors, and API error messages are in **Thai**; internal identifiers, role keys, permission keys, and enums are in **English**.
- Follow Prettier config (`.prettierrc.json`): double quotes, semicolons, trailing commas (`all`), 2-space indent, `printWidth: 80`.
- Use `src/lib/client.ts`'s `api<T>()` helper from client components rather than raw `fetch` to `/api/v1/*`.
- Never commit or log secrets, connection strings, or raw env contents (`.env`, `.env.local`).

## Senior Engineer Workflow

- For non-trivial features, bugfixes, or refactors, follow the `senior-feature` skill (`.agents/skills/senior-feature/SKILL.md`): explore & plan before editing, lock scope/non-goals, implement in small slices, verify with real command output, and summarize risks/rollback.
- Before finishing or when asked to review changes, apply the `senior-review` skill (`.agents/skills/senior-review/SKILL.md`).
- Thai quick-start guide and copy-paste prompt templates live at `donut-ops/docs/ai-workflow.md`.
- PR summary template lives at `.github/PULL_REQUEST_TEMPLATE.md`.
