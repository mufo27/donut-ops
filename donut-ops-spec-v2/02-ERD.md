# 02 — ERD / Data Model / Permission Matrix (v2)

## 1. ภาพรวมเอนทิตี (Domain: เครือข่ายสาขาและศูนย์ผลิต)

```
Franchisee ──< Outlet (type: KIOSK|SHOP|EXTRA|PRODUCTION_HUB)  (Outlet.hubId → Outlet)
Outlet ──< Stock ── Ingredient / Product
Outlet ──< StockMovement (incl TRANSFER_OUT/IN)
Outlet(hub) ──< ProductionBatch ──< BatchMaterial ── Ingredient
Outlet ──< StockRequest ──< StockRequestItem ── Product   (สาขาขอ → hub แปลงเป็น DO)
Outlet(hub) ──< DispatchOrder ──< DispatchOrderItem ── Product   (hub → Outlet)
Outlet ──< SaleOrder ──< SaleOrderItem ── Product   (RETAIL|WHOLESALE)
Customer ──< SaleOrder (wholesale)
Supplier ──< PurchaseOrder ──< PurchaseOrderItem ── Ingredient
Product ──< RecipeItem (BOM) ── Ingredient
Product ──< Promotion (buy-x-get-y / set / %)
Outlet ──< WasteLog / Expense
User(role, outletId?) ── AuditLog / Notification / ForecastLog
```

## 2. ตาราง (Prisma models — สรุปฟิลด์)

### Master
- **Franchisee**: id, name, contact?, phone?, email?, province?, active
- **Outlet** (แทน Branch): id, code(unique), name, type(enum KIOSK|SHOP|EXTRA|PRODUCTION_HUB), province?, region?, hubId?(FK→Outlet, สาขาที่รับของจาก hub นี้; hub=null), franchiseeId?, active
- **Unit**: id, name · **Category**: id, name · **Supplier**: id, name, phone, email?, leadDays
- **Ingredient**: id, name, unitId, costPerUnit, reorderQty, shelfLifeDays, active
- **Product**: id, sku, name, categoryId, **retailPrice**, **wholesalePrice**, image?, active

### สูตร
- **RecipeItem**: id, productId, ingredientId, quantity, unitId

### สต๊อก
- **Stock**: id, outletId, itemType(INGREDIENT|PRODUCT), ingredientId?, productId?, qty, expiryDate?, updatedAt  *(unique ตาม outlet+item)*
- **StockMovement**: id, outletId, itemType, ingredientId?/productId?, type(enum IN|OUT|ADJUST|WASTE|PRODUCE_IN|**TRANSFER_OUT**|**TRANSFER_IN**), qty, refType, refId, expiryDate?, userId, note?, createdAt

### จัดซื้อ (ที่ hub)
- **PurchaseOrder**: id, code, supplierId, outletId(hub), status(DRAFT|APPROVED|RECEIVED|CANCELLED), totalCost, createdBy, approvedBy?, receivedAt?
- **PurchaseOrderItem**: id, poId, ingredientId, qty, unitCost

### ผลิต (ที่ hub)
- **ProductionBatch**: id, code, outletId(hub), productId, qtyProduced, costTotal, producedBy, createdAt
- **BatchMaterial**: id, batchId, ingredientId, qtyUsed

### ขอสินค้า (Stock Request สาขา→hub) **ใหม่**
- **StockRequest**: id, code, outletId(สาขาที่ขอ), hubId(FK→Outlet ศูนย์ผลิต), status(enum PENDING|CONVERTED|REJECTED|CANCELLED), needByDate?, note?, createdBy, createdAt, handledAt?, handledBy?, convertedDoId?(FK→DispatchOrder)
- **StockRequestItem**: id, requestId, productId, qty, qtyApproved?

### ส่งสินค้า (Dispatch hub→outlet) **ใหม่**
- **DispatchOrder**: id, code, fromHubId, toOutletId, status(enum DRAFT|DISPATCHED|RECEIVED|CANCELLED), note?, createdBy, dispatchedBy?, dispatchedAt?, receivedBy?, receivedAt?, createdAt
- **DispatchOrderItem**: id, dispatchId, productId, qty, qtyReceived?

### ขาย
- **SaleOrder**: id, code, outletId, cashierId, **orderType(enum RETAIL|WHOLESALE)**, customerId?, subtotal, discount, total, paymentMethod, status(OPEN|PAID|VOID), createdAt
- **SaleOrderItem**: id, orderId, productId, qty, unitPrice, lineTotal, **promoApplied?**
- **Customer** **ใหม่**: id, name, type(enum WALKIN|RESELLER|EVENT), phone?, creditLimit?, defaultTier(enum RETAIL|WHOLESALE)

### โปรโมชั่น **ใหม่**
- **Promotion**: id, name, type(enum BUY_X_GET_Y|PERCENT_OFF|FIXED_BUNDLE|SET_PRICE), scope(enum ALL|CATEGORY|PRODUCT), scopeId?, buyQty?, getQty?, percent?, bundlePrice?, active, validFrom?, validTo?

### สินค้า / ค่าใช้จ่าย
- **WasteLog**: id, outletId, itemType, ingredientId?/productId?, qty, reason?, cost, userId, createdAt
- **Expense**: id, outletId, category, amount, note?, date, userId

### ระบบ
- **AuditLog**: id, userId?, action, entity, entityId?, meta?, createdAt
- **Notification**: id, userId?, outletId?, **roles[]** (บทบาทเป้าหมาย, ว่าง = ทุกบทบาท), type(LOW_STOCK|EXPIRING|DO_PENDING|PO_PENDING|FORECAST), severity, title, body?, refType?, refId?, read, channel, createdAt — การมองเห็นกรองด้วย `roles` + ขอบเขตสาขาของผู้ใช้ (ไม่ใช่ broadcast ให้ทุกคน)
- **ForecastLog**: id, itemType, productId?/ingredientId?, outletId?(hub), forecastDate, suggestedQty, method, basisDays, history?, reason?, generatedAt
- **ImportJob**: id, type, fileName, totalRows, okRows, errorRows, status, errors?, userId, createdAt

### RBAC
- **User**: id, email(unique), **firstName/lastName/name**(ชื่อ-สกุล), passwordHash, roleId, **outletId?**(scope ข้อมูลของพนักงาน/ผู้จัดการร้าน — ผู้จัดการร้าน 1 คนต่อ 1 ร้าน), region?, **phone?**, **education?**, **startDate?**, **endDate?**, **status**(enum EmploymentStatus: ACTIVE ทำงาน | RESIGNED ลาออก | TERMINATED เลิกจ้าง), **deletedAt?**(soft delete — พักใช้งาน, ซ่อนจากรายการ, ล็อกอินไม่ได้, ไม่ลบข้อมูลอ้างอิง), createdAt
  - กฎ: HQ_ADMIN มีได้ 1 คนที่ยังทำงาน · STORE_MANAGER 1 คน/ร้าน (นับเฉพาะ `deletedAt=null` และ `status=ACTIVE`) · ห้ามพักบัญชีตัวเอง · ห้ามพัก HQ_ADMIN คนเดียวที่เหลือ · กู้คืนต้องไม่ชนกฎ 1 คน/ร้าน
  - หมายเหตุ: ถอดคอลัมน์ `active` (v1) ออก ใช้ `status` + `deletedAt` แทนเพื่อเลี่ยงข้อมูลขัดกัน
- **Role / Permission / RolePermission**: เหมือน v1 (เพิ่มสิทธิ์ dispatch/wholesale/**user.delete**)

## 3. ความสัมพันธ์ & Flow สำคัญ
- **ผลิตที่ hub**: qty × recipe → Ingredient OUT (ที่ hub) + Product PRODUCE_IN (ที่ hub → เข้าคลังกลาง)
- **สั่งสินค้า**: สาขาสร้าง StockRequest(PENDING) → hub อนุมัติเป็น DispatchOrder(DRAFT) + qtyApproved → ดำเนินตาม flow ส่งสินค้าต่อ (ปฏิเสธ/ยกเลิกได้)
- **ส่งสินค้า**: DISPATCHED → hub Product TRANSFER_OUT; RECEIVED (สาขาตรวจรับ) → outlet Product TRANSFER_IN (qty ตามที่รับจริง; ส่วนต่าง = variance/waste)
- **ขายปลีก (RETAIL)**: outlet Product OUT + ใช้ retailPrice + promo
- **ขายส่ง (WHOLESALE)**: outlet/hub Product OUT + ใช้ wholesalePrice + bind Customer
- **รับของ PO**: hub Ingredient IN
- **สินค้า**: outlet/hub Product|Ingredient OUT(WASTE)

## 4. Permission Matrix (RBAC v2)

| โมดูล | HQ_ADMIN | EXECUTIVE | NETWORK_MGR | HUB_PROD | STORE_MGR | CASHIER | ACCOUNTANT |
|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| franchisee/outlet | CRUD | – | R | – | – | – | – |
| master (วัตถุดิบ/สินค้า) | CRUD | – | R | CRU | R | R | – |
| recipe | CRUD | – | – | CRU | – | – | – |
| purchase (PO) | CRUD | – | R+A | CRUD | – | – | R |
| stock.view | ✓ | ✓ | ✓ | ✓(hub) | ✓(ตัวเอง) | ✓(ตัวเอง) | ✓ |
| stock.adjust | ✓ | – | – | ✓ | ✓(ตัวเอง) | – | – |
| production (batch) | ✓ | – | – | ✓ | – | – | – |
| **dispatch ** | ✓ | – | ✓(สร้าง/ส่งในโซน) | ✓(สร้าง/ส่ง) | ✓(ตรวจรับ) | ✓(ตรวจรับ) | – |
| **stock request (SR)** | ✓ | – | R | ✓(อนุมัติ/ปฏิเสธ) | ✓(สร้าง/ยกเลิก) | – | – |
| sales.retail (POS) | ✓ | – | R | – | ✓ | ✓ | – |
| **sales.wholesale** | ✓ | – | R | – | ✓ | – | R |
| waste | ✓ | – | R | ✓ | ✓(ตัวเอง) | ✓(ตัวเอง) | – |
| expense | ✓ | – | – | – | – | – | ✓ |
| report / dashboard | ✓ | ✓(cockpit) | ✓(โซน) | จำกัด | จำกัด(ตัวเอง) | จำกัด | ✓ |
| **executive cockpit** | ✓ | ✓ | – | – | – | – | – |
| forecast | ✓ | ✓ | ✓ | ✓ | – | – | – |
| user/role/setting | ✓ | – | – | – | – | – | – |
| audit.view | ✓ | – | ✓ | – | – | – | – |
| system console | ✓ | – | – | – | – | – | – |

> scope: STORE_MANAGER/CASHIER เห็นเฉพาะร้านที่ตนประจำ (ผู้จัดการ 1 คน/ร้าน) · NETWORK_MANAGER เห็นตาม region · EXECUTIVE/ACCOUNTANT/HQ_ADMIN เห็นทั้งเครือข่าย (executive read-only)
> หลักการ: แต่ละบทบาททำเฉพาะงานของตัวเอง — hub ผลิต/จัดซื้อ/บันทึกวัตถุดิบ-สินค้า-สูตร/ส่งสินค้า (ไม่ขายส่ง) · เขตอนุมัติ+ติดตาม (ไม่แก้ข้อมูลหลัก/ปรับสต๊อก/บันทึก waste) · ร้านสั่งสินค้า+รับ+ขายปลีก/ส่ง · บัญชีบันทึกรายจ่าย+ดูลูกหนี้
> รายละเอียดเอกสาร: SR/DO บันทึก **ใครสร้าง/ใครอนุมัติ/ใครส่ง/ใครรับ** + รายการสินค้ารายชิ้น + เวลา · waste/expense/batch บันทึกผู้ทำรายการ · ทุกตารางมี pagination

## 5. Data Integrity Rules
- Stock.qty ห้ามติดลบ ทุก movement อยู่ใน `$transaction`
- Dispatch: ห้าม RECEIVED ก่อน DISPATCHED; hub มีของพอก่อนส่ง; ตรวจรับ ≠ ส่ง → บันทึก variance เป็น WASTE/ADJUST
- StockRequest: สาขาขอเฉพาะร้านตัวเอง (scope) · hub แปลงได้เฉพาะ PENDING → สร้าง DO(DRAFT) แล้ว lock เป็น CONVERTED · ห้ามแปลงซ้ำ
- SaleOrder PAID ห้ามแก้ → VOID คืนสต๊อก
- Wholesale ต้องมี Customer + ใช้ wholesalePrice; Retail ใช้ retailPrice + promo
- ทุก movement/DO/PO มี userId + ref → traceable ผ่าน audit
- Notification dedupe (type+refId+ยังไม่ read ภายใน 24 ชม.)
