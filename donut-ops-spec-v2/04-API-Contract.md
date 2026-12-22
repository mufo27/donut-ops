# 04 — API Contract (v2)

> Base `/api/v1` · ทุก endpoint ตรวจ auth + `requirePerm` + **outlet scope** · ตอบ `{ data }` หรือ `{ error:{ code,message } }`
> (endpoint ที่เหมือน v1: units, categories, suppliers, ingredients, products, recipes, stock, stock/movements, stock/adjust, stock/expiring, purchase-orders*, waste, expenses, notifications*, forecast*, import*, reports/export, users, roles, audit-logs — ใช้ pattern เดิม เปลี่ยน branchId→outletId)

## Franchise / Outlet (ใหม่)
| Method | Path | หน้าที่ | Perm |
|---|---|---|---|
| GET/POST | /franchisees | list + สร้างแฟรนไชส์ซี | master.* |
| GET/PUT/DELETE | /franchisees/{id} | | master.* |
| GET/POST | /outlets | list (filter type/hubId) + สร้าง outlet | master.* |
| GET/PUT/DELETE | /outlets/{id} | | master.* |
| GET | /outlets/hubs | เฉพาะ PRODUCTION_HUB (สำหรับเลือกต้นทางส่ง) | master.read |

## Customers (ใหม่ — ขายส่ง)
| GET/POST | /customers | list + สร้าง (WALKIN/RESELLER/EVENT) | sales.read/write |
| GET/PUT/DELETE | /customers/{id} | | sales.* |

## Promotions (ใหม่)
| GET/POST | /promotions | list + สร้าง (BUY_X_GET_Y/PERCENT_OFF/SET_PRICE) | master.write |
| PUT/DELETE | /promotions/{id} | | master.write |
| POST | /promotions/preview | body: {outletId, items:[{productId,qty}]} → คำนวณ promo ที่ใช้ + total | sales.read |

## Dispatch (ใหม่ — hub→outlet)
| Method | Path | หน้าที่ |
|---|---|---|
| GET/POST | /dispatch | list DO + สร้าง (DRAFT): {fromHubId,toOutletId,items:[{productId,qty}]} |
| GET | /dispatch/{id} | detail |
| PATCH | /dispatch/{id}/dispatch | ส่งสินค้า → hub Product TRANSFER_OUT, status=DISPATCHED |
| POST | /dispatch/{id}/receive | สาขาตรวจรับ {items:[{productId,qtyReceived}]} → outlet TRANSFER_IN + variance |
| PATCH | /dispatch/{id}/cancel | ยกเลิก (ถ้ายังไม่ได้ส่ง) |
| GET | /dispatch/pending-for-me | DO ที่รออนุมัติ/รอรับของผู้ใช้ (scope) |

## Stock Request (ใหม่ — สาขาขอสินค้าจาก hub)
| Method | Path | หน้าที่ | Perm |
|---|---|---|---|
| GET | /stock-requests?status= | list (scope: ร้านเห็นของตัวเอง, hub เห็นที่ส่งเข้า) | stockrequest.read |
| POST | /stock-requests | สาขาสร้างคำขอ {outletId?,needByDate?,note?,items:[{productId,qty}]} → PENDING | stockrequest.write |
| PATCH | /stock-requests/{id} | เจ้าของยกเลิก (เฉพาะ PENDING → CANCELLED) | stockrequest.write |
| POST | /stock-requests/{id}/convert | hub แปลงเป็น DO(DRAFT) {items?:[{productId,qtyApproved}]} → CONVERTED + convertedDoId | stockrequest.write |
| POST | /stock-requests/{id}/reject | hub ปฏิเสธ → REJECTED | stockrequest.write |

> flow ต่อ: DO(DRAFT) ที่แปลงแล้ว → ใช้ /dispatch/{id}/dispatch + /receive ตามปกติ

## Sales (ปรับ)
| POST | /sales | body {outletId, orderType:RETAIL\|WHOLESALE, customerId?, items:[{productId,qty}], discount?, paymentMethod} → ใช้ pricing+promo, ตัดสต๊อก outlet |
| GET | /sales?orderType=&outletId=&from=&to= | list |
| GET | /sales/{id} | ใบเสร็จ |
| POST | /sales/{id}/void | ยกเลิก + คืนสต๊อก |

## Reports (เพิ่ม HQ network)
| GET | /reports/summary?outletId=&from=&to= | KPI outlet (เหมือน v1) |
| GET | /reports/network?from=&to= | **มุมมอง HQ: ยอดขาย/waste/สต๊อกเสี่ยงขาด ราย outlet + รวมเครือข่าย + split retail/wholesale** |
| GET | /reports/dispatch-status | สถานะ DO (รออนุมัติ/ส่งแล้ว/รอรับ) |
| GET | /reports/sales-trend · /sales-by-product · /purchase-by-supplier · /waste-by-product · /peak-hours | เหมือน v1 (เพิ่ม outletId scope) |
| POST | /reports/export | xlsx (เพิ่มชีท network + wholesale) |

## Forecast (ปรับเป็น hub demand)
| GET | /forecast/production?hubId= | แนะนำผลิตที่ hub พรุ่งนี้ (demand = pending DO + sales + wholesale) |
| GET | /forecast/purchase | วัตถุดิบที่ hub ควรสั่ง |
| POST | /forecast/generate | รันสร้าง ForecastLog |

## Users (บัญชีผู้ใช้ / สิทธิ์)
| Method | Path | หน้าที่ | สิทธิ์ |
| --- | --- | --- | --- |
| GET | /users?view=active | รายชื่อบัญชีที่ยังไม่ถูกพัก (default) | user.read |
| GET | /users?view=archived | รายชื่อบัญชีที่ soft delete (แท็บ พักใช้งาน) | user.read |
| POST | /users | สร้างบัญชี (ชื่อ-สกุล, เบอร์โทร, วุฒิ, วันเริ่ม/สิ้นสุด, สถานะ, บทบาท, สาขา/โซน) | user.write |
| PATCH | /users/:id | แก้ไขข้อมูล / สถานะ / รีเซ็ตรหัสผ่าน | user.write |
| DELETE | /users/:id | **soft delete** = ตั้ง deletedAt + สถานะลาออก + วันสิ้นสุด (ไม่ลบข้อมูลอ้างอิง) | user.delete |
| POST | /users/:id/restore | กู้คืนบัญชีที่พักไว้ (ตรวจกฎ 1 ผู้จัดการ/ร้านซ้ำ) | user.delete |

- ฟิลด์ที่คืนมา: `id, email, name, firstName, lastName, phone, education, startDate, endDate, status, deletedAt, role, roleId, outlet, outletId, outletType, province, region`
  - `outletType` + `province` ใช้โดย UI จัดกลุ่มแบบ roster (ส่วนกลาง → ศูนย์ผลิต → จังหวัด → รายร้าน)
- Validation: เบอร์โทร 8–15 ตัวเลข · `endDate >= startDate` · อีเมลไม่ซ้ำ (รวมบัญชีที่พัก → 409 พร้อมบอกให้กู้คืน)
- กฎธุรกิจ: HQ_ADMIN มีคนเดียวที่ยังทำงาน · STORE_MANAGER 1 คน/ร้าน (นับเฉพาะ `deletedAt=null` และ `status=ACTIVE`) · ห้ามพักบัญชีตัวเอง · ห้ามพัก HQ_ADMIN คนเดียวที่เหลือ
- การล็อกอิน: `deletedAt != null` หรือ `status != ACTIVE` → authorize ปฏิเสธ และ session เดิมถูกตัดสิทธิ์ที่ `getCurrentUser()` (ตรวจ DB สดทุก request)

## Request/Response ตัวอย่าง
`POST /api/v1/dispatch`
```json
// req
{ "fromHubId":"out_hub","toOutletId":"out_k1",
  "items":[{"productId":"p1","qty":50},{"productId":"p2","qty":30}] }
// res 201
{ "data": { "id":"d1","code":"DO-2026-000042","status":"DRAFT" } }
```

`PATCH /api/v1/dispatch/d1/dispatch` → `{ "data": { "status":"DISPATCHED","hubStockOut":true } }`

`POST /api/v1/dispatch/d1/receive`
```json
// req (สาขาได้รับจริง 48 จาก 50)
{ "items":[{"productId":"p1","qtyReceived":48},{"productId":"p2","qtyReceived":30}] }
// res
{ "data": { "status":"RECEIVED","outletStockIn":true,
  "variance":[{"productId":"p1","diff":-2,"recordedAs":"WASTE"}] } }
```

`POST /api/v1/stock-requests` (สาขาขอ)
```json
// req
{ "items":[{"productId":"p1","qty":40},{"productId":"p2","qty":20}] }
// res 201 (resolve hub จาก outlet.hubId อัตโนมัติ)
{ "data": { "id":"sr1","code":"SR-000042","status":"PENDING" } }
```
`POST /api/v1/stock-requests/sr1/convert` (hub อนุมัติ) → `{ "data": { "status":"CONVERTED","dispatchOrderId":"d9","dispatchCode":"DO-00011" } }`

`POST /api/v1/sales` (RETAIL + promo 10 แถม 1)
```json
// req
{ "outletId":"out_k1","orderType":"RETAIL",
  "items":[{"productId":"p1","qty":11}], "paymentMethod":"CASH" }
// res (11 ชิ้น จ่าย 10)
{ "data": { "code":"INV-...","orderType":"RETAIL","subtotal":110,
  "discount":10,"total":100,"promoApplied":["BUY_10_GET_1"],"stockDeducted":true } }
```

`GET /api/v1/reports/network`
```json
{ "data": { "totalRevenue": 452000, "retailShare": 0.68, "wholesaleShare": 0.32,
  "networkWastePct": 5.1,
  "outlets": [ {"name":"คีออส เซ็นทรัล","revenue":62000,"wastePct":9.2,"stockoutRisk":3,"flag":"waste_high"} ] } }
```

## Conventions
- Zod ตรวจ body ทุก POST/PUT/PATCH · error: VALIDATION/UNAUTHORIZED/FORBIDDEN/NOT_FOUND/INSUFFICIENT_STOCK/OUT_OF_SCOPE
- ตัด/ย้ายสต๊อกอยู่ใน `$transaction` เสมอ · ห้าม qty ติดลบ
- scope: ถ้า user เป็น STORE_MANAGER/CASHIER → บังคับ outletId = ของตัวเอง (else OUT_OF_SCOPE); StockRequest ฝั่งร้านล็อกสาขาตัวเอง, ฝั่ง hub เฉพาะที่ hubId ตรง scope
