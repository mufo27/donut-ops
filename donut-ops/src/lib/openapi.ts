// OpenAPI 3.0 ของ BranchFlow v3 — เสิร์ฟที่ GET /api/v1/openapi และดูผ่าน /api-docs
const err = {
  type: "object",
  properties: {
    error: {
      type: "object",
      properties: { code: { type: "string" }, message: { type: "string" } },
    },
  },
};
const okWrap = (schema: any) => ({
  type: "object",
  properties: { data: schema },
});
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });

function op(tag: string, summary: string, opts: any = {}) {
  return {
    tags: [tag],
    summary,
    security: [{ cookieAuth: [] }],
    responses: {
      "200": {
        description: "สำเร็จ",
        content: {
          "application/json": {
            schema: okWrap(opts.returns ?? { type: "object" }),
          },
        },
      },
      "400": {
        description: "ข้อมูลไม่ถูกต้อง",
        content: { "application/json": { schema: err } },
      },
      "401": {
        description: "ยังไม่เข้าสู่ระบบ",
        content: { "application/json": { schema: err } },
      },
      "403": {
        description: "ไม่มีสิทธิ์/นอกขอบเขต",
        content: { "application/json": { schema: err } },
      },
      "404": {
        description: "ไม่พบข้อมูล",
        content: { "application/json": { schema: err } },
      },
      "409": {
        description: "ซ้ำ/ข้ามสถานะ (idempotent conflict)",
        content: { "application/json": { schema: err } },
      },
      "422": {
        description: "ผิดกฎธุรกิจ (สต๊อกไม่พอ/ล็อตหมดอายุ ฯลฯ)",
        content: { "application/json": { schema: err } },
      },
    },
    ...(opts.body
      ? {
          requestBody: {
            required: true,
            content: { "application/json": { schema: opts.body } },
          },
        }
      : {}),
    ...(opts.params ? { parameters: opts.params } : {}),
  };
}
const q = (name: string, description: string) => ({
  name,
  in: "query",
  required: false,
  schema: { type: "string" },
  description,
});
const idParam = {
  name: "id",
  in: "path",
  required: true,
  schema: { type: "string" },
};

export function buildOpenApi() {
  return {
    openapi: "3.0.3",
    info: {
      title: "BranchFlow API",
      version: "3.0.0",
      description:
        "ระบบศูนย์กระจายสินค้า (DC) และเครือข่ายสาขา — ทุก endpoint ตรวจ session + สิทธิ์ (RBAC) + ขอบเขตข้อมูล (outlet scope) ฝั่งเซิร์ฟเวอร์ · ตอบ { data } หรือ { error: { code, message } } · การเปลี่ยนสต๊อกทั้งหมดอยู่ใน transaction และจ่ายออกแบบ FEFO (หมดอายุก่อนออกก่อน)",
    },
    servers: [{ url: "/api/v1" }],
    tags: [
      { name: "Auth" },
      { name: "Master" },
      { name: "Purchase" },
      { name: "Stock" },
      { name: "Replenishment" },
      { name: "StockRequest" },
      { name: "Dispatch" },
      { name: "Trips" },
      { name: "Sales" },
      { name: "Reports" },
      { name: "Forecast" },
      { name: "Users" },
      { name: "System" },
    ],
    components: {
      securitySchemes: {
        cookieAuth: {
          type: "apiKey",
          in: "cookie",
          name: "next-auth.session-token",
        },
      },
      schemas: {
        Product: {
          type: "object",
          properties: {
            id: { type: "string" },
            sku: { type: "string" },
            barcode: { type: "string", nullable: true },
            name: { type: "string" },
            categoryId: { type: "string" },
            costPrice: { type: "number" },
            retailPrice: { type: "number" },
            wholesalePrice: { type: "number" },
            packSize: { type: "integer" },
            shelfLifeDays: { type: "integer" },
            active: { type: "boolean" },
          },
        },
        StockLot: {
          type: "object",
          properties: {
            id: { type: "string" },
            outletId: { type: "string" },
            productId: { type: "string" },
            lotCode: { type: "string" },
            expiryDate: { type: "string", format: "date" },
            daysLeft: { type: "integer" },
            expired: { type: "boolean" },
            qty: { type: "number" },
            unitCost: { type: "number" },
            sourceType: { type: "string", enum: ["PO", "TRANSFER", "ADJUST"] },
          },
        },
        LotAllocation: {
          type: "object",
          properties: {
            lotId: { type: "string" },
            lotCode: { type: "string" },
            expiryDate: { type: "string" },
            qty: { type: "number" },
            unitCost: { type: "number" },
          },
        },
        PoReceiveItem: {
          type: "object",
          required: ["itemId", "lotCode", "expiryDate", "qtyReceived"],
          properties: {
            itemId: { type: "string" },
            lotCode: { type: "string" },
            expiryDate: {
              type: "string",
              format: "date",
              description: "ต้องเป็นวันในอนาคต",
            },
            qtyReceived: {
              type: "number",
              description: "> 0 และไม่เกินจำนวนที่สั่ง",
            },
          },
        },
        ReplenishmentRule: {
          type: "object",
          required: ["outletId", "productId", "minQty", "maxQty"],
          properties: {
            outletId: { type: "string" },
            productId: { type: "string" },
            minQty: { type: "number" },
            maxQty: { type: "number", description: "ต้องมากกว่า min" },
            active: { type: "boolean" },
          },
        },
        SaleItem: {
          type: "object",
          required: ["productId", "qty"],
          properties: {
            productId: { type: "string" },
            qty: { type: "number" },
          },
        },
      },
    },
    paths: {
      "/products": {
        get: op("Master", "รายการสินค้า (ค้นด้วย q)", {
          params: [q("q", "ค้นหาชื่อ")],
          returns: { type: "array", items: ref("Product") },
        }),
        post: op("Master", "สร้างสินค้า (sku/barcode ไม่ซ้ำ)", {
          body: ref("Product"),
        }),
      },
      "/products/{id}": {
        put: op("Master", "แก้สินค้า", {
          params: [idParam],
          body: ref("Product"),
        }),
        delete: op("Master", "ลบสินค้า", { params: [idParam] }),
      },
      "/products/lookup": {
        get: op("Master", "ค้นหาสินค้าด้วย barcode (POS/รับเข้า)", {
          params: [
            {
              name: "barcode",
              in: "query",
              required: true,
              schema: { type: "string" },
            },
          ],
          returns: ref("Product"),
        }),
      },
      "/suppliers": {
        get: op("Master", "รายการซัพพลายเออร์"),
        post: op("Master", "สร้างซัพพลายเออร์"),
      },
      "/suppliers/{id}/products": {
        get: op("Master", "ราคาซื้อต่อสินค้าของซัพพลายเออร์", { params: [idParam] }),
        put: op("Master", "ตั้งราคาซื้อเป็นชุด (upsert)", {
          params: [idParam],
          body: {
            type: "object",
            properties: {
              items: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    productId: { type: "string" },
                    unitCost: { type: "number" },
                    packSize: { type: "integer" },
                  },
                },
              },
            },
          },
        }),
      },
      "/categories": {
        get: op("Master", "หมวดหมู่"),
        post: op("Master", "สร้างหมวดหมู่"),
      },
      "/units": { get: op("Master", "หน่วยนับ"), post: op("Master", "สร้างหน่วย") },
      "/outlets": {
        get: op("Master", "สาขา/DC ทั้งหมด"),
        post: op("Master", "สร้างสาขา"),
      },
      "/outlets/hubs": { get: op("Master", "รายการ DC (ต้นทางส่ง)") },
      "/outlets/mine": { get: op("Master", "สาขาที่ผู้ใช้มีสิทธิ์") },
      "/shifts": {
        get: op("Sales", "กะปัจจุบันและประวัติ"),
        post: op("Sales", "เปิดกะ เงินเข้าออก ปิดกะ และอนุมัติ"),
      },
      "/franchisees": {
        get: op("Master", "แฟรนไชส์ซี"),
        post: op("Master", "สร้างแฟรนไชส์ซี"),
      },
      "/purchase-orders": {
        get: op("Purchase", "รายการใบสั่งซื้อ", {
          params: [
            q("status", "DRAFT|APPROVED|RECEIVED|CANCELLED"),
            q("outletId", "คลัง DC"),
          ],
        }),
        post: op(
          "Purchase",
          "สร้าง PO สินค้าสำเร็จ (unitCost ไม่ส่ง = ใช้ราคาซื้อของซัพพลายเออร์)",
          {
            body: {
              type: "object",
              required: ["supplierId", "outletId", "items"],
              properties: {
                supplierId: { type: "string" },
                outletId: { type: "string" },
                items: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      productId: { type: "string" },
                      qty: { type: "number" },
                      unitCost: { type: "number" },
                    },
                  },
                },
              },
            },
          },
        ),
      },
      "/purchase-orders/{id}": {
        get: op("Purchase", "รายละเอียด PO", { params: [idParam] }),
        patch: op("Purchase", "ยกเลิก PO (ก่อนรับเข้า)", { params: [idParam] }),
      },
      "/purchase-orders/{id}/approve": {
        patch: op("Purchase", "อนุมัติ PO (DRAFT → APPROVED)", {
          params: [idParam],
        }),
      },
      "/purchase-orders/{id}/receive": {
        post: op(
          "Purchase",
          "รับเข้าเป็น lot — บังคับ lotCode + expiry อนาคต · รับซ้ำ = 409",
          {
            params: [idParam],
            body: {
              type: "object",
              required: ["items"],
              properties: {
                items: { type: "array", items: ref("PoReceiveItem") },
              },
            },
          },
        ),
      },
      "/stock": {
        get: op("Stock", "ยอดรวมต่อสาขา×สินค้า (ธง low จากกฎ min)", {
          params: [q("outletId", "สาขา")],
        }),
      },
      "/stock/lots": {
        get: op("Stock", "ราย lot เรียงหมดอายุเก่าสุดก่อน", {
          params: [
            q("outletId", "สาขา"),
            q("productId", "สินค้า"),
            q("includeZero", "1 = รวม lot หมดเกลี้ยง"),
          ],
          returns: { type: "array", items: ref("StockLot") },
        }),
      },
      "/stock/movements": {
        get: op("Stock", "ประวัติ movement (อ้าง lot)", {
          params: [
            q("outletId", "สาขา"),
            q("productId", "สินค้า"),
            q("lotId", "ล็อต"),
          ],
        }),
      },
      "/stock/expiring": {
        get: op("Stock", "lot ใกล้หมดอายุ", {
          params: [q("withinDays", "default 5"), q("outletId", "สาขา")],
        }),
      },
      "/stock/adjust": {
        post: op("Stock", "ปรับสต๊อก — ต้องระบุ lot", {
          body: {
            type: "object",
            required: [
              "outletId",
              "productId",
              "lotId",
              "mode",
              "value",
              "reason",
            ],
            properties: {
              outletId: { type: "string" },
              productId: { type: "string" },
              lotId: { type: "string" },
              mode: { type: "string", enum: ["delta", "set"] },
              value: { type: "number" },
              reason: { type: "string" },
            },
          },
        }),
      },
      "/replenishment/rules": {
        get: op("Replenishment", "กฎ min/max", {
          params: [q("outletId", "สาขา")],
        }),
        post: op("Replenishment", "สร้างกฎ (max > min)", {
          body: ref("ReplenishmentRule"),
        }),
      },
      "/replenishment/rules/{id}": {
        put: op("Replenishment", "แก้กฎ", {
          params: [idParam],
          body: ref("ReplenishmentRule"),
        }),
        delete: op("Replenishment", "ลบกฎ", { params: [idParam] }),
      },
      "/replenishment/suggest": {
        get: op("Replenishment", "คำแนะนำเติม = max − คงเหลือ − ของกำลังมา", {
          params: [q("outletId", "สาขา (จำเป็นสำหรับ role ส่วนกลาง)")],
        }),
      },
      "/replenishment/generate": {
        post: op(
          "Replenishment",
          "ร่าง SR(AUTO) — ข้ามสินค้าที่มีใบขอค้าง · ไม่มีอะไรให้เติม = 422",
          {
            body: {
              type: "object",
              properties: {
                outletId: { type: "string" },
                items: { type: "array", items: ref("SaleItem") },
              },
            },
          },
        ),
      },
      "/stock-requests": {
        get: op("StockRequest", "ใบขอสินค้า (filter สถานะ/ที่มา)", {
          params: [
            q("status", "PENDING|CONVERTED|REJECTED|CANCELLED"),
            q("source", "MANUAL|AUTO"),
          ],
        }),
        post: op("StockRequest", "สาขาสร้างใบขอ (MANUAL)", {
          body: {
            type: "object",
            required: ["items"],
            properties: {
              outletId: { type: "string" },
              needByDate: { type: "string" },
              note: { type: "string" },
              items: { type: "array", items: ref("SaleItem") },
            },
          },
        }),
      },
      "/stock-requests/{id}/convert": {
        post: op("StockRequest", "DC อนุมัติเป็น DO(DRAFT) — แปลงซ้ำ = 409", {
          params: [idParam],
        }),
      },
      "/stock-requests/{id}/reject": {
        post: op("StockRequest", "DC ปฏิเสธ", { params: [idParam] }),
      },
      "/dispatch": {
        get: op("Dispatch", "ใบส่งสินค้า (scope: เห็นเฉพาะที่เกี่ยวกับสาขาตน)", {
          params: [q("status", "สถานะ")],
        }),
        post: op(
          "Dispatch",
          "สร้าง DO (ผูก tripId ได้เฉพาะรอบ PLANNED ของ DC เดียวกัน)",
          {
            body: {
              type: "object",
              required: ["fromHubId", "toOutletId", "items"],
              properties: {
                fromHubId: { type: "string" },
                toOutletId: { type: "string" },
                tripId: { type: "string" },
                note: { type: "string" },
                items: { type: "array", items: ref("SaleItem") },
              },
            },
          },
        ),
      },
      "/dispatch/{id}/dispatch": {
        patch: op("Dispatch", "ส่ง — ระบบหยิบ lot แบบ FEFO + บันทึก allocation", {
          params: [idParam],
          returns: {
            type: "object",
            properties: {
              status: { type: "string" },
              allocations: { type: "array", items: ref("LotAllocation") },
            },
          },
        }),
      },
      "/dispatch/{id}/receive": {
        post: op(
          "Dispatch",
          "สาขาตรวจรับ — ได้ lot เดิมอายุเดิม · ส่วนต่างเป็น WASTE ของ DC",
          {
            params: [idParam],
            body: {
              type: "object",
              required: ["items"],
              properties: {
                items: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      productId: { type: "string" },
                      qtyReceived: { type: "number" },
                    },
                  },
                },
              },
            },
          },
        ),
      },
      "/trips": {
        get: op("Trips", "รอบส่งทั้งหมด (scope)", {
          params: [q("status", "PLANNED|DEPARTED|COMPLETED|CANCELLED")],
        }),
        post: op("Trips", "สร้างรอบ + ผูก DO ร่าง", {
          body: {
            type: "object",
            required: ["routeName", "scheduledDate"],
            properties: {
              dcId: { type: "string" },
              routeName: { type: "string" },
              scheduledDate: { type: "string", format: "date" },
              driverName: { type: "string" },
              dispatchIds: { type: "array", items: { type: "string" } },
            },
          },
        }),
      },
      "/trips/{id}": {
        get: op("Trips", "รายละเอียดรอบ + DO ในรอบ", { params: [idParam] }),
        patch: op("Trips", "แก้รอบ/ผูก-ถอด DO (PLANNED เท่านั้น)", {
          params: [idParam],
        }),
      },
      "/trips/{id}/depart": {
        post: op(
          "Trips",
          "ออกรอบ — ส่ง DO ทุกรอบใน tx เดียว · ใบใดของไม่พอทั้งรอบไม่ออก (422)",
          { params: [idParam] },
        ),
      },
      "/trips/{id}/complete": {
        post: op("Trips", "จบรอบ — ทุกใบต้อง RECEIVED/CANCELLED", {
          params: [idParam],
        }),
      },
      "/trips/{id}/cancel": {
        patch: op("Trips", "ยกเลิกรอบ (PLANNED) — ถอด DO ออกก่อน", {
          params: [idParam],
        }),
      },
      "/sales": {
        get: op("Sales", "บิลขาย", {
          params: [q("orderType", "RETAIL|WHOLESALE"), q("outletId", "สาขา")],
        }),
        post: op(
          "Sales",
          "ขาย — ตัดสต๊อก FEFO · บล็อก lot หมดอายุ (422 LOT_EXPIRED)",
          {
            body: {
              type: "object",
              required: ["outletId", "items"],
              properties: {
                outletId: { type: "string" },
                expectedTotal: {
                  type: "number",
                  description: "ยอดยืนยันจาก preview จำเป็นสำหรับขายปลีก",
                },
                requestId: {
                  type: "string",
                  format: "uuid",
                  description: "จำเป็นสำหรับขายปลีก",
                },
                shiftId: { type: "string", description: "จำเป็นสำหรับขายปลีก" },
                orderType: { type: "string", enum: ["RETAIL", "WHOLESALE"] },
                customerId: { type: "string" },
                items: { type: "array", items: ref("SaleItem") },
                discount: { type: "number" },
                paymentMethod: {
                  type: "string",
                  enum: ["CASH", "TRANSFER", "CARD"],
                },
              },
            },
          },
        ),
      },
      "/sales/{id}/void": {
        post: op("Sales", "ยกเลิกบิล — คืนสต๊อกเข้า lot เดิม", {
          params: [idParam],
          body: {
            type: "object",
            required: ["reason"],
            properties: { reason: { type: "string" } },
          },
        }),
      },
      "/customers": {
        get: op("Sales", "ลูกค้าขายส่ง"),
        post: op("Sales", "สร้างลูกค้า"),
      },
      "/promotions": {
        get: op("Master", "โปรโมชั่น"),
        post: op("Master", "สร้างโปรโมชั่น"),
      },
      "/promotions/preview": { post: op("Sales", "คำนวณโปรก่อนขาย") },
      "/waste": {
        get: op("Stock", "บันทึกของเสีย"),
        post: op(
          "Stock",
          "บันทึกของเสีย — ระบุ lot หรือไม่ระบุ = FEFO · คิดต้นทุนจาก lot จริง",
          {
            body: {
              type: "object",
              required: ["outletId", "productId", "qty", "reason"],
              properties: {
                outletId: { type: "string" },
                productId: { type: "string" },
                lotId: { type: "string" },
                qty: { type: "number" },
                reason: { type: "string" },
              },
            },
          },
        ),
      },
      "/expenses": {
        get: op("Reports", "รายจ่าย"),
        post: op("Reports", "บันทึกรายจ่าย", {
          body: {
            type: "object",
            required: ["outletId", "category", "amount", "note"],
            properties: {
              outletId: { type: "string" },
              category: { type: "string" },
              amount: { type: "number" },
              note: { type: "string" },
            },
          },
        }),
      },
      "/reports/summary": {
        get: op("Reports", "KPI สาขา/เครือข่าย", {
          params: [
            q("outletId", "สาขา"),
            q("from", "ISO date"),
            q("to", "ISO date"),
          ],
        }),
      },
      "/reports/network": {
        get: op("Reports", "มุมมองเครือข่ายรายสาขา + lot ใกล้หมดอายุ"),
      },
      "/reports/executive": {
        get: op("Reports", "Executive cockpit (P&L/margin/insights)"),
      },
      "/reports/sales-trend": { get: op("Reports", "เทรนด์ยอดขายรายวัน") },
      "/reports/purchase-by-supplier": {
        get: op("Reports", "ยอดซื้อตามซัพพลายเออร์"),
      },
      "/reports/expiring": {
        get: op("Reports", "มูลค่าสินค้าใกล้หมดอายุ แยก DC/สาขา (รวมหมดอายุแล้ว)", {
          params: [q("days", "default 7"), q("outletId", "สาขา")],
        }),
      },
      "/reports/export": { post: op("Reports", "Export Excel (scope บังคับ)") },
      "/forecast/purchase": {
        get: op(
          "Forecast",
          "DC ควรสั่งอะไร เท่าไร จากรายใด (avg × (lead+7) + 12% − คงเหลือ − PO ค้าง)",
          { params: [q("dcId", "DC"), q("days", "basis วัน default 7")] },
        ),
      },
      "/forecast/replenishment": {
        get: op("Forecast", "แนะนำเติมรายสาขา", {
          params: [q("outletId", "สาขา")],
        }),
      },
      "/users": {
        get: op("Users", "รายชื่อผู้ใช้ (view=active|archived)"),
        post: op("Users", "สร้างบัญชี"),
      },
      "/users/{id}": {
        patch: op("Users", "แก้บัญชี/รีเซ็ตรหัส"),
        delete: op("Users", "soft delete (พักใช้งาน)"),
      },
      "/users/{id}/restore": {
        post: op("Users", "กู้คืนบัญชี", { params: [idParam] }),
      },
      "/roles": { get: op("Users", "บทบาท + สิทธิ์") },
      "/notifications": { get: op("System", "แจ้งเตือนตามบทบาท/ขอบเขต") },
      "/notifications/unread-count": { get: op("System", "จำนวนยังไม่อ่าน") },
      "/audit-logs": { get: op("System", "ประวัติกิจกรรม") },
      "/admin/console": {
        get: op("System", "System console + ตรวจ integrity (Stock = Σ lot)"),
      },
      "/import/products": {
        post: op("Master", "Import สินค้าจาก Excel (multipart file)"),
      },
      "/import/template/products": {
        get: op("Master", "ดาวน์โหลด template Excel"),
      },
      "/import/jobs": { get: op("Master", "ประวัติ import") },
    },
  };
}
