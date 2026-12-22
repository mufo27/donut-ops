# 03 — Architecture & Tech Stack (v2)

## 1. หลักการ
Next.js 14 (App Router) full-stack + Prisma + PostgreSQL + **shadcn/ui + Tailwind (clean minimal, Light/Dark, Lucide)** + NextAuth (RBAC + outlet scope) + TanStack Query + exceljs + Docker Compose (ทุกชั้น containerize)
**เพิ่มจาก v1:** แนวคิด **outlet scope** (ผู้ใช้เห็นเฉพาะ outlet ตัวเอง), **dispatch flow**, **stock request (ร้านขอ→hub)**, **pricing engine (retail/wholesale)**, **promotion engine**, **data scope ตาม region**

## 2. Stack (เหมือน v1 + เพิ่ม)
| ชั้น | เทคโนโลยี | หมายเหตุ v2 |
|---|---|---|
| Framework | Next.js 14 TS | เดิม |
| UI | **shadcn/ui + Tailwind** | primitives เขียนเอง + next-themes (Light/Dark) + lucide-react |
| Charts | Recharts | dashboard/cockpit + ตารางเครือข่าย |
| Data | Prisma + PostgreSQL 16 | เพิ่มตาราง Outlet/Franchisee/Customer/Dispatch/Promotion |
| Auth | NextAuth + RBAC | เพิ่ม outletId ใน session + scope query |
| Business | lib/stock, calc, forecast, notify | เพิ่ม lib/dispatch, lib/pricing, lib/promo, lib/scope(region) |
| Export/Import | exceljs | เพิ่ม import outlets/wholesale |
| Deploy | Docker Compose | เดิม |

## 3. โครงสร้างโฟลเดอร์ (เพิ่มจาก v1)
```
src/
├─ app/(dashboard)/
│  ├─ outlets/         # franchisee + outlet master
│  ├─ dispatch/        # DO list + create + receive
│  ├─ wholesale/       # ใบสั่งขายส่ง + customers
│  ├─ promotions/      # จัดการ promo
│  ├─ (pos, production, stock, purchase, waste, expenses, reports, forecast, notifications, settings, help, master)
├─ app/api/v1/
│  ├─ outlets/ franchisees/ customers/ promotions/
│  ├─ dispatch/ dispatch/[id]/dispatch dispatch/[id]/receive
│  ├─ sales/ sales/[id]/void
│  └─ reports/ network ...
├─ lib/
│  ├─ pricing.ts   # เลือก retail/wholesale price + ใช้ promo
│  ├─ promo.ts     # คำนวณ buy-x-get-y / % / set
│  ├─ dispatch.ts  # logic ย้ายสต๊อก hub→outlet
│  └─ scope.ts     # กรองข้อมูลตาม user.outletId
```

## 4. Data flow หลัก (v2)
- **ผลิตที่ hub**: POST /production-batches (outlet=hub) → tx: Ingredient OUT + Product PRODUCE_IN (hub)
- **ขอสินค้า**: POST /stock-requests (ร้าน, PENDING, resolve hub จาก outlet.hubId) → POST /stock-requests/:id/convert (hub → สร้าง DO DRAFT + qtyApproved) → ต่อ flow ส่งสินค้า (reject/cancel ได้)
- **ส่งสินค้า**: POST /dispatch (DRAFT) → PATCH /dispatch/:id/dispatch (hub Product TRANSFER_OUT) → POST /dispatch/:id/receive (outlet TRANSFER_IN + variance)
- **ขายปลีก**: POST /sales (RETAIL) → lib/promo คำนวณส่วนลด → outlet Product OUT
- **ขายส่ง**: POST /sales (WHOLESALE, customerId) → ใช้ wholesalePrice → hub/outlet Product OUT
- **Forecast (hub)**: GET /forecast/production → demand = Σคำขอส่ง(DRAFT/PENDING DO) + ยอดขาย outlet + ขายส่ง → moving avg → แนะนำผลิต/สั่ง

## 5. Business logic กลาง
- COGS/ชิ้น = Σ(recipe × ingredient.costPerUnit)
- **pricing**: retail → product.retailPrice; wholesale → product.wholesalePrice (fallback = retail×0.8)
- **promo engine**: apply ตาม scope (ALL/CATEGORY/PRODUCT); ประเภท BUY_X_GET_Y (เช่น 10 แถม 1 → qty จ่าย = ceil? ไม่ใช่, จ่าย floor(qty/x)×x ชิ้น ฟรีเหลือ), PERCENT_OFF, SET_PRICE (set DIY ราคาตายตัว)
- **dispatch variance**: qtyReceived < qtyDispatched → ส่วนต่างบันทึก WASTE ของ hub (สินค้าระหว่างขนส่ง)
- **outlet scope**: query เพิ่ม `where.outletId` ถ้า user ไม่ใช่ HQ/NETWORK (ใช้ lib/scope)

## 6. Auth & RBAC (v2)
- session เพิ่ม `outletId` + `region` + `scopeOutlets: string[] | null` (null = ทั้งเครือข่าย: HQ_ADMIN/EXECUTIVE/ACCOUNTANT) · STORE_MANAGER/CASHIER = ร้านที่ตนประจำ (1 คน/ร้าน) · NETWORK_MANAGER = outlet ตาม region · HUB_PRODUCTION = hub
- `requirePerm(key)` + `scopeFilter(user)` ทุก endpoint ที่เกี่ยวกับข้อมูล outlet

## 7. Env
```
DATABASE_URL=postgresql://donut:donut@postgres:5432/donutops
NEXTAUTH_SECRET=...
NEXTAUTH_URL=http://localhost:3000
```

## 8. Docker Compose
เหมือน v1 (app + postgres 5433 host) — entrypoint: wait-db → prisma db push → seed → start

## 9. แผน migrate v1 → v2
- Branch → Outlet: rename + เพิ่ม type/hubId/franchiseeId (db push สร้างตารางใหม่ + map ข้อมูลเดิม)
- Product.price → retailPrice + wholesalePrice (เพิ่มคอลัมน์, ค่าเริ่มต้น wholesale=price×0.8)
- เพิ่มตาราง Franchisee/Customer/Dispatch*/Promotion + MovementType TRANSFER_*
- seed ใหม่สะท้อนเครือข่าย (1 hub + 3–5 outlet + ตัวแทนขายส่ง + dispatch history)
- แนวทาง: ทำเป็น **v2 schema ใหม่ + reseed** (portfolio ไม่ต้อง migrate ข้อมูล production)
