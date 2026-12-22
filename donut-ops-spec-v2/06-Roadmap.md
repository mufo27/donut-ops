# 06 — Roadmap / Milestones (v2)

> redesign จาก v1 (ร้านเดี่ยว) → v2 (เครือข่ายแฟรนไชส์ ผลิตกลาง–กระจาย–ขายปลีก/ส่ง)
> วิธีทำ: ปรับ schema + เพิ่มโมดูลใหม่ + reseed (portfolio ไม่ต้อง migrate ข้อมูลจริง)

## M0 — Redesign Foundation
- Prisma schema v2: Outlet(type=KIOSK|SHOP|EXTRA|PRODUCTION_HUB / hubId / franchiseeId / region) + Franchisee + Customer + **StockRequest(+Item)** + DispatchOrder(+Item) + Promotion + MovementType TRANSFER_OUT/IN + Product retailPrice/wholesalePrice
- session เพิ่ม outletId + region + scope · lib/scope, lib/pricing, lib/promo, lib/dispatch
- rename route/หน้าจาก branch → outlet + เพิ่ม outlet scope
- OK: `docker compose up` → login → เลือก outlet ได้ → dashboard เปล่าตาม role

## M1 — Franchise / Outlet / Master
- CRUD franchisee + outlet (type, province, hubId) + master เดิม (units/categories/suppliers/ingredients/products 2 ราคา)
- Recipe/BOM + Promotion CRUD + preview
- Import Excel (outlets/ingredients/products)
- OK: ตั้งค่าเครือข่าย (1 hub + หลาย outlet) + สินค้า + สูตร + promo ได้

## M2 — Stock + Purchase + Dispatch
- Stock แยก outlet + movement (รวม TRANSFER) + adjust + alert + expiring
- PO ที่ hub → อนุมัติ → รับของ
- **Dispatch: สร้าง DO → ส่ง (hub OUT) → ตรวจรับ (outlet IN) + variance→waste**
- **StockRequest: ร้านสร้างใบขอ → hub แปลงเป็น DO(DRAFT)/ปฏิเสธ → ต่อ flow ส่งสินค้า**
- OK: ลูป ผลิตกลาง→กระจาย ครบ (ร้านสั่งเองได้) + trace

## M3 — Production (hub) + POS + Wholesale + Waste/Expense
- ผลิต batch ที่ hub (หักวัตถุดิบ + เพิ่มสินค้า hub)
- **POS ขายปลีก + promo engine (ซื้อ X แถม Y / set / %)** + ตัดสต๊อก outlet
- **ขายส่ง (Wholesale) + Customer + ราคาส่ง**
- Waste/Expense แยก outlet
- OK: ปิดลูป ซื้อ→ผลิต→ส่ง→ขาย(ปลีก/ส่ง)→สินค้า

## M4 — Forecast (hub demand) + Reports + HQ Network
- forecast = ดีมานด์รวม (pending DO + sales + wholesale) → แนะนำผลิตที่ hub + สั่งวัตถุดิบ
- รายงาน + **HQ network view** (ราย outlet + retail/wholesale split + waste เทียบ)
- Export xlsx (เพิ่มชีท network + wholesale)
- OK: ผู้บริหารเห็นทั้งเครือข่าย + วางแผนผลิตได้

## M5 — Polish สำหรับสัมภาษณ์
- RBAC ครบ **7 บทบาท** (HQ_ADMIN · EXECUTIVE · NETWORK_MANAGER · HUB_PRODUCTION · STORE_MANAGER · CASHIER · ACCOUNTANT) + data scope (region/ร้าน) + audit + System Console แอดมิน + Executive Cockpit + หน้าคู่มือ (อัปเดตเป็น flow เครือข่าย)
- บังคับ single HQ_ADMIN + STORE_MANAGER 1 คน/ร้าน
- UI: shadcn/ui clean minimal + Light/Dark + ไอคอน Lucide (ไม่มีอิโมจิ)
- seed เล่าเรื่อง: **hub เดียวที่อุดรธานี (ระดับเครือข่าย) + 2 จังหวัด (อุดร/ขอนแก่น) จังหวัดละ 2 สาขา** + ตัวแทนขายส่ง, สาขา waste สูง (ส่งเกิน), คำขอสินค้าค้าง, peak hour, ของใกล้หมดอายุ, ยอดขาย 60 วันเทรนด์โต
- OK: พร้อม demo + สคริปต์

## ลำดับโชว์สัมภาษณ์ (storyline v2)
1. login role **NETWORK_MANAGER** → **เครือข่าย (HQ view)**: ยอดรวมเครือข่าย + สาขา waste สูง/สั่งไม่พอ
2. ไป **พยากรณ์** → hub ควรผลิตเท่าไรพรุ่งนี้ (จากดีมานด์รวม)
3. **ร้านสร้างใบขอสินค้า** → สลับ **ศูนย์ผลิตแปลงเป็น DO → ผลิต batch → ส่ง** → สลับ **ร้านตรวจรับ** (มี variance → บันทึกสินค้า)
4. **POS ขายปลีก** → โชว์ promo "ซื้อ 10 แถม 1" คำนวณเอง + สต๊อกหัก
5. **ขายส่ง (Wholesale)** → ลูกค้าตัวแทน + ราคาส่ง
6. **ข้อมูลหลัก → Import Excel** (migrate) · **รายงาน → Export**
7. **คู่มือ** → ยืนยันทำเอกสาร

## Demo Script (~6 นาที)
| เวลา | ทำ | ประโยค |
|---|---|---|
| 0:00–0:45 | HQ network view | "นี่คือระบบกลางของเครือข่ายแฟรนไชส์ เห็นทุกสาขา waste/สต๊อกเสี่ยงขาด" |
| 0:45–1:30 | Forecast ที่ hub | "ระบบรวมดีมานด์จากสาขาที่ขอส่ง + ยอดขาย แนะนำว่าพรุ่งนี้ควรผลิตเท่าไร ลดของค้าง" |
| 1:30–2:45 | ผลิต batch → สร้าง DO → สลับสาขาตรวจรับ | "ผลิตที่ศูนย์ผลิตกลาง แล้วส่งให้สาขา มีตรวจรับ + จับสินค้าระหว่างขนส่ง" |
| 2:45–3:45 | POS + promo | "ขายปลีกหน้าร้าน ระบบคำนวณโปรซื้อ 10 แถม 1 อัตโนมัติ ตัดสต๊อกทันที" |
| 3:45–4:30 | Wholesale | "รองรับขายส่งให้ตัวแทน/งานเลี้ยง ใช้ราคาส่งคนละเรต" |
| 4:30–5:15 | Import Excel + Export | "ย้ายข้อมูลเดิมเข้าระบบ + ส่งรายงานให้บัญชีทั้ง Excel" |
| 5:15–6:00 | คู่มือ + RBAC | "สิทธิ์แยกตามบทบาท/สาขา มีคู่มือส่งต่อทีม" |

## ประมาณงาน
- M0–M1: schema + master เครือข่าย (วางรากฐานใหม่)
- M2–M3: โลจิก dispatch + wholesale + promo (หนักสุด/ต่างจาก v1 มากสุด)
- M4–M5: forecast + HQ report + polish (จุดประทับใจ)

> gate: อนุมัติเอกสาร v2 (01–06) แล้วเริ่ม M0 (แก้โค้ดจริง)
