# 04 — API Contract (v3)

> Base `/api/v1` · ทุก endpoint ตรวจ auth + `requirePerm` + **scope บังคับ backend** · ตอบ `{ data }` หรือ `{ error:{ code,message } }`
> คง pattern v2: units, categories, suppliers, products, stock, stock/movements, stock/adjust, stock/expiring, waste, expenses, notifications*, users, roles, audit-logs, import*, reports/export, franchisees, outlets, customers, promotions, sales, stock-requests, dispatch
> **ตัดออก:** `/ingredients*`, `/production-batches*`, `/products/{id}/recipe`, `/forecast/production`, import INGREDIENT/RECIPE

## Products (ปรับ)
| Method | Path | หน้าที่ | Perm |
|---|---|---|---|
| GET/POST | /products | list + สร้าง (sku, barcode?, costPrice, retailPrice, wholesalePrice, packSize, shelfLifeDays) | master.* |
| GET/PUT/DELETE | /products/{id} | แก้ไข/ปิดใช้ | master.* |
| GET | /products/lookup?barcode= | ค้นหาด้วย barcode (POS/รับเข้า) | master.read |

- Validation: sku/barcode ไม่ซ้ำ · ราคา > 0 · packSize >= 1 · shelfLifeDays >= 1

## Suppliers + ราคาซื้อ (ใหม่)
| Method | Path | หน้าที่ | Perm |
|---|---|---|---|
| GET/POST | /suppliers | คงเดิม + active | master.* |
| GET/PUT | /suppliers/{id}/products | ราคาซื้อต่อสินค้า (unitCost, packSize?) | master.* |

## Purchase Orders (ปรับเป็นสินค้าสำเร็จ + รับเข้า lot)
| Method | Path | หน้าที่ |
|---|---|---|
| GET/POST | /purchase-orders | สร้าง PO ที่ DC {supplierId, items:[{productId, qty, unitCost}]} — unitCost default จาก SupplierProduct |
| POST | /purchase-orders/{id}/approve | DRAFT → APPROVED |
| POST | /purchase-orders/{id}/receive | **{items:[{itemId, lotCode, expiryDate, qtyReceived}]}** → สร้าง StockLot + Stock IN + Movement IN (tx เดียว) → RECEIVED |
| PATCH | /purchase-orders/{id}/cancel | ก่อน RECEIVED |

- Validation ตอน receive: lotCode ไม่ว่าง · expiryDate > วันนี้ · qtyReceived > 0 และ <= qty ที่สั่ง · lotCode ซ้ำใน outlet×สินค้า = 409
- รับซ้ำ (RECEIVED แล้ว) = 409 IDEMPOTENT_CONFLICT

## Stock / Lots (ปรับ)
| Method | Path | หน้าที่ |
|---|---|---|
| GET | /stock | ยอดรวมต่อ outlet×สินค้า (คงเดิม, ตัด itemType) |
| GET | /stock/lots?outletId=&productId= | ราย lot: lotCode, expiryDate, qty, unitCost, อายุคงเหลือ (scope) |
| GET | /stock/expiring?days= | lot ใกล้หมดอายุ (default 7 วัน) |
| POST | /stock/adjust | **{outletId, productId, lotId, delta, note}** — ปรับต้องระบุ lot · delta ทำให้ติดลบ = 422 |
| GET | /stock/movements | คงเดิม + lotId + filter lotCode |

## Replenishment (ใหม่)
| Method | Path | หน้าที่ | Perm |
|---|---|---|---|
| GET/POST | /replenishment/rules | กฎ min/max ต่อสาขา×สินค้า (STORE_MGR เฉพาะร้านตน) | replenishment.* |
| PUT/DELETE | /replenishment/rules/{id} | แก้/ลบกฎ (maxQty > minQty) | replenishment.* |
| GET | /replenishment/suggest?outletId= | คำแนะนำ: {productId, onHand, inbound, min, max, suggestedQty, avgDailySales} | replenishment.read |
| POST | /replenishment/generate | {outletId, items?:[{productId, qty}]} → สร้าง SR(source=AUTO, PENDING) · ข้ามรายการที่มี SR ค้างสินค้าเดียวกัน | replenishment.write |

- suggestedQty = max(0, maxQty − onHand − inbound) · ไม่สร้าง SR เปล่า (ทุกรายการ 0 → 422 NOTHING_TO_REPLENISH)

## Stock Request (ปรับ)
| Method | Path | หน้าที่ |
|---|---|---|
| GET | /stock-requests?status=&source= | list + filter MANUAL/AUTO (scope) |
| POST | /stock-requests | สาขาสร้าง (MANUAL) — คงเดิม |
| POST | /stock-requests/{id}/convert · /reject | DC อนุมัติเป็น DO(DRAFT) / ปฏิเสธ — คงเดิม |
| PATCH | /stock-requests/{id} | ยกเลิก (PENDING เท่านั้น) |

## Dispatch (ปรับ — FEFO + trip)
| Method | Path | หน้าที่ |
|---|---|---|
| GET/POST | /dispatch | สร้าง DO {fromHubId, toOutletId, tripId?, items:[{productId, qty}]} |
| PATCH | /dispatch/{id}/dispatch | ส่ง → **FEFO เลือก lot** → DC TRANSFER_OUT + lotAllocations · DO ใน trip ที่ DEPARTED แล้วส่งแยกไม่ได้ |
| POST | /dispatch/{id}/receive | {items:[{productId, qtyReceived}]} → สาขาได้ **lot เดิม** ตาม allocation (สัดส่วน) + variance → WASTE(DC) |
| PATCH | /dispatch/{id}/cancel | DRAFT เท่านั้น |

## Trips (ใหม่)
| Method | Path | หน้าที่ | Perm |
|---|---|---|---|
| GET/POST | /trips | list + สร้าง {dcId, routeName, scheduledDate, driverName?, dispatchIds?} → PLANNED | trip.* |
| GET | /trips/{id} | detail + DO ในรอบ + สถานะรายใบ | trip.read |
| PATCH | /trips/{id} | แก้/ผูก-ถอด DO (PLANNED เท่านั้น) | trip.write |
| POST | /trips/{id}/depart | pre-check สต๊อกทุกใบ → ส่ง DO(DRAFT) ทุกรอบ (tx ต่อใบ) → DEPARTED · ใบใดไม่พอ = 422 ทั้งรอบไม่ออก | trip.write |
| POST | /trips/{id}/complete | ทุกใบ RECEIVED/CANCELLED แล้ว → COMPLETED | trip.write |
| PATCH | /trips/{id}/cancel | PLANNED เท่านั้น (ถอด DO ออกก่อน) | trip.write |

## Sales (ปรับ — FEFO + บล็อกหมดอายุ)
| POST | /sales | คง body v2 · ตัดสต๊อกแบบ FEFO · ของหมดอายุไม่ถูกใช้ · ถ้าของพอเฉพาะ lot หมดอายุ = 422 LOT_EXPIRED |
| POST | /sales/{id}/void | คืนสต๊อกเข้า **lot เดิม** ตาม allocation ที่บันทึก |

## Forecast (ปรับ)
| GET | /forecast/purchase?dcId= | DC ควรสั่งอะไร เท่าไร จากรายใด: avgDailySales × (leadDays + 7) + safety − onHand − PO ค้าง |
| GET | /forecast/replenishment?outletId= | แนะนำเติมรายสาขา (ใช้กฎ min/max + moving avg) |
| POST | /forecast/generate | สร้าง ForecastLog |

## Reports (ปรับ)
| GET | /reports/summary · /network · /sales-trend · /purchase-by-supplier | คงเดิม (ตัด ingredient) · network เพิ่มคอลัมน์ lot ใกล้หมดอายุ |
| GET | /reports/expiring?days= | **ใหม่** — มูลค่าสินค้าใกล้หมดอายุ แยก DC/สาขา |
| POST | /reports/export | xlsx: summary, network, sales, purchases, lots-expiring, waste (scope บังคับเหมือน v2) |

## Request/Response ตัวอย่าง
`POST /api/v1/purchase-orders/po1/receive`
```json
// req
{ "items":[{"itemId":"pi1","lotCode":"LOT-6812-A","expiryDate":"2027-01-05","qtyReceived":120}] }
// res
{ "data": { "status":"RECEIVED","lotsCreated":1,"stockIn":true } }
```

`PATCH /api/v1/dispatch/d1/dispatch` → FEFO
```json
{ "data": { "status":"DISPATCHED",
  "allocations":[{"productId":"p1","lots":[{"lotCode":"LOT-6811-B","qty":30},{"lotCode":"LOT-6812-A","qty":20}]}] } }
```

`GET /api/v1/replenishment/suggest?outletId=out_k1`
```json
{ "data":[{"productId":"p1","name":"โดนัทช็อกโกแลต","onHand":12,"inbound":20,
  "min":30,"max":80,"avgDailySales":18,"suggestedQty":48}] }
```

`POST /api/v1/trips/t1/depart`
```json
{ "data": { "status":"DEPARTED","dispatched":3,"failed":0 } }
```

## Conventions
- Zod ทุก POST/PUT/PATCH · error code: VALIDATION / UNAUTHORIZED / FORBIDDEN / NOT_FOUND / OUT_OF_SCOPE / INSUFFICIENT_STOCK / **LOT_EXPIRED** / **IDEMPOTENT_CONFLICT** / **NOTHING_TO_REPLENISH**
- ทุกการเปลี่ยนสต๊อกอยู่ใน `$transaction` + conditional update กัน race · ห้าม qty ติดลบ
- ทุก mutation เขียน AuditLog (userId, action, entity, entityId, meta)
- scope: STORE_MANAGER/CASHIER ล็อก outletId ตัวเอง · DC_STAFF ล็อก DC · NETWORK_MANAGER ตาม region · ที่เหลือทั้งเครือข่ายตามสิทธิ์