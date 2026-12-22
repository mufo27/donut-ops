# 01 — BRD / SRS (v3)
## โปรเจกต์: DonutOps v3 — ระบบศูนย์กระจายสินค้าและเครือข่ายสาขา (DC Model แบบ 7-11)

> ปรับจาก v2 (ศูนย์ผลิต–กระจาย–ขาย) → v3 **ศูนย์กระจายสินค้า (Distribution Center)** ซื้อสินค้าสำเร็จรูปจากซัพพลายเออร์หลายราย กระจายให้สาขาขายปลีก/ส่ง — ไม่มีสายการผลิตในระบบ
> ตำแหน่งเป้าหมาย: **เจ้าหน้าที่พัฒนาระบบงานและบริหารจัดการข้อมูล**
> เป้าหมายคุณภาพ: **production-grade** — validation เข้มงวด, transaction ทุกการเปลี่ยนสต๊อก, audit ครบ, scope บังคับที่ backend ทุก endpoint

---

## 1. Business Requirement (BRD)

### 1.1 โมเดลธุรกิจ v3 (DC แบบ 7-11)
Daily Donuts ปรับเครือข่ายเป็นโมเดลกระจายสินค้า:
- **ศูนย์กระจายสินค้า (DC) 1 แห่ง** ที่อุดรธานี — ไม่ผลิตเอง รับสินค้าสำเร็จรูปจากซัพพลายเออร์ (โรงงานโดนัท OEM, เบเกอรี่, ขนมขบเคี้ยว, เครื่องดื่มบรรจุขวด, ของใช้ประจำวัน)
- **สาขา 4 แห่งใน 2 จังหวัด** (อุดรธานี/ขอนแก่น จังหวัดละ 2) รูปแบบ KIOSK / SHOP / EXTRA — รับสินค้าจาก DC ไปขาย
- **Supply chain**: Supplier → PO → DC รับเข้าเป็น **lot (เลขล็อต + วันหมดอายุ)** → สาขาขอสินค้า (SR) หรือระบบเสนอเติมอัตโนมัติ → DC หยิบสินค้าแบบ **FEFO** (หมดอายุก่อนออกก่อน) → จัดส่งตาม **รอบส่ง (Delivery Trip)** → สาขาตรวจรับ → ขายปลีก/ส่ง
- **2 ช่องทางรายได้คงเดิม**: ขายปลีกหน้าร้าน (POS + โปรโมชั่น) และขายส่ง/B2B (ราคาส่ง + ลูกค้า)
- **Pain point หลัก**: สินค้าหมดอายุคาคลัง/คาสาขา, สาขาขาดสินค้าขาย, ส่งของไม่มีหลักฐานตรวจรับ

### 1.2 ปัญหาที่ต้องแก้
- DC ไม่รู้ว่าควรสั่งสินค้าตัวไหน เท่าไร จากซัพพลายเออร์รายใด → ของขาด/ของเกิน
- ไม่คุมล็อต/วันหมดอายุ → ขายของหมดอายุ เสียแบรนด์ + ขาดทุน
- สาขาขอสินค้าจากความรู้สึก → บางตัวค้างจนหมดอายุ บางตัวขาดขาย
- จัดส่งไม่มีรอบ/สายทาง → ต้นทุนขนส่งสูง ตรวจรับไม่ตรง
- ข้อมูลกระจัดกระจาย HQ–DC–สาขา ไม่มีภาพรวมเครือข่าย

### 1.3 วัตถุประสงค์
1. ระบบหลังบ้านกลางของเครือข่าย: master (franchisee/outlet/สินค้า/ซัพพลายเออร์/ราคาซื้อ)
2. Flow ครบ: **จัดซื้อ → รับเข้า DC เป็น lot → ขอ/เติมสินค้า → หยิบ FEFO → รอบส่ง → ตรวจรับ → ขาย**
3. คุม **lot + วันหมดอายุ + FEFO** ทั้ง DC และสาขา (บล็อกขายของหมดอายุ)
4. **Auto-replenishment**: กฎ min/max ต่อสาขา×สินค้า → ระบบร่างใบขอสินค้า (SR) อัตโนมัติจากยอดขายเฉลี่ย + สต๊อกคงเหลือ + ของที่กำลังมา
5. Dashboard แยกบทบาท + พยากรณ์จัดซื้อ/เติมสต๊อก + แจ้งเตือน + รายงาน export

### 1.4 ขอบเขต
**In scope (v3):** Franchisee/Outlet master, สินค้า (barcode/ราคาทุน/ปลีก/ส่ง/หน่วยแพ็ค), ซัพพลายเออร์ + ราคาซื้อต่อสินค้า, จัดซื้อ PO (สินค้าสำเร็จ) + รับเข้าเป็น lot, สต๊อกแยก outlet เป็น lot + FEFO, StockRequest (มือ + อัตโนมัติ), กฎเติมสต๊อก min/max, Dispatch + Delivery Trip, POS + Promotion, ขายส่ง + Customer, Waste/Expense, Forecast (จัดซื้อ/เติมสต๊อก), Reports + HQ network + รายงานใกล้หมดอายุ, Export/Import Excel (สินค้า), RBAC 7 บทบาท + scope, Notification, Audit
**Out of scope (เฟสถัดไป):** คืนสินค้าสาขา→DC, stock count (นับสต๊อกจริง), บัญชี GL/ภาษี, royalty, payroll, payment gateway จริง, GPS/route optimization, mobile native
**ตัดออกจาก v2:** วัตถุดิบ (Ingredient), สูตร BOM (RecipeItem), การผลิต (ProductionBatch/BatchMaterial), ItemType.INGREDIENT, MovementType.PRODUCE_IN, forecast การผลิต, import วัตถุดิบ/สูตร

### 1.5 ผู้มีส่วนได้เสีย
HQ (เจ้าของแบรนด์) · ผู้บริหาร (read-only) · ผู้จัดการเขต · เจ้าหน้าที่ DC (รับเข้า/หยิบ/จัดส่ง) · แฟรนไชส์ซี · ผู้จัดการร้าน (1 คน/ร้าน) · พนักงานขาย · บัญชี · ลูกค้าขายส่ง

### 1.6 เกณฑ์ความสำเร็จ (Acceptance / KPI)
- สร้าง PO สินค้าสำเร็จ → อนุมัติ → รับเข้า DC เป็น lot (เลขล็อต+วันหมดอายุ) → สต๊อก DC เพิ่มถูกต้องใน transaction เดียว
- จ่ายสินค้าออก (ส่ง/ขาย/waste) ระบบเลือก lot แบบ FEFO อัตโนมัติ และ **ปฏิเสธขาย lot ที่หมดอายุแล้ว**
- สาขากดขอสินค้า หรือระบบร่าง SR ให้จากกฎ min/max → DC อนุมัติเป็น DO → ผูกเข้ารอบส่ง → ออกรอบ (สต๊อก DC ออกตาม lot) → สาขาตรวจรับ (สต๊อกร้านเข้าเป็น lot เดิม อายุคงเดิม)
- ตรวจรับไม่ครบ → variance บันทึกเป็น waste ของ DC พร้อมผู้รับผิดชอบ
- POS ใช้ราคาปลีก + โปร "ซื้อ 10 แถม 1" ถูกต้อง / ขายส่งใช้ราคาส่ง + ลูกค้า
- Forecast แนะนำ "DC ควรสั่งสินค้าอะไร เท่าไร จากรายใด" จากยอดขาย + lead time ซัพพลายเออร์
- ทุกการเปลี่ยนสถานะ/สต๊อกมี audit + ผู้ทำรายการ · ทุกตารางมี pagination
- รันทั้งระบบด้วย `docker compose up` คำสั่งเดียว

---

## 2. Software Requirement (SRS)

### 2.1 โมดูลหลัก (map กับ JD 9 ข้อ)
| # | JD | โมดูลใน DonutOps v3 |
|---|---|---|
| 1 | วิเคราะห์ process แต่ละแผนก | workflow DC จริง: จัดซื้อ → รับเข้า lot → เติม/ขอสินค้า → หยิบ FEFO → รอบส่ง → สาขาขาย → รายงาน HQ |
| 2 | ออกแบบระบบ ลดขั้นตอน | auto-replenishment ร่าง SR, FEFO อัตโนมัติ, barcode scan, import Excel |
| 3 | จัดการฐานข้อมูล | Prisma + PostgreSQL, lot-level stock, transaction + row lock, audit |
| 4 | วิเคราะห์ข้อมูล + รายงาน | รายงานขาย/waste/ใกล้หมดอายุ/ซื้อตามซัพพลายเออร์ + forecast + export |
| 5 | Dashboard แต่ละแผนก | แยกบทบาท + HQ network + Executive Cockpit + แจ้งเตือน proactive |
| 6 | เครื่องมือสนับสนุนงาน | POS+promo, ราคาส่ง, lot/expiry alert, ต้นทุน/ชิ้น, forecast จัดซื้อ |
| 7 | ประสานงาน/แก้ปัญหา | สถานะ PO/SR/DO/Trip + ตรวจรับ + อนุมัติ |
| 8 | คู่มือ/เอกสาร | README + เอกสาร SDLC ชุดนี้ (ไม่มีหน้า Help ในแอป) |
| 9 | ติดตาม/ประเมินผล | audit log + KPI เครือข่าย + backlog |

### 2.2 บทบาท & สิทธิ์ (RBAC v3 — 7 บทบาทเท่าเดิม เปลี่ยน 1)
- **HQ_ADMIN** (คนเดียว) — ตั้งค่าระบบ, จัดการ master/ผู้ใช้, เห็นทั้งเครือข่าย, System Console
- **EXECUTIVE** — cockpit ภาพรวม + drill รายสาขา (อ่านอย่างเดียว)
- **NETWORK_MANAGER** — ดู dashboard/อนุมัติ PO ตาม region, ติดตาม SR/DO/Trip ในโซน
- **DC_STAFF** (เดิม HUB_PRODUCTION) — จัดซื้อ, รับเข้า lot, อนุมัติ SR→DO, หยิบ FEFO, จัดการรอบส่ง, ส่งสินค้า
- **STORE_MANAGER** — ร้านที่ตนประจำ (1 คน/ร้าน): ขอสินค้า, ตั้งกฎ min/max ร้านตัวเอง, ตรวจรับ, ขายปลีก+ส่ง, waste, รายงานร้าน
- **CASHIER** — POS + ตรวจรับ ล็อก 1 สาขา
- **ACCOUNTANT** — รายงานต้นทุน/กำไร/ค่าใช้จ่ายทั้งเครือข่าย + บันทึกรายจ่าย

(Permission matrix เต็ม → ไฟล์ 02)

### 2.3 Functional Requirements (สรุป)
- **FR-OUTLET**: franchisee, outlet (type=KIOSK|SHOP|EXTRA|DISTRIBUTION_CENTER, hubId=DC ที่สังกัด), จังหวัด/region
- **FR-MASTER**: หน่วย, หมวดหมู่, ซัพพลายเออร์ + **ราคาซื้อต่อสินค้า (SupplierProduct)**, สินค้า (sku, **barcode**, **costPrice**, retailPrice, wholesalePrice, **packSize**, shelfLifeDays) + import Excel
- **FR-PURCHASE**: PO สินค้าสำเร็จ (เฉพาะ DC) → อนุมัติ → **รับเข้าเป็น lot** (ระบุ lotCode + expiryDate ต่อรายการ) → Stock IN
- **FR-LOT**: สต๊อกเป็น lot ต่อ outlet×สินค้า, invariant `Stock.qty = Σ StockLot.qty`, จ่ายออกแบบ FEFO, บล็อกจ่าย lot หมดอายุ, alert ใกล้หมดอายุ
- **FR-STOCK**: สต๊อกแยก outlet + movement (IN/OUT/ADJUST/WASTE/TRANSFER_OUT/TRANSFER_IN) อ้างอิง lotId, adjust ต้องระบุ lot
- **FR-STOCKREQ**: สาขาสร้าง SR (source=MANUAL) หรือระบบร่างให้ (source=AUTO) → DC อนุมัติเป็น DO / ปฏิเสธ
- **FR-REPLENISH**: กฎ min/max ต่อสาขา×สินค้า → คำแนะนำเติม = max − คงเหลือ − ของกำลังมา → สร้าง SR(AUTO) ได้ในคลิกเดียว
- **FR-DISPATCH**: DO (DC→สาขา) → หยิบ FEFO → ส่ง (DC OUT ตาม lot) → สาขาตรวจรับ (IN lot เดิม) + variance
- **FR-TRIP**: รอบส่ง (1 เที่ยว = หลาย DO ตามสายทาง) → ออกรอบ = ส่ง DO ทั้งรอบใน transaction ต่อใบ → จบรอบเมื่อทุกใบ RECEIVED
- **FR-SALE**: POS ราคาปลีก + promo / ขายส่งราคาส่ง + Customer → ตัดสต๊อก FEFO + บล็อกของหมดอายุ
- **FR-WASTE / FR-EXPENSE**: บันทึกสินค้าเสีย (ระบุ lot) + ค่าใช้จ่ายราย outlet
- **FR-FORECAST**: แนะนำจัดซื้อ DC (ยอดขายเฉลี่ย × lead time + safety stock − คงเหลือ − PO ค้าง) และแนะนำเติมสต๊อกสาขา
- **FR-REPORT**: summary/network/sales-trend/purchase-by-supplier/expiring + export Excel
- **FR-NOTIFY**: low stock / expiring / SR-DO-PO ค้าง / แนะนำเติมสต๊อก
- **FR-AUTH**: login, RBAC, scope บังคับ backend, audit ทุก mutation

### 2.4 Non-Functional Requirements (production-grade)
- data integrity: ทุกการเปลี่ยนสต๊อก/สถานะอยู่ใน `$transaction` + กัน race ด้วย conditional update (`updateMany` ตรวจ qty พอ) · ห้ามสต๊อกติดลบ · ห้ามข้ามสถานะ (state machine) · receive/dispatch ซ้ำต้อง idempotent (ปฏิเสธ 409)
- validation: Zod ทุก body · เลขล็อต/วันหมดอายุบังคับตอนรับเข้า · expiryDate ต้องเป็นอนาคต · qty > 0 · barcode ไม่ซ้ำ
- security: hash password, session ตรวจ DB สด, `requirePerm` + `scopeFilter` ทุก endpoint, ไม่เชื่อ outletId จาก client
- audit: ทุก mutation บันทึก userId + entity + meta (ก่อน/หลัง) · เอกสารทุกใบระบุผู้สร้าง/อนุมัติ/ส่ง/รับ
- usability: shadcn/ui + Tailwind clean minimal mono, Light/Dark, Lucide (ไม่มีอิโมจิ), ตารางทุกหน้ามี pagination, label บทบาทภาษาไทย, ข้อความ UI ภาษาไทยล้วน
- performance: dashboard < 2s ที่ ~50 outlets × 90 วัน · aggregate route ตั้ง maxDuration=60
- deploy: Docker Compose (app + postgres 5433) คำสั่งเดียว + hot reload

---

## 3. Assumptions / Notes
- single-tenant ของเจ้าของแบรนด์ Daily Donuts บริหารเครือข่ายสาขา (สินค้าหลายหมวดจากซัพพลายเออร์ภายนอก ไม่มีผลิตเอง)
- โดนัทแบรนด์ตัวเองเป็นสินค้า OEM ซื้อจากโรงงาน (เล่าเรื่องธุรกิจต่อเนื่องจาก v2 ได้โดยไม่มีสายการผลิตในระบบ)
- seed จำลอง: DC 1 + สาขา 4 + ซัพพลายเออร์ 5 + สินค้า ~60 SKU 5 หมวด + ยอดขาย/ส่งย้อนหลัง 60 วัน + lot หลายอายุ
- งานทำบน branch `v3-dc` · main/live (Vercel+Neon) ไม่แตะจนกว่าผู้ใช้สั่ง deploy