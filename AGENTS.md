# AGENTS.md — BranchFlow (`donut-ops`)

คู่มือบริบทสำหรับ AI Agent ที่ทำงานใน repo `d:\web-app` (ตัวแอปหลักอยู่ในโฟลเดอร์ `donut-ops/`)

## 1. ภาพรวมโปรเจคและ Tech Stack

**BranchFlow v3** (ชื่อโฟลเดอร์/ฐานข้อมูลเดิม: `donut-ops`) คือระบบบริหารศูนย์กระจายสินค้า (Distribution Center — DC Model แบบ 7-11) และเครือข่ายสาขา: ซื้อสินค้าสำเร็จรูปจากซัพพลายเออร์ → รับเข้าเป็น **ล็อต (lot + expiry)** → กระจายให้สาขาตามรอบส่งแบบ **FEFO** → ขายปลีก (POS)/ขายส่ง + จัดการของเสีย + รายงานและ RBAC 7 บทบาท (ไม่มีสายการผลิต)

- **Framework:** Next.js 14.2 (App Router), React 18, TypeScript (`strict: true`, path alias `@/*` → `./src/*`)
- **UI:** Tailwind CSS + shadcn/ui (Radix UI), `lucide-react`, `next-themes` (Light/Dark), `sonner`, Recharts
- **State / Data:** TanStack Query v5, Zod, `exceljs`, `date-fns`, `swagger-ui-dist`
- **Auth:** NextAuth v4 (`bcryptjs`, JWT session + ตรวจสถานะบัญชีสด)
- **Database:** PostgreSQL 16 + Prisma ORM 5.19
- **Test / Tooling:** `tsx --test` (unit), `node --test` (integration), `playwright-core` (browser E2E), Prettier, Docker Compose, GitHub Actions (`.github/workflows/branchflow.yml`)

## 2. โครงสร้างโฟลเดอร์และไฟล์สำคัญ

```text
.github/workflows/branchflow.yml   # CI: Node 22 + Postgres 16 (branchflow_test)
donut-ops/                         # Root ของแอป (รันคำสั่ง npm/prisma จากที่นี่)
├── prisma/
│   ├── schema.prisma              # Schema v3 (StockLot, DeliveryTrip, ReplenishmentRule, CashShift ฯลฯ)
│   ├── seed.ts                    # Seed ข้อมูลตัวอย่าง (ล้างข้อมูลเดิม — ห้ามรันกับฐานจริง)
│   └── upgrade-branchflow.sql     # สคริปต์อัปเกรดฐาน v3 เดิมเท่านั้น
├── docs/
│   ├── operations.md              # การแยก env, backup/restore, checklist ก่อนเปิดระบบ
│   └── role-matrix.md             # ตารางสิทธิ์ 7 บทบาท + ผลปรับ Phase 1 (D1–D6)
├── tests/
│   ├── unit.test.ts               # Unit tests (tsx --test)
│   ├── integration.test.cjs       # HTTP integration tests (พอร์ต 33147)
│   └── browser.cjs                # Browser E2E (เปิดเมื่อ BRANCHFLOW_BROWSER=1)
└── src/
    ├── app/
    │   ├── (auth)/login/          # หน้าล็อกอิน
    │   ├── (dashboard)/           # executive, pos, wholesale, receiving, stock-requests,
    │   │                          # dispatch, trips, replenishment, stock, waste, expenses,
    │   │                          # master, promotions, audit, settings, notifications
    │   ├── api-docs/page.tsx      # Swagger UI (เฉพาะ HQ_ADMIN)
    │   └── api/
    │       ├── auth/[...nextauth]/route.ts
    │       └── v1/                # REST API ทั้งหมด (ดูสเปกที่ /api/v1/openapi)
    ├── components/
    │   ├── ui/                    # shadcn/ui primitives
    │   └── AppShell.tsx, AdminConsole.tsx, CrudTable.tsx, FinanceTable.tsx,
    │       CashPanel.tsx, ImportPanel.tsx, SupplierPrices.tsx, WorkQueue.tsx, Pager.tsx
    ├── hooks/useOutlet.ts
    ├── types/                     # next-auth.d.ts, swagger-ui-dist.d.ts
    └── lib/
        ├── api.ts                 # ok(), fail(), ApiError, requireAuth(), requirePerm(), handler(), num()
        ├── rbac.ts                # PERMISSIONS, ROLE_PERMISSIONS (7 บทบาท), GLOBAL_ROLES, ROLE_LABELS
        ├── scope.ts               # outletFilter(), assertScope(), defaultOutlet()
        ├── runtime.ts             # demoEnabled(), loginEnabled(), canSeed(), errorEvent()
        ├── prisma.ts, auth.ts, session.ts, audit.ts, notify.ts
        ├── stock.ts               # bumpStock(), addLot(), consumeLot(), restoreAllocations(), adjustLot()
        ├── fefo.ts                # pickFefo(), consumeFefo(), allocationCost()
        ├── dispatch.ts, trip.ts, purchase.ts, replenish.ts, forecast.ts
        ├── pricing.ts, promo.ts, shift.ts, calc.ts, finance.ts, franchise.ts
        └── crud.ts, document.ts, inventory.ts, navigation.ts, openapi.ts, adminMode.ts
```

**Prisma models หลัก:** `Role`, `Permission`, `RolePermission`, `User`, `Franchisee`, `Outlet`, `Unit`, `Category`, `Supplier`, `SupplierProduct`, `Product`, `Stock`, `StockLot`, `StockMovement`, `PurchaseOrder`, `PurchaseOrderItem`, `ReplenishmentRule`, `StockRequest`, `StockRequestItem`, `DeliveryTrip`, `DispatchOrder`, `DispatchOrderItem`, `Customer`, `SaleOrder`, `SaleOrderItem`, `Promotion`, `WasteLog`, `Expense`, `AuditLog`, `Notification`, `NotificationRead`, `ForecastLog`, `ImportJob`, `DocumentCounter`, `CashShift`, `CashEntry`

## 3. คำสั่งที่ใช้บ่อย

> รันทุกคำสั่งจากโฟลเดอร์ `donut-ops/` (`Set-Location d:\web-app\donut-ops`)

| งาน | คำสั่ง |
| --- | --- |
| Dev server (พอร์ต 3000) | `npm run dev` |
| Build (generate Prisma + Next build) | `npm run build` |
| Start production | `npm run start` |
| Lint | `npm run lint` |
| Format / Check | `npm run format` / `npm run format:check` |
| Unit tests | `npm test` |
| Integration tests (ต้อง build + seed `branchflow_test` ก่อน) | `npm run test:integration` |
| Browser E2E (Chrome local + ฐานทดสอบ seed ใหม่) | ตั้ง `BRANCHFLOW_BROWSER=1` แล้วรัน `npm run test:integration` |
| Sync schema (ฐาน dev/test เท่านั้น) | `npm run db:push` |
| Generate Prisma Client | `npm run db:generate` |
| Seed (ล้างข้อมูลเดิม — เฉพาะฐานทดสอบ/demo) | `npm run db:seed` |
| Docker Compose (app + pg + pgAdmin4) | `npm run docker:up` / `docker:down` / `docker:logs` / `docker:ps` |

**การทดสอบ integration:** ต้องตั้ง `DATABASE_URL` ชี้ที่ `127.0.0.1:5432/branchflow_test` (ดูลำดับใน `.github/workflows/branchflow.yml`) เซิร์ฟเวอร์ทดสอบรันที่พอร์ต `33147` และเขียนข้อมูลจริงลงฐานทดสอบ

## 4. Architecture, RBAC และ Business Invariants

### RBAC 7 บทบาท (`src/lib/rbac.ts`)
`HQ_ADMIN`, `EXECUTIVE`, `NETWORK_MANAGER`, `DC_STAFF`, `STORE_MANAGER`, `CASHIER`, `ACCOUNTANT`
- `GLOBAL_ROLES = ["HQ_ADMIN", "EXECUTIVE", "ACCOUNTANT"]` (`scopeOutlets === null`)
- บทบาทอื่นถูกจำกัด scope ที่ backend ทุก endpoint ผ่าน `outletFilter()` / `assertScope()` ใน `src/lib/scope.ts` — ข้ามสาขาต้องคืน `403 OUT_OF_SCOPE`
- **สิทธิ์สำคัญ (Phase 1):**
  - `HQ_ADMIN`: ดูแลข้อมูลหลักและนำเข้า (`master.*`, `import`) ผู้เดียว และอนุมัติ PO ที่ไม่มีเขต (ห้ามอนุมัติงานตนเอง)
  - `NETWORK_MANAGER`: อนุมัติ PO ในเขตที่ตรงกัน, อ่าน `audit-logs` เฉพาะสาขาในเขต
  - `DC_STAFF`: ผูกกับ DC ประจำ, สร้าง/รับ PO, สร้าง/ส่ง DO และรอบส่ง (`trip`), พิจารณา `StockRequest` (ไม่ขาย)
  - `STORE_MANAGER` / `CASHIER`: ขายปลีกต้องมี `CashShift` เปิดอยู่ (`POST /api/v1/shifts`); `CASHIER` เห็นและ VOID เฉพาะบิลตนเองในกะเปิด (ห้ามเห็นต้นทุน/ขายส่ง/กะผู้อื่น); `STORE_MANAGER` ดูทั้งร้านและ VOID ได้เฉพาะกะเปิด
  - `ACCOUNTANT`: เห็นกำไร/ต้นทุน/ส่งออก/ประวัติกะ (อ่านอย่างเดียว) และจัดการ `expenses`

### Inventory & Lot Invariants (`src/lib/stock.ts`, `src/lib/fefo.ts`)
- **`Stock.qty = Σ StockLot.qty`** เสมอ: ทุกการเปลี่ยนแปลงต้องทำผ่าน helpers ใน `stock.ts` / `fefo.ts` ภายใน Prisma transaction เดียวกัน (`bumpStock` ต้องคู่กับ `StockLot` + `StockMovement`)
- **FEFO:** การจ่ายออก (ส่ง/ขาย/waste) ต้องใช้ `consumeFefo()` — หยิบล็อตที่หมดอายุก่อนเสมอ ข้ามล็อตที่หมดอายุแล้ว หากมีของแต่อยู่ในล็อตหมดอายุทั้งหมดให้คืน `422 LOT_EXPIRED`
- **Race safety:** ลดจำนวนล็อตและสต๊อกด้วย conditional `updateMany({ where: { id, qty: { gte } } })`
- **รับเข้าล็อตซ้ำ:** ถ้า `lotCode` ซ้ำที่ outlet+product เดิม แต่วันหมดอายุหรือ `unitCost` ต่างกัน → `409 LOT_CONFLICT`
- **VOID ขายปลีก:** คืนสต๊อกเข้าล็อตเดิมด้วย `restoreAllocations()` และไม่อนุญาตถ้ากะปิดแล้ว

### API Handler & Error Conventions (`src/lib/api.ts`)
- ห่อ Route Handler ทุกตัวด้วย `handler(async (req, ctx) => { ... })`
- ตรวจสิทธิ์ด้วย `requireAuth()` / `requirePerm("...")`
- Response format: สำเร็จ `{ data }`, ผิดพลาด `{ error: { code, message } }`
- Error mapping ใน `handler`: `ApiError` → status ตามที่ระบุ, `ZodError` → `400 VALIDATION`, Prisma `P2002` → `409 DUPLICATE`, `P2025` → `404 NOT_FOUND`, `P2003` → `400 FK`, อื่นๆ → `500 INTERNAL` พร้อม `errorEvent().id`
- **ขายปลีก (`POST /api/v1/sales` แบบ `RETAIL`):** ต้องส่ง `shiftId`, `expectedTotal` (จาก `/promotions/preview`) และ `requestId` (UUID สำหรับ idempotency) — ถ้าราคาเปลี่ยนคืน `409 PRICE_CHANGED`
- **เหตุผลบังคับ:** ยกเลิกบิล, ปรับสต๊อก, บันทึกของเสีย ต้องมี `reason`; รายจ่ายต้องมี `note`
- **ข้อกำหนดวันที่/เวลา:** ช่วงวันที่แดชบอร์ดเริ่มเที่ยงคืนไทย; สินค้าใกล้หมดอายุ = ยังขายได้และเหลือ ≤ 120 ชั่วโมง (5 วัน)

## 5. Coding Conventions

- **Formatting (`.prettierrc.json`):** double quotes, semicolons, trailing commas (`all`), `printWidth: 80`, `tabWidth: 2`, `arrowParens: "always"`
- **Imports:** ใช้ alias `@/` สำหรับไฟล์ใน `src/`
- **Numeric / Decimal:** แปลง Prisma `Decimal` ด้วย `num()` จาก `@/lib/api`
- **ภาษา UI & ข้อความ Error:** ใช้ภาษาไทยที่กระชับ ชัดเจน ไม่มี CJK/เวียดนาม/อิโมจิหลุดใน `src/` และ `prisma/`
- **Admin sidebar:** `src/lib/adminMode.ts` ใช้ `localStorage` key `donutops.adminfull` สลับโหมด curated vs เต็มรูปแบบ

## 6. ข้อควรระวังและขอบเขตที่ห้ามแก้ไขโดยไม่ยืนยัน

- **ห้ามอ่าน/commit/แสดงค่า secrets:** `.env`, `.env.*`, `DATABASE_URL`, `NEXTAUTH_SECRET`, cookies, request headers ใน log หรือไฟล์เอกสาร
- **ห้ามรัน `npm run db:seed`** กับฐานข้อมูลจริงหรือฐานสาธิต (Neon/Vercel) เพราะสคริปต์จะล้างข้อมูลเดิม — ดู `canSeed()` ใน `src/lib/runtime.ts`
- **ห้ามเปลี่ยน `prisma/schema.prisma`** โดยไม่ตรวจสอบผลกระทบและแผน backup/restore (`docs/operations.md`) และห้ามรัน `upgrade-branchflow.sql` บนฐานที่ซิงก์ schema v3 ใหม่แล้ว
- **ห้ามข้ามการตรวจ RBAC / outlet scope / FEFO / shift lock** หรือแก้ค่า `src/lib/rbac.ts` โดยไม่ทวนกับ `docs/role-matrix.md` และ `tests/integration.test.cjs`
- **แยกสภาพแวดล้อม (`BRANCHFLOW_ENV`):** `demo` / `development` / `test` / `staging` / `production` (โหมดเว็บสาธิตใช้ `BRANCHFLOW_PORTFOLIO=1` ซึ่งปิดการแก้ไขบัญชีผู้ใช้)
- **ห้ามแก้ไข/commit ไฟล์ log หรือ artifact ชั่วคราว:** `.next/`, `*.log`, `tsconfig.tsbuildinfo`, `node_modules/`
