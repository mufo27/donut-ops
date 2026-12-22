/* eslint-disable no-console */
import {
  PrismaClient,
  OutletType,
  ItemType,
  MovementType,
  SaleType,
  CustomerType,
  NotifType,
  Severity,
  DispatchStatus,
  POStatus,
  PromoType,
  PromoScope,
} from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
let s = 7;
const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];
const between = (x: number, y: number) => x + rnd() * (y - x);

async function main() {
  console.log("Seeding DonutOps v2 (franchise network)...");
  await prisma.$transaction([
    prisma.saleOrderItem.deleteMany(),
    prisma.saleOrder.deleteMany(),
    prisma.customer.deleteMany(),
    prisma.dispatchOrderItem.deleteMany(),
    prisma.dispatchOrder.deleteMany(),
    prisma.stockRequestItem.deleteMany(),
    prisma.stockRequest.deleteMany(),
    prisma.batchMaterial.deleteMany(),
    prisma.productionBatch.deleteMany(),
    prisma.purchaseOrderItem.deleteMany(),
    prisma.purchaseOrder.deleteMany(),
    prisma.stockMovement.deleteMany(),
    prisma.stock.deleteMany(),
    prisma.recipeItem.deleteMany(),
    prisma.wasteLog.deleteMany(),
    prisma.expense.deleteMany(),
    prisma.promotion.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.notificationRead.deleteMany(),
    prisma.forecastLog.deleteMany(),
    prisma.importJob.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.product.deleteMany(),
    prisma.ingredient.deleteMany(),
    prisma.supplier.deleteMany(),
    prisma.category.deleteMany(),
    prisma.unit.deleteMany(),
    prisma.rolePermission.deleteMany(),
    prisma.permission.deleteMany(),
    prisma.user.deleteMany(),
    prisma.role.deleteMany(),
    prisma.outlet.deleteMany(),
    prisma.franchisee.deleteMany(),
  ]);

  const { PERMISSIONS, ROLE_PERMISSIONS } = await import("../src/lib/rbac");
  for (const key of PERMISSIONS)
    await prisma.permission.create({ data: { key } });
  const roleMap: Record<string, string> = {};
  for (const rn of Object.keys(ROLE_PERMISSIONS)) {
    const r = await prisma.role.create({ data: { name: rn, description: rn } });
    roleMap[rn] = r.id;
    const ps = await prisma.permission.findMany({
      where: { key: { in: ROLE_PERMISSIONS[rn] } },
    });
    await prisma.rolePermission.createMany({
      data: ps.map((p) => ({ roleId: r.id, permissionId: p.id })),
    });
  }

  // Franchisees
  const fSomchai = await prisma.franchisee.create({
    data: { name: "สมชาย ใจดี", phone: "081-1111111", province: "อุดรธานี" },
  });
  const fWipa = await prisma.franchisee.create({
    data: { name: "วิภา รักหวาน", phone: "089-3333333", province: "ขอนแก่น" },
  });

  // Outlets: hub เดียวที่อุดรธานี คุม 2 จังหวัด (อุดร + ขอนแก่น) จังหวัดละ 2 สาขา
  const hub = await prisma.outlet.create({
    data: {
      code: "HUB-UD",
      name: "ศูนย์ผลิตอุดรธานี",
      type: OutletType.PRODUCTION_HUB,
      province: "อุดรธานี",
      region: null,
      address: "6 ถ.อุดรดุษฎี 4 อ.เมือง",
    },
  });
  const u1 = await prisma.outlet.create({
    data: {
      code: "UD-01",
      name: "คีออส เซ็นทรัล อุดร",
      type: OutletType.KIOSK,
      province: "อุดรธานี",
      region: "อุดรธานี",
      hubId: hub.id,
      franchiseeId: fSomchai.id,
    },
  });
  const u2 = await prisma.outlet.create({
    data: {
      code: "UD-02",
      name: "ร้าน ตลาดบ้านห้วย",
      type: OutletType.SHOP,
      province: "อุดรธานี",
      region: "อุดรธานี",
      hubId: hub.id,
      franchiseeId: fSomchai.id,
    },
  });
  const k1 = await prisma.outlet.create({
    data: {
      code: "KK-01",
      name: "ร้าน เซ็นทรัล ขอนแก่น",
      type: OutletType.SHOP,
      province: "ขอนแก่น",
      region: "ขอนแก่น",
      hubId: hub.id,
      franchiseeId: fWipa.id,
    },
  });
  const k2 = await prisma.outlet.create({
    data: {
      code: "KK-02",
      name: "คีออส ตลาดต้นตาล",
      type: OutletType.KIOSK,
      province: "ขอนแก่น",
      region: "ขอนแก่น",
      hubId: hub.id,
      franchiseeId: fWipa.id,
    },
  });
  const outlets = [hub, u1, u2, k1, k2];

  // Units / Categories / Suppliers
  const uKg = await prisma.unit.create({ data: { name: "kg" } });
  const uG = await prisma.unit.create({ data: { name: "กรัม" } });
  const uL = await prisma.unit.create({ data: { name: "ลิตร" } });
  const uPiece = await prisma.unit.create({ data: { name: "ชิ้น" } });
  const uBox = await prisma.unit.create({ data: { name: "กล่อง" } });
  const cDonut = await prisma.category.create({ data: { name: "โดนัท" } });
  const supFlour = await prisma.supplier.create({
    data: { name: "โรงโม่แป้งอุดร", leadDays: 2 },
  });
  const supDairy = await prisma.supplier.create({
    data: { name: "แดรี่ฟาร์ม", leadDays: 1 },
  });
  const supCocoa = await prisma.supplier.create({
    data: { name: "โกโก้อิมพอร์ต", leadDays: 7 },
  });

  const ingDefs: [string, any, number, number, number][] = [
    ["แป้งสาลี", uKg, 32, 15, 180],
    ["น้ำตาล", uKg, 26, 10, 365],
    ["ยีสต์", uG, 0.18, 500, 90],
    ["นมสด", uL, 22, 20, 5],
    ["เนยสด", uKg, 180, 5, 30],
    ["ผงโกโก้", uKg, 240, 4, 240],
    ["ช็อกโกแลตคอมพาวด์", uKg, 260, 5, 120],
    ["สตรอว์เบอร์รีซอส", uKg, 150, 3, 60],
    ["กล่องใส่โดนัท", uBox, 4, 150, 999],
  ];
  const ing: Record<string, any> = {};
  for (const [name, unit, cost, reorder, shelf] of ingDefs) {
    ing[name] = await prisma.ingredient.create({
      data: {
        name,
        unitId: unit.id,
        costPerUnit: cost,
        reorderQty: reorder,
        shelfLifeDays: shelf,
      },
    });
  }

  // Products: retail ~10-35, wholesale ~9
  const pDefs: [string, string, any, number, number, [string, number][]][] = [
    [
      "D001",
      "โดนัทช็อกโกแลต",
      cDonut,
      10,
      9,
      [
        ["แป้งสาลี", 0.05],
        ["น้ำตาล", 0.01],
        ["ยีสต์", 2],
        ["นมสด", 0.02],
        ["เนยสด", 0.005],
        ["ผงโกโก้", 0.005],
        ["กล่องใส่โดนัท", 0.15],
      ],
    ],
    [
      "D002",
      "โดนัทสตรอว์เบอร์รี",
      cDonut,
      12,
      10,
      [
        ["แป้งสาลี", 0.05],
        ["น้ำตาล", 0.01],
        ["ยีสต์", 2],
        ["นมสด", 0.02],
        ["เนยสด", 0.005],
        ["สตรอว์เบอร์รีซอส", 0.005],
        ["กล่องใส่โดนัท", 0.15],
      ],
    ],
    [
      "D003",
      "โดนัทน้ำตาล",
      cDonut,
      10,
      8,
      [
        ["แป้งสาลี", 0.05],
        ["น้ำตาล", 0.02],
        ["ยีสต์", 2],
        ["นมสด", 0.02],
        ["เนยสด", 0.005],
        ["กล่องใส่โดนัท", 0.15],
      ],
    ],
    [
      "D004",
      "โดนัทคลาสสิก แพ็ก 6",
      cDonut,
      60,
      50,
      [
        ["แป้งสาลี", 0.3],
        ["น้ำตาล", 0.06],
        ["ยีสต์", 12],
        ["นมสด", 0.12],
        ["เนยสด", 0.03],
        ["กล่องใส่โดนัท", 1],
      ],
    ],
  ];
  const prod: Record<string, any> = {};
  for (const [sku, name, cat, retail, wholesale, recipe] of pDefs) {
    const p = await prisma.product.create({
      data: {
        sku,
        name,
        categoryId: cat.id,
        retailPrice: retail,
        wholesalePrice: wholesale,
      },
    });
    prod[sku] = p;
    for (const [ingName, qty] of recipe) {
      await prisma.recipeItem.create({
        data: {
          productId: p.id,
          ingredientId: ing[ingName].id,
          quantity: qty,
          unitId: ing[ingName].unitId,
        },
      });
    }
  }

  // Users
  const pw = await bcrypt.hash("123456", 8);
  // HQ_ADMIN = 1 คนเดียว, บทบาทอื่นมีหลายคน · EXECUTIVE = ผู้บริหาร (read-only ทั้งเครือข่าย)
  // region กำหนด scope ของ NETWORK_MANAGER (อีสาน / กลาง)
  type SeedUser = {
    email: string;
    first: string;
    last: string;
    role: string;
    outletId?: string | null;
    region?: string | null;
    phone: string;
    education: string;
    startDaysAgo: number;
    status?: "ACTIVE" | "RESIGNED" | "TERMINATED";
    endDaysAgo?: number;
    archivedDaysAgo?: number;
  };
  const daysAgo = (n: number) => new Date(Date.now() - n * 86400000);
  const users: SeedUser[] = [
    { email: "admin@donutops.test", first: "ณัฐพล", last: "ศรีอุดม", role: "HQ_ADMIN", phone: "0812345678", education: "ป.ตรี", startDaysAgo: 1500 },
    { email: "exec@donutops.test", first: "อานนท์", last: "กิตติวรกุล", role: "EXECUTIVE", phone: "0819401111", education: "ป.โท", startDaysAgo: 1560 },
    { email: "manager@donutops.test", first: "ปิยะพงษ์", last: "พงษ์ไพบูลย์", role: "NETWORK_MANAGER", region: "อุดรธานี", phone: "0812223344", education: "ป.ตรี", startDaysAgo: 1100 },
    { email: "manager2@donutops.test", first: "จันทร์เพ็ญ", last: "อินทร์อ่อน", role: "NETWORK_MANAGER", region: "ขอนแก่น", phone: "0845556677", education: "ป.ตรี", startDaysAgo: 700 },
    { email: "produce@donutops.test", first: "สมโภชน์", last: "ขันติโย", role: "HUB_PRODUCTION", outletId: hub.id, phone: "0867778899", education: "ปวส.", startDaysAgo: 1200 },
    { email: "produce2@donutops.test", first: "วรชัย", last: "มุลตรี", role: "HUB_PRODUCTION", outletId: hub.id, phone: "0861239876", education: "ปวช.", startDaysAgo: 420 },
    { email: "sm-ud-01@donutops.test", first: "วิไล", last: "จันทะคัด", role: "STORE_MANAGER", outletId: u1.id, phone: "0931112222", education: "ป.ตรี", startDaysAgo: 900 },
    { email: "sm-ud-02@donutops.test", first: "ประสิทธิ์", last: "บุญเรือง", role: "STORE_MANAGER", outletId: u2.id, phone: "0932223333", education: "ม.6 / เท่าเทียม", startDaysAgo: 640 },
    { email: "sm-kk-01@donutops.test", first: "กานดา", last: "ศรีวิชา", role: "STORE_MANAGER", outletId: k1.id, phone: "0943334444", education: "ป.ตรี", startDaysAgo: 520 },
    { email: "sm-kk-02@donutops.test", first: "ธีรพงษ์", last: "ทองแท้", role: "STORE_MANAGER", outletId: k2.id, phone: "0945556666", education: "ปวส.", startDaysAgo: 300 },
    { email: "cashier@donutops.test", first: "อรุณี", last: "ผิวใส", role: "CASHIER", outletId: u1.id, phone: "0987771122", education: "ม.6 / เท่าเทียม", startDaysAgo: 600 },
    { email: "cashier-ud-02@donutops.test", first: "กมลชนก", last: "ลีลา", role: "CASHIER", outletId: u2.id, phone: "0987772233", education: "ม.6 / เท่าเทียม", startDaysAgo: 380 },
    { email: "cashier-kk-01@donutops.test", first: "ศิริพร", last: "นาเมือง", role: "CASHIER", outletId: k1.id, phone: "0987773344", education: "ปวช.", startDaysAgo: 260 },
    { email: "cashier-kk-02@donutops.test", first: "บุญมี", last: "ตันเรือง", role: "CASHIER", outletId: k2.id, phone: "0987774455", education: "ม.6 / เท่าเทียม", startDaysAgo: 150 },
    { email: "account@donutops.test", first: "สุนิสา", last: "แสงจันทร์", role: "ACCOUNTANT", phone: "0421112222", education: "ป.ตรี", startDaysAgo: 1000 },
    // เคสลาออก: บัญชีเดิมยังอยู่เพื่ออ้างอิงประวัติ แต่ล็อกอินไม่ได้และไม่นับในกฎ 1 คน/บทบาท
    { email: "account2@donutops.test", first: "ทิพวรรณ", last: "จันดี", role: "ACCOUNTANT", phone: "0423334444", education: "ปวส.", startDaysAgo: 800, status: "RESIGNED", endDaysAgo: 45 },
    // เคสพักใช้งาน (soft delete): ซ่อนจากตารางผู้ใช้ปกติ ไปโผล่ในแท็บ "พักใช้งาน"
    { email: "cashier-ud-01-old@donutops.test", first: "จันทรา", last: "ศรีพรม", role: "CASHIER", outletId: u1.id, phone: "0981110000", education: "ม.6 / เท่าเทียม", startDaysAgo: 1300, archivedDaysAgo: 30 },
  ];
  const uMap: Record<string, string> = {};
  const smByOutlet: Record<string, string> = {};
  const cashierByOutlet: Record<string, string> = {};
  for (const s of users) {
    const status = s.status ?? "ACTIVE";
    const deletedAt =
      s.archivedDaysAgo != null ? daysAgo(s.archivedDaysAgo) : null;
    const u = await prisma.user.create({
      data: {
        email: s.email,
        firstName: s.first,
        lastName: s.last,
        name: `${s.first} ${s.last}`,
        phone: s.phone,
        education: s.education,
        startDate: daysAgo(s.startDaysAgo),
        endDate: s.endDaysAgo != null ? daysAgo(s.endDaysAgo) : null,
        status,
        deletedAt,
        passwordHash: pw,
        roleId: roleMap[s.role],
        outletId: s.outletId ?? null,
        region: s.region ?? null,
      },
    });
    const working = status === "ACTIVE" && !deletedAt;
    if (working && !uMap[s.role]) uMap[s.role] = u.id; // เก็บคนที่ยังทำงานอยู่เป็นหลัก
    if (working && s.role === "STORE_MANAGER" && s.outletId)
      smByOutlet[s.outletId] = u.id;
    if (working && s.role === "CASHIER" && s.outletId && !cashierByOutlet[s.outletId])
      cashierByOutlet[s.outletId] = u.id;
  }
  for (const o of [u1, u2, k1, k2])
    if (!cashierByOutlet[o.id]) cashierByOutlet[o.id] = uMap.CASHIER;

  // Stock: ingredients at hub, products at outlets
  const hubIng: Record<string, number> = {
    แป้งสาลี: 60,
    น้ำตาล: 40,
    ยีสต์: 5000,
    นมสด: 18,
    เนยสด: 12,
    ผงโกโก้: 3.2,
    ช็อกโกแลตคอมพาวด์: 8,
    สตรอว์เบอร์รีซอส: 4,
    กล่องใส่โดนัท: 1500,
  };
  for (const [name, qty] of Object.entries(hubIng)) {
    const shelf = ing[name].shelfLifeDays;
    const expSoon = ["นมสด", "เนยสด"].includes(name);
    const expiry = new Date(
      Date.now() +
      (expSoon ? Math.floor(between(1, 3)) : Math.floor(between(20, shelf))) *
      86400000,
    );
    await prisma.stock.create({
      data: {
        outletId: hub.id,
        itemType: ItemType.INGREDIENT,
        ingredientId: ing[name].id,
        qty,
        expiryDate: expiry,
      },
    });
    await prisma.stockMovement.create({
      data: {
        outletId: hub.id,
        itemType: ItemType.INGREDIENT,
        ingredientId: ing[name].id,
        qty,
        type: MovementType.IN,
        refType: "INIT",
        userId: uMap.HQ_ADMIN,
        expiryDate: expiry,
      },
    });
  }
  // product stock at outlets (from prior dispatch)
  const spokeOutlets = [u1, u2, k1, k2];
  for (const o of spokeOutlets) {
    for (const sku of ["D001", "D002", "D003"]) {
      const qty = Math.floor(between(20, 60));
      await prisma.stock.create({
        data: {
          outletId: o.id,
          itemType: ItemType.PRODUCT,
          productId: prod[sku].id,
          qty,
        },
      });
      await prisma.stockMovement.create({
        data: {
          outletId: o.id,
          itemType: ItemType.PRODUCT,
          productId: prod[sku].id,
          qty,
          type: MovementType.TRANSFER_IN,
          refType: "DO",
          userId: uMap.HUB_PRODUCTION,
          note: "รับจากศูนย์ผลิต",
        },
      });
    }
  }

  // Promotions (เฉพาะโดนัท)
  await prisma.promotion.create({
    data: {
      name: "ซื้อ 10 แถม 1 (โดนัท)",
      type: PromoType.BUY_X_GET_Y,
      scope: PromoScope.CATEGORY,
      scopeId: cDonut.id,
      buyQty: 10,
      getQty: 1,
      active: true,
    },
  });

  // Customers (wholesale)
  const custReseller = await prisma.customer.create({
    data: {
      name: "ร้านกาแฟพี่แดง",
      type: CustomerType.RESELLER,
      phone: "089-2222222",
      defaultTier: "WHOLESALE",
    },
  });
  const custEvent = await prisma.customer.create({
    data: { name: "งานเลี้ยงบริษัท Udon Corp", type: CustomerType.EVENT },
  });

  // Sales history 60 days (retail at outlets + some wholesale) — มีเทรนด์โตเพื่อให้เทียบช่วงก่อนหน้าสมจริง
  const now = new Date();
  let seq = 0;
  // Buffer แล้วเขียนแบบ batch (createMany) — สำคัญมากตอน seed ไป DB ภายนอก (Neon)
  // เพราะ create ทีละรายการ = ~12,000 round-trip ผ่านเน็ต จะช้า/timeout
  let idc = 0;
  const nid = (p: string) =>
    `${p}${(++idc).toString(36)}${Math.random().toString(36).slice(2, 9)}`;
  const saleRows: any[] = [];
  const saleItemRows: any[] = [];
  const weights: Record<string, number> = {
    D001: 1.5,
    D002: 1.1,
    D003: 1.0,
    D004: 0.5,
  };
  for (let d = 60; d >= 0; d--) {
    const day = new Date(now);
    day.setDate(now.getDate() - d);
    const dow = day.getDay();
    const weekend = dow === 0 || dow === 6 ? 1.5 : 1;
    const ramp = 1 + ((60 - d) / 60) * 0.3; // เทรนด์รวมทั้งเครือข่าย (โต ~+15% เทียบช่วงก่อน)
    for (const o of spokeOutlets) {
      const growth = o.id === k1.id ? ramp * (1 + ((60 - d) / 60) * 0.4) : ramp; // เซ็นทรัลขอนแก่นโตเด่น
      const n = Math.floor(between(12, 26) * weekend * growth);
      for (let i = 0; i < n; i++) {
        const hour = pick([8, 8, 9, 12, 12, 13, 13, 17, 18]);
        const dt = new Date(day);
        dt.setHours(hour, Math.floor(between(0, 59)), 0, 0);
        const chosen = Object.keys(prod).filter(() => rnd() < 0.4);
        const items = (chosen.length ? chosen : [pick(Object.keys(prod))]).map(
          (sku) => {
            const p = prod[sku];
            const q = Math.max(
              1,
              Math.floor(between(1, 3) * (weights[sku] ?? 1)),
            );
            return {
              productId: p.id,
              qty: q,
              unitPrice: Number(p.retailPrice),
              lineTotal: q * Number(p.retailPrice),
            };
          },
        );
        const subtotal = items.reduce((a, b) => a + b.lineTotal, 0);
        const oid = nid("so");
        saleRows.push({
          id: oid,
          code: `INV-${dt.toISOString().slice(0, 10).replace(/-/g, "")}-${String(++seq).padStart(5, "0")}`,
          outletId: o.id,
          cashierId: cashierByOutlet[o.id],
          orderType: SaleType.RETAIL,
          subtotal,
          discount: 0,
          total: subtotal,
          status: "PAID",
          paymentMethod: pick(["CASH", "CASH", "TRANSFER", "CARD"]),
          createdAt: dt,
        });
        for (const it of items) saleItemRows.push({ id: nid("si"), orderId: oid, ...it });
      }
      // wholesale occasionally
      if (d % 6 === 0 && o.id === hub.id) {
        /* handled below */
      }
    }
    if (d % 5 === 0) {
      const items = [
        {
          productId: prod["D004"].id,
          qty: 20,
          unitPrice: Number(prod["D004"].wholesalePrice),
          lineTotal: 20 * Number(prod["D004"].wholesalePrice),
        },
      ];
      const total = items[0].lineTotal;
      const oid = nid("ws");
      saleRows.push({
        id: oid,
        code: `WS-${String(++seq).padStart(5, "0")}`,
        outletId: hub.id,
        cashierId: uMap.HUB_PRODUCTION,
        orderType: SaleType.WHOLESALE,
        customerId: pick([custReseller.id, custEvent.id]),
        subtotal: total,
        discount: 0,
        total,
        status: "PAID",
        paymentMethod: "TRANSFER",
        createdAt: new Date(now.getTime() - d * 86400000),
      });
      for (const it of items) saleItemRows.push({ id: nid("wi"), orderId: oid, ...it });
    }
  }

  const chunk = <T,>(arr: T[], n: number): T[][] => {
    const out: T[][] = [];
    for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
    return out;
  };
  for (const c of chunk(saleRows, 500))
    await prisma.saleOrder.createMany({ data: c });
  for (const c of chunk(saleItemRows, 800))
    await prisma.saleOrderItem.createMany({ data: c });

  // Dispatch orders: several RECEIVED history + pending
  let dseq = 0;
  for (const o of spokeOutlets) {
    for (let k = 0; k < 2; k++) {
      const items = ["D001", "D002", "D003"].map((sku) => ({
        productId: prod[sku].id,
        qty: Math.floor(between(20, 40)),
        qtyReceived: Math.floor(between(20, 40)),
      }));
      await prisma.dispatchOrder.create({
        data: {
          code: `DO-${String(++dseq).padStart(5, "0")}`,
          fromHubId: hub.id,
          toOutletId: o.id,
          status: DispatchStatus.RECEIVED,
          createdBy: uMap.HUB_PRODUCTION,
          dispatchedBy: uMap.HUB_PRODUCTION,
          receivedBy: smByOutlet[o.id] ?? uMap.STORE_MANAGER,
          dispatchedAt: new Date(now.getTime() - (k + 1) * 86400000),
          receivedAt: new Date(now.getTime() - k * 86400000),
          items: { create: items },
        },
      });
    }
  }
  // pending dispatch (รอส่ง) สำหรับ badge/forecast
  await prisma.dispatchOrder.create({
    data: {
      code: `DO-${String(++dseq).padStart(5, "0")}`,
      fromHubId: hub.id,
      toOutletId: u1.id,
      status: DispatchStatus.DRAFT,
      createdBy: uMap.HUB_PRODUCTION,
      items: {
        create: [
          { productId: prod["D001"].id, qty: 40 },
          { productId: prod["D002"].id, qty: 25 },
        ],
      },
    },
  });
  await prisma.dispatchOrder.create({
    data: {
      code: `DO-${String(++dseq).padStart(5, "0")}`,
      fromHubId: hub.id,
      toOutletId: k2.id,
      status: DispatchStatus.DISPATCHED,
      createdBy: uMap.HUB_PRODUCTION,
      dispatchedBy: uMap.HUB_PRODUCTION,
      dispatchedAt: new Date(),
      items: { create: [{ productId: prod["D003"].id, qty: 30 }] },
    },
  });

  // Stock Requests: สาขาสั่งสินค้าจาก hub (PENDING ให้ hub แปลง) + 1 ใบแปลงแล้ว
  await prisma.stockRequest.create({
    data: {
      code: "SR-00001",
      outletId: u1.id,
      hubId: hub.id,
      status: "PENDING",
      createdBy: smByOutlet[u1.id],
      note: "ของใกล้หมด เสาร์-อาทิตย์",
      needByDate: new Date(now.getTime() + 86400000),
      items: {
        create: [
          { productId: prod["D001"].id, qty: 40 },
          { productId: prod["D002"].id, qty: 20 },
        ],
      },
    },
  });
  await prisma.stockRequest.create({
    data: {
      code: "SR-00002",
      outletId: k1.id,
      hubId: hub.id,
      status: "PENDING",
      createdBy: smByOutlet[k1.id],
      items: { create: [{ productId: prod["D003"].id, qty: 30 }] },
    },
  });
  await prisma.stockRequest.create({
    data: {
      code: "SR-00003",
      outletId: k2.id,
      hubId: hub.id,
      status: "CONVERTED",
      createdBy: smByOutlet[k2.id],
      handledAt: new Date(now.getTime() - 86400000),
      handledBy: uMap.HUB_PRODUCTION,
      items: {
        create: [{ productId: prod["D001"].id, qty: 25, qtyApproved: 25 }],
      },
    },
  });

  // Production batches at hub
  for (const sku of ["D001", "D002", "D003"]) {
    await prisma.productionBatch.create({
      data: {
        code: `BATCH-${sku}`,
        outletId: hub.id,
        productId: prod[sku].id,
        qtyProduced: 120,
        costTotal: 120 * Number(prod[sku].retailPrice) * 0.4,
        producedBy: uMap.HUB_PRODUCTION,
        createdAt: new Date(now.getTime() - between(0, 3) * 86400000),
      },
    });
  }
  // hub PRODUCT stock (จากที่ผลิต) — จำเป็นต่อการส่งให้สาขา (hub-and-spoke)
  for (const sku of ["D001", "D002", "D003", "D004"]) {
    const qty = Math.floor(between(150, 400));
    await prisma.stock.create({
      data: {
        outletId: hub.id,
        itemType: ItemType.PRODUCT,
        productId: prod[sku].id,
        qty,
      },
    });
    await prisma.stockMovement.create({
      data: {
        outletId: hub.id,
        itemType: ItemType.PRODUCT,
        productId: prod[sku].id,
        qty,
        type: MovementType.PRODUCE_IN,
        refType: "BATCH",
        userId: uMap.HUB_PRODUCTION,
        note: "ผลิตเข้าคลังกลาง",
      },
    });
  }

  // Waste: kiosk central waste สูง (story)
  for (let i = 0; i < 10; i++) {
    const o = i < 6 ? u1 : pick(spokeOutlets);
    const p = prod[pick(["D001", "D002"])];
    const qty = Math.floor(between(3, 14));
    await prisma.wasteLog.create({
      data: {
        outletId: o.id,
        itemType: ItemType.PRODUCT,
        productId: p.id,
        qty,
        cost: qty * Number(p.retailPrice) * 0.4,
        reason: pick(["หมดอายุหน้าร้าน", "ส่งเกิน", "เสียหายระหว่างขนส่ง"]),
        userId: cashierByOutlet[o.id] ?? uMap.HUB_PRODUCTION,
        createdAt: new Date(now.getTime() - between(0, 20) * 86400000),
      },
    });
  }

  // Purchase orders (hub)
  const po1 = await prisma.purchaseOrder.create({
    data: {
      code: "PO-2026-000001",
      supplierId: supDairy.id,
      outletId: hub.id,
      status: POStatus.RECEIVED,
      totalCost: 40 * 22,
      createdBy: uMap.HUB_PRODUCTION,
      approvedBy: uMap.NETWORK_MANAGER,
      receivedAt: new Date(now.getTime() - 2 * 86400000),
      items: {
        create: [{ ingredientId: ing["นมสด"].id, qty: 40, unitCost: 22 }],
      },
    },
  });
  await prisma.purchaseOrder.create({
    data: {
      code: "PO-2026-000002",
      supplierId: supCocoa.id,
      outletId: hub.id,
      status: POStatus.APPROVED,
      totalCost: 10 * 240,
      createdBy: uMap.HUB_PRODUCTION,
      approvedBy: uMap.NETWORK_MANAGER,
      items: {
        create: [{ ingredientId: ing["ผงโกโก้"].id, qty: 10, unitCost: 240 }],
      },
    },
  });
  await prisma.purchaseOrder.create({
    data: {
      code: "PO-2026-000003",
      supplierId: supFlour.id,
      outletId: hub.id,
      status: POStatus.DRAFT,
      totalCost: 30 * 32,
      createdBy: uMap.HUB_PRODUCTION,
      items: {
        create: [{ ingredientId: ing["แป้งสาลี"].id, qty: 30, unitCost: 32 }],
      },
    },
  });

  // Expenses: รายจ่ายรายสาขา (บัญชีบันทึก) — ใช้ใน P&L
  const expensePlan: [string, number, string][] = [
    ["ค่าเช่าพื้นที่", 4500, "ค่าเช่ารายเดือน"],
    ["ค่าไฟฟ้า", 1800, "เดือนปัจจุบัน"],
    ["ค่าแรงพนักงาน", 9000, "เงินเดือนพนักงานร้าน"],
    ["ค่าขนส่ง", 900, "รับของจากศูนย์ผลิต"],
  ];
  for (const o of [...spokeOutlets, hub]) {
    for (const [category, amount, note] of expensePlan) {
      await prisma.expense.create({
        data: {
          outletId: o.id,
          category,
          amount: o.type === "PRODUCTION_HUB" ? amount * 1.6 : amount,
          note,
          date: new Date(now.getTime() - Math.floor(between(1, 25)) * 86400000),
          userId: uMap.ACCOUNTANT,
        },
      });
    }
  }

  // Notifications — กำหนดสาขา + บทบาทเป้าหมาย (ไม่ใช่ broadcast ให้ทุกคน)
  await prisma.notification.create({
    data: {
      type: NotifType.LOW_STOCK,
      severity: Severity.WARN,
      outletId: hub.id,
      roles: ["HUB_PRODUCTION", "HQ_ADMIN"],
      title: "วัตถุดิบใกล้หมด: ผงโกโก้",
      body: "คงเหลือ 3.2 kg (จุดสั่งซื้อ 4)",
      refType: "INGREDIENT",
      refId: ing["ผงโกโก้"].id,
    },
  });
  await prisma.notification.create({
    data: {
      type: NotifType.EXPIRING,
      severity: Severity.CRITICAL,
      outletId: hub.id,
      roles: ["HUB_PRODUCTION", "HQ_ADMIN", "EXECUTIVE"],
      title: "นมสดใกล้หมดอายุ",
      body: "หมดอายุใน 2 วัน",
      refType: "INGREDIENT",
      refId: ing["นมสด"].id,
    },
  });
  await prisma.notification.create({
    data: {
      type: NotifType.PO_PENDING,
      severity: Severity.WARN,
      outletId: hub.id,
      roles: ["HUB_PRODUCTION", "HQ_ADMIN"],
      title: "ใบสั่งสินค้ารออนุมัติ: SR-00001",
      body: "คีออส เซ็นทรัล อุดร สั่ง 60 ชิ้น",
      refType: "STOCK_REQUEST",
      refId: "SR-00001",
    },
  });
  await prisma.notification.create({
    data: {
      type: NotifType.DO_PENDING,
      severity: Severity.INFO,
      outletId: u1.id,
      roles: ["STORE_MANAGER", "CASHIER", "NETWORK_MANAGER", "HQ_ADMIN"],
      title: "รอตรวจรับ: DO-00011",
      body: "ศูนย์ผลิตส่งสินค้ามา 65 ชิ้น กรุณาตรวจรับ",
      refType: "DO",
      refId: "draft",
    },
  });
  await prisma.notification.create({
    data: {
      type: NotifType.PO_PENDING,
      severity: Severity.WARN,
      outletId: null,
      roles: ["NETWORK_MANAGER", "ACCOUNTANT", "HQ_ADMIN"],
      title: "ใบจัดซื้อรออนุมัติ: PO-00004",
      body: "ศูนย์ผลิตอุดรธานี รออนุมัติสั่งซื้อวัตถุดิบ",
      refType: "PO",
      refId: "pending",
    },
  });

  console.log(
    `Seed v2 done: ${seq} sales, ${dseq} dispatches, ${outlets.length} outlets.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
