# 02 — ERD / Data Model / Permission Matrix (v3)

## 1. ภาพรวมเอนทิตี (Domain: ศูนย์กระจายสินค้า + เครือข่ายสาขา)

```
Franchisee ──< Outlet (type: KIOSK|SHOP|EXTRA|DISTRIBUTION_CENTER)  (Outlet.hubId → DC)
Supplier ──< SupplierProduct >── Product          (ราคาซื้อต่อสินค้า)
Supplier ──< PurchaseOrder ──< PurchaseOrderItem ── Product   (ซื้อสินค้าสำเร็จที่ DC)
Outlet ──< Stock ── Product                        (ยอดรวมต่อ outlet×สินค้า)
Outlet ──< StockLot ── Product                     (ล็อต+วันหมดอายุ; Σ lot = Stock.qty)
Outlet ──< StockMovement (อ้างอิง lotId)
Outlet ──< ReplenishmentRule ── Product            (min/max ต่อสาขา×สินค้า)
Outlet ──< StockRequest(source MANUAL|AUTO) ──< StockRequestItem ── Product
Outlet(DC) ──< DeliveryTrip ──< DispatchOrder ──< DispatchOrderItem ── Product
Outlet ──< SaleOrder ──< SaleOrderItem ── Product  (RETAIL|WHOLESALE, ตัดแบบ FEFO)
Customer ──< SaleOrder (wholesale)
Product ──< Promotion (buy-x-get-y / set / %)
Outlet ──< WasteLog(ระบุ lot) / Expense
User(role, outletId?) ── AuditLog / Notification / ForecastLog
```

**ตัดออก:** Ingredient, RecipeItem, ProductionBatch, BatchMaterial, ItemType, MovementType.PRODUCE_IN

## 2. ตาราง (Prisma models — สรุปฟิลด์)

### Master
- **Franchisee**: id, name, contact?, phone?, email?, province?, active
- **Outlet**: id, code(unique), name, type(enum KIOSK|SHOP|EXTRA|**DISTRIBUTION_CENTER**), province?, region?, address?, hubId?(FK→Outlet DC ที่รับของจาก; DC=null), franchiseeId?, active
- **Unit**: id, name · **Category**: id, name
- **Supplier**: id, name, contact?, phone?, email?, leadDays, active
- **SupplierProduct** (ใหม่): id, supplierId, productId, unitCost, packSize?, active — unique(supplierId, productId)
- **Product**: id, sku(unique), **barcode?**(unique), name, categoryId, **costPrice**, retailPrice, wholesalePrice, **packSize**(ชิ้น/แพ็คที่ส่ง, default 1), **shelfLifeDays**, image?, active

### สต๊อก (lot-level — หัวใจของ v3)
- **Stock**: id, outletId, productId, qty, updatedAt — unique(outletId, productId) *(ยอดรวม cache; ต้องเท่ากับผลรวม lot เสมอ)*
- **StockLot** (ใหม่): id, outletId, productId, **lotCode**, **expiryDate**, qty, unitCost, sourceType(PO|TRANSFER|ADJUST), sourceId?, receivedAt — unique(outletId, productId, lotCode) · index(outletId, productId, expiryDate) สำหรับ FEFO
- **StockMovement**: id, outletId, productId, **lotId?**(FK→StockLot), type(enum IN|OUT|ADJUST|WASTE|TRANSFER_OUT|TRANSFER_IN), qty, refType?, refId?, note?, userId, createdAt

### จัดซื้อ (ที่ DC — เปลี่ยนจากวัตถุดิบเป็นสินค้าสำเร็จ)
- **PurchaseOrder**: id, code, supplierId, outletId(DC), status(DRAFT|APPROVED|RECEIVED|CANCELLED), totalCost, createdBy, approvedBy?, receivedAt?, createdAt
- **PurchaseOrderItem**: id, poId, **productId**, qty, unitCost, **lotCode?**, **expiryDate?** *(กรอกตอนรับเข้า)*

### เติมสต๊อกอัตโนมัติ (ใหม่)
- **ReplenishmentRule**: id, outletId(สาขา), productId, minQty, maxQty, active, createdBy, updatedAt — unique(outletId, productId) · กฎ maxQty > minQty

### ขอสินค้า (สาขา→DC)
- **StockRequest**: id, code, outletId, hubId(DC), status(PENDING|CONVERTED|REJECTED|CANCELLED), **source(MANUAL|AUTO)**, needByDate?, note?, createdBy?, createdAt, handledAt?, handledBy?, convertedDoId? *(AUTO: createdBy=null = ระบบร่าง, ระบบร่างเป็น PENDING ทันที โดยระบุ source=AUTO ให้ผู้จัดการร้าน/DC เห็นที่มา)*
- **StockRequestItem**: id, requestId, productId, qty, qtyApproved?

### รอบส่ง (ใหม่)
- **DeliveryTrip**: id, code, dcId(FK→Outlet), routeName(สายทาง เช่น "สายอุดรเมือง"), scheduledDate, driverName?, note?, status(**PLANNED|DEPARTED|COMPLETED|CANCELLED**), createdBy, departedAt?, completedAt?, createdAt
- **DispatchOrder**: id, code, fromHubId(DC), toOutletId, **tripId?**(FK→DeliveryTrip), status(DRAFT|DISPATCHED|RECEIVED|CANCELLED), note?, createdBy, dispatchedBy?, dispatchedAt?, receivedBy?, receivedAt?, createdAt
- **DispatchOrderItem**: id, dispatchId, productId, qty, qtyReceived?, **lotAllocations?**(Json: [{lotId, qty}] ผล FEFO ตอนส่ง — ใช้ย้าย lot เดิมไปสาขา)

### ขาย / โปรโมชั่น (คงจาก v2 + FEFO)
- **SaleOrder**: id, code, outletId, cashierId, orderType(RETAIL|WHOLESALE), customerId?, subtotal, discount, total, paymentMethod, status(OPEN|PAID|VOID), promoApplied?, createdAt
- **SaleOrderItem**: id, orderId, productId, qty, unitPrice, lineTotal
- **Customer**: id, name, type(WALKIN|RESELLER|EVENT), phone?, creditLimit?, defaultTier(RETAIL|WHOLESALE)
- **Promotion**: id, name, type(BUY_X_GET_Y|PERCENT_OFF|SET_PRICE), scope(ALL|CATEGORY|PRODUCT), scopeId?, buyQty?, getQty?, percent?, bundlePrice?, active, validFrom?, validTo?

### สินค้าเสีย / ค่าใช้จ่าย
- **WasteLog**: id, outletId, productId, **lotId?**, qty, reason?, cost, userId, createdAt
- **Expense**: id, outletId, category, amount, note?, date, userId

### ระบบ
- **AuditLog**: id, userId?, action, entity, entityId?, meta?, createdAt
- **Notification**: id, userId?, outletId?, roles[], type(LOW_STOCK|EXPIRING|DO_PENDING|PO_PENDING|FORECAST|**REPLENISH**), severity, title, body?, refType?, refId?, read, channel, createdAt + **NotificationRead** (อ่านแล้วต่อคน)
- **ForecastLog**: id, outletId?, productId?, forecastDate, suggestedQty, method(MOVING_AVG), basisDays, history?, reason?, generatedAt *(ตัด itemType/ingredientId)*
- **ImportJob**: id, type(**PRODUCT** เท่านั้น), fileName, totalRows, okRows, errorRows, status, errors?, userId, createdAt

### RBAC (คงโครง v2)
- **User**: id, email(unique), firstName/lastName/name, phone?, education?, startDate?, endDate?, status(ACTIVE|RESIGNED|TERMINATED), deletedAt?(soft delete), passwordHash, roleId, outletId?, region?, createdAt
  - กฎเดิม: HQ_ADMIN 1 คน · STORE_MANAGER 1 คน/ร้าน (นับเฉพาะ active+ไม่ถูกพัก) · ห้ามพักตัวเอง/HQ_ADMIN คนสุดท้าย · กู้คืนต้องไม่ชนกฎ
- **Role / Permission / RolePermission**: เปลี่ยน key ฝั่ง DC — ตัด `production.*`, `recipe.*`, `ingredient.*`; เพิ่ม `trip.*`, `replenishment.*`, `lot.read`; `purchase.*` ยังอยู่ (สินค้าสำเร็จ)

## 3. ความสัมพันธ์ & Flow สำคัญ
- **รับเข้า PO**: APPROVED → RECEIVE ระบุ lotCode+expiry ต่อรายการ → สร้าง StockLot ที่ DC + Stock.qty เพิ่ม + Movement IN (อ้าง lotId) — transaction เดียว
- **ขอสินค้า**: MANUAL (สาขาสร้าง) หรือ AUTO (ระบบร่างจากกฎ min/max) → PENDING → DC แปลงเป็น DO(DRAFT) + qtyApproved → CONVERTED (ห้ามแปลงซ้ำ)
- **ส่งสินค้า**: DO ผูก Trip (หรือไม่ผูกก็ได้) → DISPATCHED: เลือก lot แบบ **FEFO** (expiry เก่าสุดก่อน, เฉพาะยังไม่หมดอายุ) → DC TRANSFER_OUT ตาม lot + เก็บ lotAllocations
- **ตรวจรับ**: RECEIVED → สาขาได้ **lot เดิม (lotCode+expiry+unitCost คงเดิม)** qty ตามรับจริง · ส่วนต่าง = WASTE ของ DC (สินค้าระหว่างขนส่ง)
- **รอบส่ง**: PLANNED → DEPARTED (ส่ง DO(DRAFT) ทุกรอบใน trip, ทีละ transaction; ใบไหนสต๊อกไม่พอ trip ไม่ออก) → COMPLETED เมื่อทุกใบ RECEIVED/CANCELLED
- **ขาย/จ่ายออก**: ตัด lot FEFO · lot หมดอายุถูกข้ามและบล็อกถ้าของพอเฉพาะ lot หมดอายุ (error LOT_EXPIRED)
- **VOID ขาย**: คืนสต๊อกเข้า lot เดิมตาม allocation ที่บันทึกไว้

## 4. Permission Matrix (RBAC v3)

| โมดูล | HQ_ADMIN | EXECUTIVE | NETWORK_MGR | DC_STAFF | STORE_MGR | CASHIER | ACCOUNTANT |
|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| franchisee/outlet | CRUD | – | R | – | – | – | – |
| master (สินค้า/ซัพพลายเออร์/ราคาซื้อ) | CRUD | – | R | CRU | R | R | – |
| purchase (PO + รับเข้า lot) | CRUD | – | R+A | CRUD | – | – | R |
| stock.view (รวม lot) | ทั้งเครือข่าย | ทั้งเครือข่าย | โซน | DC | ร้านตัวเอง | ร้านตัวเอง | ทั้งเครือข่าย |
| stock.adjust (ระบุ lot) | ใช่ | – | – | DC | ร้านตัวเอง | – | – |
| replenishment rule | CRUD | – | R | R | CRUD(ร้านตัวเอง) | – | – |
| stock request (SR) | CRUD | – | R | อนุมัติ/ปฏิเสธ | สร้าง/ยืนยัน AUTO/ยกเลิก | – | – |
| dispatch (DO) | CRUD | – | R+สร้างในโซน | สร้าง/ส่ง | ตรวจรับ | ตรวจรับ | – |
| trip (รอบส่ง) | CRUD | – | R | CRUD | R(ของร้าน) | – | – |
| sales.retail (POS) | ใช่ | – | R | – | ใช่ | ใช่ | – |
| sales.wholesale | ใช่ | – | R | – | ใช่ | – | R |
| waste (ระบุ lot) | ใช่ | – | R | DC | ร้านตัวเอง | ร้านตัวเอง | – |
| expense | ใช่ | – | – | – | – | – | CRUD |
| report / dashboard | ทั้งเครือข่าย | cockpit | โซน | DC | ร้านตัวเอง | จำกัด | ทั้งเครือข่าย |
| executive cockpit | ใช่ | ใช่ | – | – | – | – | – |
| forecast (จัดซื้อ/เติม) | ใช่ | R | R | ใช่ | R(ร้านตัวเอง) | – | – |
| user/role/setting | ใช่ | – | – | – | – | – | – |
| audit.view | ใช่ | – | โซน | – | – | – | – |
| system console | ใช่ | – | – | – | – | – | – |

> scope: STORE_MANAGER/CASHIER เห็นเฉพาะร้านตน · NETWORK_MANAGER ตาม region · EXECUTIVE/ACCOUNTANT/HQ_ADMIN ทั้งเครือข่าย (executive read-only) · DC_STAFF เฉพาะ DC
> หลักการ: DC ซื้อ/รับ/หยิบ/ส่ง (ไม่ขาย) · เขตอนุมัติ+ติดตาม (ไม่แก้ master/ปรับสต๊อก) · ร้านขอ+รับ+ขาย · บัญชีรายจ่าย+รายงาน
> เอกสารทุกใบระบุ **ใครสร้าง/อนุมัติ/ส่ง/รับ** + เวลา · ทุกตารางมี pagination

## 5. Data Integrity Rules (production-grade)
- `Stock.qty = Σ StockLot.qty` ต่อ outlet×สินค้า — อัปเดตคู่กันใน transaction เดียวเสมอ
- Stock/StockLot.qty ห้ามติดลบ · กัน race ด้วย conditional `updateMany({ where: { qty: { gte: n } } })` แล้วตรวจ count
- FEFO: เลือก lot เรียง expiryDate ASC (เฉพาะ expiry > วันนี้ และ qty > 0) · ถ้าของพอไม่พอจาก lot ใช้ได้ → INSUFFICIENT_STOCK
- ห้ามขาย/ส่ง lot หมดอายุ (LOT_EXPIRED) · รับเข้า PO ต้อง expiryDate > วันนี้
- State machine: PO DRAFT→APPROVED→RECEIVED (CANCELLED ได้ก่อน RECEIVED) · SR PENDING→CONVERTED/REJECTED/CANCELLED · DO DRAFT→DISPATCHED→RECEIVED · Trip PLANNED→DEPARTED→COMPLETED — ข้ามขั้น/ทำซ้ำ = 409
- Dispatch: DC มีของพอก่อนส่ง · ตรวจรับ ≠ ส่ง → variance เป็น WASTE ของ DC พร้อม ref
- SaleOrder PAID ห้ามแก้ → VOID คืนสต๊อกเข้า lot เดิม · Wholesale ต้องมี Customer + ราคาส่ง
- Replenishment: maxQty > minQty · คำแนะนำ = max(0, max − onHand − inbound) · inbound = SR(PENDING) + DO(DRAFT/DISPATCHED) ที่ยังไม่รับ
- ทุก movement/PO/SR/DO/Trip มี userId + ref → trace ผ่าน audit · Notification dedupe (type+refId+ยังไม่อ่าน ใน 24 ชม.)