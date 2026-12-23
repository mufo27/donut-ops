# 06 — Roadmap / Milestones (v3)

> v2 (ศูนย์ผลิต) → v3 (**ศูนย์กระจายสินค้าแบบ 7-11** — ไม่มีสายการผลิต) บน branch `v3-dc`
> วิธีทำ: schema ใหม่ + reseed · คุณภาพ production-grade · main/live ไม่แตะจนกว่าผู้ใช้สั่ง

## M0 — Foundation: ตัดการผลิต + schema v3

- ตัด Ingredient/RecipeItem/ProductionBatch/BatchMaterial/ItemType/PRODUCE_IN + API/หน้าที่เกี่ยว
- OutletType.DISTRIBUTION_CENTER · Role HUB_PRODUCTION → DC_STAFF + permission keys (trip/replenishment/lot)
- Product + barcode/costPrice/packSize/shelfLifeDays · SupplierProduct · StockLot · ReplenishmentRule · DeliveryTrip · SR.source
- lib/fefo + ปรับ lib/stock, dispatch, scope
- **pgAdmin4 ใน Compose (5050) + Swagger UI ที่ /api-docs (สเปก /api/v1/openapi)**
- OK: `docker compose down -v && docker compose up` → login ได้ → dashboard ตาม role (ไม่มีเมนูผลิต)

## M1 — Master + จัดซื้อสินค้าสำเร็จ + รับเข้า lot

- CRUD สินค้า (barcode/ราคาทุน/แพ็ค) + ซัพพลายเออร์ + ราคาซื้อต่อสินค้า + import PRODUCT
- PO สินค้าสำเร็จ → อนุมัติ → **รับเข้าเป็น lot** (validate lotCode/expiry) → Stock DC
- หน้ารับเข้าสินค้า + สต๊อกแท็บราย lot
- OK: ลูปซื้อ→รับเข้า lot ครบ + audit

## M2 — FEFO + Dispatch + ตรวจรับ lot เดิม

- lib/fefo: จ่ายออกแบบหมดอายุก่อน + บล็อก lot หมดอายุ + conditional update กัน race
- DO: พรีวิว FEFO → ส่ง (TRANSFER_OUT ตาม lot + allocations) → ตรวจรับ (lot เดิมเข้าร้าน + variance → WASTE DC)
- ขาย/VOID/waste/adjust ใช้ lot ทั้งหมด · invariant Stock = Σ lot
- OK: ลูป DC→สาขา ครบระดับ lot + เทสต์ race/ติดลบ/หมดอายุผ่าน

## M3 — Delivery Trip + Auto-replenishment

- Trip CRUD + ผูก DO + depart (pre-check + ส่งทั้งรอบ) + complete
- กฎ min/max + suggest (onHand/inbound/avgSales) + generate SR(AUTO) + badge ที่มาจาก SR
- OK: รอบส่งครบ + ระบบร่างใบขอเองได้ไม่ซ้ำของค้าง

## M4 — POS/ขายส่งบน lot + Forecast + Reports

- POS + barcode lookup + promo (คง v2) ตัด FEFO · ขายส่ง likewise
- forecast/purchase (leadDays + safety) + forecast/replenishment
- reports: network + expiring (ใหม่) + purchase-by-supplier + export (ชีท lots-expiring)
- OK: ปิดลูป ซื้อ→รับ→ขอ/เติม→รอบส่ง→ขาย→รายงาน

## M5 — Polish + Seed + QA (production-grade)

- seed เล่าเรื่อง: DC 1 + สาขา 4 (2 จังหวัด) + ซัพพลายเออร์ 5 + ~60 SKU 5 หมวด + lot หลายอายุ (ให้เห็น FEFO ชัด) + ยอดขาย 60 วัน + SR ค้าง + trip ประจำสาย + กฎ min/max + สาขาของใกล้หมดอายุเยอะ
- System Console: integrity check (Stock=Σ lot, lot ติดลบ, DO ค้าง)
- RBAC ครบ 7 บทบาท + scope ทดสอบข้ามสาขาแล้วต้อง 403 · audit ครบ · pagination ทุกตาราง
- QA ภาษาไทย: สแกน CJK/อักขระแปลก/อิโมจิ ทุกไฟล์ที่แก้ · README + เอกสาร sync
- เทสต์: `npm run build` (type-check) + E2E smoke script (Node fetch) ครอบ flow หลัก + เคสลบ (สต๊อกไม่พอ/หมดอายุ/ข้ามสถานะ/scope) → reseed pristine + ลบไฟล์เทสต์ชั่วคราว
- OK: เทสต์ผ่านหมด → push branch `v3-dc` (ไม่ deploy)

## Test matrix (E2E smoke — ต้องผ่านก่อน push)

| #   | เคส                                        | คาดหวัง                                     |
| --- | ------------------------------------------ | ------------------------------------------- |
| 1   | login ทุกบทบาท (7)                         | 200 + session ถูก role/scope                |
| 2   | สร้าง PO → approve → receive เป็น lot      | Stock DC + lot ตรง · Movement IN            |
| 3   | receive ซ้ำ / expiry อดีต / lotCode ซ้ำ    | 409 / 422 / 409                             |
| 4   | SR MANUAL → convert → DO                   | CONVERTED + DO DRAFT · convert ซ้ำ 409      |
| 5   | dispatch FEFO                              | หยิบ lot เก่าสุดก่อน · allocations ถูก      |
| 6   | dispatch เกินสต๊อก / lot หมดอายุอย่างเดียว | 422 INSUFFICIENT_STOCK / LOT_EXPIRED        |
| 7   | receive บางส่วน                            | variance → WASTE(DC) · lot เข้าร้านอายุเดิม |
| 8   | trip depart (ของพอ/ไม่พอ)                  | ส่งทั้งรอบ / 422 ทั้งรอบไม่ออก              |
| 9   | replenishment suggest + generate           | suggestedQty ถูก · SR AUTO · ซ้ำไม่สร้าง    |
| 10  | POS + promo 10 แถม 1 + barcode             | total ถูก · ตัด FEFO                        |
| 11  | VOID ขาย                                   | คืน lot เดิม                                |
| 12  | scope: ร้าน A อ่านข้อมูลร้าน B             | 403 OUT_OF_SCOPE                            |
| 13  | export รายงาน (manager)                    | เฉพาะข้อมูลใน scope                         |
| 14  | invariant Stock = Σ lot ทุก tx             | ผ่านสคริปต์ตรวจ                             |

## ลำดับโชว์สัมภาษณ์ (storyline v3)

1. login **NETWORK_MANAGER** → ภาพรวมเครือข่าย: ยอดขาย + สาขาของใกล้หมดอายุ/ต่ำกว่า min
2. **DC รับเข้า PO เป็น lot** → โชว์เลขล็อต+วันหมดอายุเข้าคลัง
3. **เติมสต๊อก**: ระบบร่าง SR ให้สาขา (min/max + ยอดขาย) → DC อนุมัติเป็น DO
4. **รอบส่ง**: ผูก DO เข้ารอบ → ออกรอบ → ระบบหยิบ **FEFO** ให้ดู → สลับสาขาตรวจรับ (variance → waste)
5. **POS**: scan barcode + โปร 10 แถม 1 + ตัดสต๊อก lot เก่าสุด
6. **สต๊อกแท็บ lot** + รายงานใกล้หมดอายุ + Export
7. **Audit** → ทุกขั้นมีชื่อคนทำ

## Demo Script (~6 นาที)

| เวลา      | ทำ                          | ประโยค                                                                                    |
| --------- | --------------------------- | ----------------------------------------------------------------------------------------- |
| 0:00–0:45 | HQ network view             | "ระบบกลางเครือข่าย DC + 4 สาขา เห็นยอดขาย/ของใกล้หมดอายุ/ของขาดรายสาขา"                   |
| 0:45–1:30 | DC รับเข้า lot              | "ซื้อสินค้าสำเร็จจากซัพพลายเออร์ รับเข้าเป็นล็อต มีวันหมดอายุทุกชิ้น"                     |
| 1:30–2:30 | เติมสต๊อก AUTO → อนุมัติ DO | "ระบบคำนวณจากยอดขายจริงกับของกำลังมา ร่างใบขอให้อัตโนมัติ ลดของค้าง/ของขาด"               |
| 2:30–3:30 | รอบส่ง + FEFO + ตรวจรับ     | "ส่งเป็นรอบตามสายทาง ระบบหยิบของหมดอายุก่อนเสมอ สาขาตรวจรับจริง ส่วนต่างบันทึกเป็น waste" |
| 3:30–4:15 | POS + barcode + promo       | "ขายหน้าร้าน scan barcode โปรคำนวณเอง ตัดสต๊อกล็อตเก่าสุด บล็อกของหมดอายุ"                |
| 4:15–5:00 | รายงาน expiring + Export    | "เห็นมูลค่าของใกล้หมดอายุทั้งเครือข่ายก่อนเสียจริง ส่ง Excel ให้บัญชี"                    |
| 5:00–6:00 | Audit + RBAC                | "ทุกขั้นมีชื่อคนทำ เวลา ตรวจได้ สิทธิ์แยกบทบาท/สาขา บังคับที่เซิร์ฟเวอร์"                 |

> gate: **อนุมัติเอกสาร v3 (01–06) แล้วเริ่ม M0 (แก้โค้ดจริง)** · ห้าม deploy จนกว่าผู้ใช้สั่ง
