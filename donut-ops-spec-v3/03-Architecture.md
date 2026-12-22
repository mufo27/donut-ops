# 03 — Architecture & Tech Stack (v3)

## 1. หลักการ
Next.js 14 (App Router) full-stack + Prisma + PostgreSQL 16 + shadcn/ui + Tailwind (clean minimal mono, Light/Dark, Lucide) + NextAuth (RBAC + outlet scope) + TanStack Query + Zod + exceljs + Docker Compose
**ใหม่ใน v3:** stock เป็น **lot-level + FEFO engine**, **Delivery Trip**, **Auto-replenishment (min/max)**, **barcode**, PO ซื้อสินค้าสำเร็จ — ตัดสายการผลิตออกทั้งระบบ
**คุณภาพ production-grade:** transaction + conditional update กัน race, state machine ทุกเอกสาร, idempotent transition, audit ทุก mutation

## 2. Stack
| ชั้น | เทคโนโลยี | หมายเหตุ v3 |
|---|---|---|
| Framework | Next.js 14 TS | คงเดิม · aggregate route ตั้ง maxDuration=60 |
| UI | shadcn/ui + Tailwind + next-themes + lucide-react | คงเดิม · ตารางทุกหน้า pagination |
| Charts | Recharts | dashboard/cockpit |
| Data | Prisma + PostgreSQL 16 | + StockLot / SupplierProduct / DeliveryTrip / ReplenishmentRule · − Ingredient/Recipe/Batch |
| Auth | NextAuth JWT + RBAC | session: outletId + region + scope · ตรวจ DB สดทุก request |
| Business | lib/ | + **lib/fefo.ts**, **lib/trip.ts**, **lib/replenish.ts** · คง lib/scope, pricing, promo, dispatch, stock, notify |
| Export/Import | exceljs | import เหลือ PRODUCT (+barcode/costPrice/packSize) |
| Deploy | Docker Compose | app + postgres (host 5433) คำสั่งเดียว + hot reload |

## 3. โครงสร้างโฟลเดอร์ (เปลี่ยนจาก v2)
```
src/
├─ app/(dashboard)/
│  ├─ receiving/       # รับเข้าสินค้าที่ DC (PO → lot)  [แทน production/]
│  ├─ trips/           # รอบส่ง/สายทาง (DC)
│  ├─ replenishment/   # กฎ min/max + คำแนะนำเติมสต๊อก + ร่าง SR
│  ├─ dispatch/        # DO + ตรวจรับ (คงเดิม + lot FEFO)
│  ├─ stock/           # สต๊อก + แท็บราย lot + ใกล้หมดอายุ
│  ├─ (pos, wholesale, purchase, stock-requests, waste, expenses,
│  │   reports, notifications, settings, master, outlets)
│  └─ [ตัด] production/ · recipes · ingredients
├─ app/api/v1/
│  ├─ purchase-orders/[id]/receive   # รับเข้าเป็น lot
│  ├─ trips/ trips/[id]/depart trips/[id]/complete
│  ├─ replenishment/rules replenishment/suggest replenishment/generate
│  ├─ products/lookup                # scan barcode
│  ├─ stock/lots                     # ดูราย lot (scope)
│  └─ [ตัด] ingredients* production-batches* products/[id]/recipe forecast/production
├─ lib/
│  ├─ fefo.ts        # เลือก lot หมดอายุก่อน + ตรวจหมดอายุ + conditional deduct
│  ├─ trip.ts        # ออกรอบ = ส่ง DO ทั้งรอบ · จบรอบเมื่อครบ
│  ├─ replenish.ts   # คำนวณ max − onHand − inbound → ร่าง SR(AUTO)
│  ├─ dispatch.ts    # ปรับ: ส่งตาม lotAllocations · รับเข้า lot เดิม
│  └─ scope.ts pricing.ts promo.ts stock.ts notify.ts (คงเดิม)
```

## 4. Data flow หลัก (v3)
- **จัดซื้อ**: POST /purchase-orders (DC, สินค้าสำเร็จ) → approve → POST /purchase-orders/:id/receive {items:[{itemId, lotCode, expiryDate, qtyReceived}]} → tx: สร้าง StockLot + Stock.qty เพิ่ม + Movement IN
- **เติมสต๊อก**: GET /replenishment/suggest (คำนวณจากกฎ min/max + ยอดขายเฉลี่ย) → POST /replenishment/generate → สร้าง SR(source=AUTO, PENDING) เฉพาะรายการที่แนะนำ > 0 และไม่มี SR ค้างซ้ำ
- **ขอสินค้า**: POST /stock-requests (MANUAL) → POST /stock-requests/:id/convert (DC → DO DRAFT + qtyApproved)
- **รอบส่ง**: POST /trips (PLANNED, ผูก DO) → POST /trips/:id/depart → วนส่ง DO(DRAFT) ทีละใบใน tx ของตัวเอง (FEFO) → ใบใดส่งไม่สำเร็จ ทั้ง trip ไม่ออก (ตรวจสต๊อกทุกใบก่อนแบบ pre-check) → POST /trips/:id/complete เมื่อทุกใบ RECEIVED
- **ส่ง/รับ DO**: PATCH /dispatch/:id/dispatch → lib/fefo เลือก lot → DC TRANSFER_OUT + lotAllocations · POST /dispatch/:id/receive → สาขาได้ lot เดิม + variance → WASTE(DC)
- **ขาย**: POST /sales → pricing+promo → lib/fefo ตัด lot (บล็อกหมดอายุ) → บันทึก allocation ลง SaleOrderItem (meta) เพื่อ VOID คืนถูก lot
- **Forecast**: GET /forecast/purchase (DC: ยอดขายเฉลี่ย × (leadDays + reviewDays) + safety − onHand − PO ค้าง) · GET /forecast/replenishment (สาขา)

## 5. Business logic กลาง
- **FEFO**: `lots WHERE outletId, productId, qty>0, expiryDate>today ORDER BY expiryDate ASC, receivedAt ASC` → หักทีละ lot จนครบ · ไม่พอ = INSUFFICIENT_STOCK · มีแต่ lot หมดอายุ = LOT_EXPIRED
- **กัน race**: หักสต๊อกใช้ `updateMany({ where:{ id: lotId, qty:{ gte: need } }, data:{ qty:{ decrement: need } } })` ใน tx · count=0 → throw ทั้ง tx rollback
- **invariant**: ทุก tx ที่แตะ StockLot ต้องอัปเดต Stock (ยอดรวม) ให้ตรงกัน · มีสคริปต์ตรวจ integrity ใน System Console
- **inbound** (สำหรับ replenishment): Σ SR(PENDING).qty + DO(DRAFT/DISPATCHED).qty ของสาขานั้น×สินค้า
- **pricing/promo**: คง v2 — retail/wholesale + BUY_X_GET_Y / PERCENT_OFF / SET_PRICE
- **variance**: qtyReceived < qtyDispatched → ส่วนต่าง WASTE ที่ DC (อ้าง lot ที่ส่ง)
- **COGS**: ใช้ unitCost ของ lot ที่จ่ายออกจริง (ไม่ใช่ costPrice ปัจจุบัน) → รายงานกำไรแม่นตามล็อต

## 6. Auth & RBAC
- session: `outletId` + `region` + `scopeOutlets` (null = ทั้งเครือข่าย) · DC_STAFF = DC · STORE_MANAGER/CASHIER = ร้านตน · NETWORK_MANAGER = ตาม region
- `requirePerm(key)` + `scopeFilter(user)` ทุก endpoint · ไม่รับ outletId จาก client ถ้า role ล็อกสาขา
- permission key ใหม่: `trip.read/write`, `replenishment.read/write`, `lot.read` · ตัด `production.*`, `recipe.*`, `ingredient.*`

## 7. Env / Docker
```
DATABASE_URL=postgresql://donut:donut@postgres:5432/donutops
NEXTAUTH_SECRET=...
NEXTAUTH_URL=http://localhost:3000
```
Compose 3 services:
- **app** (3000) + **postgres** (host 5433) · entrypoint: wait-db.js → prisma db push → seed → start
- **pgAdmin4** (host 5050, `dpage/pgadmin4:8`, desktop mode ไม่ต้อง login) — pre-register server "DonutOps Postgres" ผ่าน `docker/pgadmin-servers.json` (host=postgres, user=donut, รหัส donut ตอน connect ครั้งแรก) · volume `donutops_pgadmin`

## 7.1 API Docs (Swagger)
- สเปก OpenAPI 3.0 เขียนมือที่ `src/lib/openapi.ts` → เสิร์ฟ `GET /api/v1/openapi` (ต้อง login)
- หน้า UI: `/api-docs` ใช้ `swagger-ui-dist` (bundle ในโปรเจกต์ ไม่พึ่ง CDN) · เมนู "API Docs (Swagger)" เฉพาะ HQ_ADMIN
- ครอบคลุมทุก endpoint v3 + schema หลัก (Product/StockLot/LotAllocation/PoReceiveItem/ReplenishmentRule) + error codes

## 8. แผน migrate v2 → v3
- เป็น **schema ใหม่ + reseed** (ข้อมูล v2 เป็น seed จำลอง ไม่มีข้อมูล production ต้องรักษา)
- local: `docker compose down -v` กัน volume drift → up ใหม่
- ลำดับ: ตัด model การผลิต → เปลี่ยน PO item เป็น product → เพิ่ม StockLot/Trip/Rule/SupplierProduct → ปรับ lib → ปรับ API/UI → seed ใหม่
- seed v3: DC 1 (อุดรธานี) + สาขา 4 (2 จังหวัด) + ซัพพลายเออร์ 5 + สินค้า ~60 SKU 5 หมวด (โดนัท OEM/เบเกอรี่/ขนม/เครื่องดื่มบรรจุขวด/ของใช้) + PO รับเข้าหลาย lot (อายุต่างกันให้เห็น FEFO) + ยอดขาย 60 วัน + SR ค้าง + trip ประจำสาย + กฎ min/max บางสาขา
- เอกสาร/README sync พร้อมโค้ด (spec drift = งานไม่เสร็จ)