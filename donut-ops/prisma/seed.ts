import { canSeed } from "../src/lib/runtime";
/* Seed v3 — โมเดลศูนย์กระจายสินค้า (DC) แบบ 7-11
   ข้อมูลเริ่มต้นสำหรับ Deploy และ Local:
   - คงข้อมูล Master บัญชีผู้ใช้งาน สิทธิ์ แฟรนไชส์ และสาขาเดิมไว้ (ถ้ายังไม่มีจะสร้างค่าเริ่มต้นให้)
   - ล้างเฉพาะข้อมูลสินค้า สต๊อก และรายการเคลื่อนไหวเดิม แล้วสร้างชุดข้อมูลย้อนหลัง 7 วัน
   - สินค้า 3 หมวดหลัก: เครื่องดื่ม, ขนมขบเคี้ยว, บะหมี่กึ่งสำเร็จรูป (28 SKU)
   รัน: npx tsx prisma/seed.ts */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// PRNG แบบ deterministic (seed=7) ให้ข้อมูลสม่ำเสมอทุกรัน
function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(7);
const ri = (min: number, max: number) =>
  Math.floor(rnd() * (max - min + 1)) + min;
const pick = <T>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)];
const DAY = 86400000;
const now = Date.now();
const daysFromNow = (d: number) => new Date(now + d * DAY);
const dateKey = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
const round2 = (n: number) => Math.round(n * 100) / 100;

async function main() {
  if (!canSeed(process.env)) throw new Error("Seed target rejected");

  if (process.env.BRANCHFLOW_ENV !== "demo") {
    console.log(
      "seed v3: ล้างข้อมูลสินค้า สต๊อก และรายการเดิม (คงไว้ซึ่งบัญชีผู้ใช้ สิทธิ์ สาขา แฟรนไชส์)...",
    );
    await prisma.$transaction([
      prisma.cashEntry.deleteMany(),
      prisma.notificationRead.deleteMany(),
      prisma.notification.deleteMany(),
      prisma.auditLog.deleteMany(),
      prisma.forecastLog.deleteMany(),
      prisma.importJob.deleteMany(),
      prisma.expense.deleteMany(),
      prisma.wasteLog.deleteMany(),
      prisma.saleOrderItem.deleteMany(),
      prisma.saleOrder.deleteMany(),
      prisma.cashShift.deleteMany(),
      prisma.customer.deleteMany(),
      prisma.promotion.deleteMany(),
      prisma.stockRequestItem.deleteMany(),
      prisma.stockRequest.deleteMany(),
      prisma.dispatchOrderItem.deleteMany(),
      prisma.dispatchOrder.deleteMany(),
      prisma.deliveryTrip.deleteMany(),
      prisma.purchaseOrderItem.deleteMany(),
      prisma.purchaseOrder.deleteMany(),
      prisma.stockMovement.deleteMany(),
      prisma.stockLot.deleteMany(),
      prisma.stock.deleteMany(),
      prisma.replenishmentRule.deleteMany(),
      prisma.supplierProduct.deleteMany(),
      prisma.product.deleteMany(),
      prisma.category.deleteMany(),
      prisma.unit.deleteMany(),
      prisma.supplier.deleteMany(),
      prisma.documentCounter.deleteMany(),
    ]);
  }

  // ===== บทบาท/สิทธิ์ (จาก lib/rbac — ซิงก์แบบไม่ลบข้อมูลเดิม) =====
  const { PERMISSIONS, ROLE_PERMISSIONS, ROLE_LABELS } =
    await import("../src/lib/rbac");

  for (const key of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key },
      update: {},
      create: { key },
    });
  }
  const perms = await prisma.permission.findMany();
  const permId = new Map(perms.map((p) => [p.key, p.id]));

  for (const [roleName, keys] of Object.entries(ROLE_PERMISSIONS)) {
    const role = await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: {
        name: roleName,
        description: ROLE_LABELS[roleName] ?? roleName,
      },
    });
    for (const k of keys) {
      const pid = permId.get(k);
      if (!pid) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: pid } },
        update: {},
        create: { roleId: role.id, permissionId: pid },
      });
    }
  }
  const roles = await prisma.role.findMany();
  const roleId = new Map(roles.map((r) => [r.name, r.id]));

  // ===== เครือข่าย (คงข้อมูลเดิมถ้ามีอยู่แล้ว) =====
  const fr1 = await prisma.franchisee.upsert({
    where: { id: "fr_ud" },
    update: {},
    create: {
      id: "fr_ud",
      name: "แฟรนไชส์ซี อุดรธานี (คุณวิไล)",
      province: "อุดรธานี",
      phone: "0812345601",
    },
  });
  const fr2 = await prisma.franchisee.upsert({
    where: { id: "fr_kk" },
    update: {},
    create: {
      id: "fr_kk",
      name: "แฟรนไชส์ซี ขอนแก่น (คุณกานดา)",
      province: "ขอนแก่น",
      phone: "0812345602",
    },
  });

  const dcDefault = await prisma.outlet.findFirst({
    where: { type: "DISTRIBUTION_CENTER" },
  });
  const dc =
    dcDefault ??
    (await prisma.outlet.upsert({
      where: { code: "DC-UD" },
      update: {},
      create: {
        id: "out_dc",
        code: "DC-UD",
        name: "ศูนย์กระจายสินค้าอุดรธานี",
        type: "DISTRIBUTION_CENTER",
        province: "อุดรธานี",
        region: null,
        address: "นิคมอุตสาหกรรมอุดรธานี",
      },
    }));

  const outletDefs = [
    {
      id: "out_ud1",
      code: "UD-01",
      name: "คีออส เซ็นทรัลอุดร",
      type: "KIOSK" as const,
      province: "อุดรธานี",
      region: "อุดรธานี",
      franchiseeId: fr1.id,
    },
    {
      id: "out_ud2",
      code: "UD-02",
      name: "ร้าน ตลาดบ้านห้วย",
      type: "SHOP" as const,
      province: "อุดรธานี",
      region: "อุดรธานี",
      franchiseeId: fr1.id,
    },
    {
      id: "out_kk1",
      code: "KK-01",
      name: "คีออส เซ็นทรัลขอนแก่น",
      type: "KIOSK" as const,
      province: "ขอนแก่น",
      region: "ขอนแก่น",
      franchiseeId: fr2.id,
    },
    {
      id: "out_kk2",
      code: "KK-02",
      name: "ร้าน EXTRA ตลาดต้นตาล",
      type: "EXTRA" as const,
      province: "ขอนแก่น",
      region: "ขอนแก่น",
      franchiseeId: fr2.id,
    },
  ];
  for (const o of outletDefs) {
    await prisma.outlet.upsert({
      where: { code: o.code },
      update: {},
      create: { ...o, hubId: dc.id },
    });
  }
  const allStores = await prisma.outlet.findMany({
    where: { type: { not: "DISTRIBUTION_CENTER" }, active: true },
    orderBy: { code: "asc" },
  });
  const spokes = allStores.map((o) => o.id);
  const storeCodeById = new Map(allStores.map((o) => [o.id, o.code]));

  // ===== ผู้ใช้ (คงบัญชีเดิมทั้งหมด; สร้างเฉพาะที่ยังไม่มี) =====
  const hash = await bcrypt.hash("123456", 10);
  const userDefs: [
    string,
    string,
    string,
    string,
    string | null,
    string | null,
    string?,
    string?,
  ][] = [
    ["admin@donutops.test", "ณัฐพล ศรีอุดม", "HQ_ADMIN", "0810000001", null, null],
    [
      "exec@donutops.test",
      "อานนท์ กิตติวรกุล",
      "EXECUTIVE",
      "0810000002",
      null,
      null,
    ],
    [
      "account@donutops.test",
      "สุนิสา แสงจันทร์",
      "ACCOUNTANT",
      "0810000003",
      null,
      null,
    ],
    [
      "account2@donutops.test",
      "บัญชี สำรอง",
      "ACCOUNTANT",
      "0810000004",
      null,
      null,
      "RESIGNED",
    ],
    [
      "produce@donutops.test",
      "สมโภชน์ ขันติโย",
      "DC_STAFF",
      "0810000005",
      dc.id,
      null,
    ],
    [
      "produce2@donutops.test",
      "สายันต์ โสภา",
      "DC_STAFF",
      "0810000006",
      dc.id,
      null,
    ],
    [
      "manager@donutops.test",
      "ปิยะพงษ์ พงษ์ไพบูลย์",
      "NETWORK_MANAGER",
      "0810000007",
      null,
      "อุดรธานี",
    ],
    [
      "manager2@donutops.test",
      "จันทร์เพ็ญ อินทร์อ่อน",
      "NETWORK_MANAGER",
      "0810000008",
      null,
      "ขอนแก่น",
    ],
    [
      "sm-ud-01@donutops.test",
      "วิไล จันทะคัด",
      "STORE_MANAGER",
      "0810000011",
      "out_ud1",
      null,
    ],
    [
      "cashier@donutops.test",
      "อรุณี ผิวใส",
      "CASHIER",
      "0810000012",
      "out_ud1",
      null,
    ],
    [
      "sm-ud-02@donutops.test",
      "ประสิทธิ์ บุญเรือง",
      "STORE_MANAGER",
      "0810000013",
      "out_ud2",
      null,
    ],
    [
      "cashier-ud-02@donutops.test",
      "กมลชนก ลีลา",
      "CASHIER",
      "0810000014",
      "out_ud2",
      null,
    ],
    [
      "sm-kk-01@donutops.test",
      "กานดา ศรีวิชา",
      "STORE_MANAGER",
      "0810000015",
      "out_kk1",
      null,
    ],
    [
      "cashier-kk-01@donutops.test",
      "ศิริพร นาเมือง",
      "CASHIER",
      "0810000016",
      "out_kk1",
      null,
    ],
    [
      "sm-kk-02@donutops.test",
      "ธีรพงษ์ ทองแท้",
      "STORE_MANAGER",
      "0810000017",
      "out_kk2",
      null,
    ],
    [
      "cashier-kk-02@donutops.test",
      "บุญมี ตันเรือง",
      "CASHIER",
      "0810000018",
      "out_kk2",
      null,
    ],
    [
      "cashier-old@donutops.test",
      "พนักงาน พักใช้งาน",
      "CASHIER",
      "0810000019",
      "out_ud1",
      null,
      "TERMINATED",
      "deleted",
    ],
  ];
  for (const [
    email,
    name,
    role,
    phone,
    outletId,
    region,
    status,
    deleted,
  ] of userDefs) {
    const [firstName, ...rest] = name.split(" ");
    const validOutletId =
      outletId &&
      (outletId === dc.id || spokes.includes(outletId))
        ? outletId
        : outletId
          ? (spokes[0] ?? null)
          : null;
    await prisma.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        name,
        firstName,
        lastName: rest.join(" "),
        phone,
        education: "ปวส./ปริญญาตรี",
        startDate: daysFromNow(-ri(200, 900)),
        status: (status as any) ?? "ACTIVE",
        deletedAt: deleted ? daysFromNow(-30) : null,
        endDate: status ? daysFromNow(-20) : null,
        passwordHash: hash,
        roleId: roleId.get(role)!,
        outletId: validOutletId,
        region,
      },
    });
  }

  const users = await prisma.user.findMany({ include: { role: true } });
  const findUserByRole = (roleName: string, outletId?: string) =>
    users.find(
      (u) =>
        u.role.name === roleName &&
        u.status === "ACTIVE" &&
        !u.deletedAt &&
        (!outletId || u.outletId === outletId),
    ) ??
    users.find(
      (u) => u.role.name === roleName && u.status === "ACTIVE" && !u.deletedAt,
    ) ??
    users[0];

  const adminUser = findUserByRole("HQ_ADMIN");
  const dcUser = findUserByRole("DC_STAFF", dc.id);
  const managerUser = findUserByRole("NETWORK_MANAGER");
  const accountUser = findUserByRole("ACCOUNTANT");

  const smOf: Record<string, string> = {};
  const cashierOf: Record<string, string> = {};
  for (const oid of spokes) {
    smOf[oid] = findUserByRole("STORE_MANAGER", oid).id;
    cashierOf[oid] = findUserByRole("CASHIER", oid).id;
  }

  // ===== Master สินค้า: 3 หมวดหลัก =====
  for (const name of [
    "ชิ้น",
    "ซอง",
    "แพ็ค",
    "ลัง",
    "ขวด",
    "กระป๋อง",
    "กล่อง",
    "ถ้วย",
  ]) {
    await prisma.unit.create({ data: { name } });
  }

  const catDefs = ["เครื่องดื่ม", "ขนมขบเคี้ยว", "บะหมี่กึ่งสำเร็จรูป"];
  for (let i = 0; i < catDefs.length; i++) {
    await prisma.category.create({
      data: { id: `cat_${i}`, name: catDefs[i] },
    });
  }

  const supDefs = [
    {
      id: "sup_drink",
      name: "บริษัท สดชื่นเบฟเวอเรจ จำกัด",
      leadDays: 2,
      phone: "042111001",
    },
    {
      id: "sup_snack",
      name: "บริษัท สยามสแน็คฟู้ด จำกัด",
      leadDays: 3,
      phone: "042111002",
    },
    {
      id: "sup_noodle",
      name: "บริษัท ไทยนู้ดเดิลอินดัสตรี จำกัด",
      leadDays: 2,
      phone: "042111003",
    },
    {
      id: "sup_multi",
      name: "บริษัท คล่องตัวเทรดดิ้ง จำกัด",
      leadDays: 3,
      phone: "042111004",
    },
  ];
  for (const s of supDefs) {
    await prisma.supplier.create({ data: s });
  }

  // สินค้า 28 SKU: [sku, ชื่อ, หมวด(0=เครื่องดื่ม,1=ขนมขบเคี้ยว,2=บะหมี่กึ่งสำเร็จรูป), ทุน, ปลีก, ส่ง, แพ็ค, อายุ(วัน), ซัพพลายเออร์]
  const productDefs: [
    string,
    string,
    number,
    number,
    number,
    number,
    number,
    number,
    string,
  ][] = [
    // เครื่องดื่ม (10 SKU)
    ["K001", "น้ำดื่ม 600 มล.", 0, 4, 7, 6, 12, 365, "sup_drink"],
    ["K002", "น้ำดื่ม 1.5 ลิตร", 0, 7, 12, 10, 6, 365, "sup_drink"],
    ["K003", "ชาเขียวรสต้นตำรับ 500 มล.", 0, 11, 20, 17, 12, 270, "sup_drink"],
    ["K004", "กาแฟกระป๋อง 180 มล.", 0, 10, 18, 15, 12, 365, "sup_drink"],
    ["K005", "นมถั่วเหลือง 300 มล.", 0, 8, 14, 12, 12, 180, "sup_drink"],
    ["K006", "นมรสจืด ยูเอชที 225 มล.", 0, 9, 15, 13, 12, 210, "sup_drink"],
    ["K007", "น้ำส้ม 100% กล่อง 200 มล.", 0, 9, 16, 14, 12, 180, "sup_drink"],
    ["K008", "เครื่องดื่มเกลือแร่ 430 มล.", 0, 8, 15, 13, 12, 270, "sup_drink"],
    ["K009", "โซดาขวด 325 มล.", 0, 6, 11, 9, 12, 365, "sup_drink"],
    ["K010", "ชาอู่หลงไม่มีน้ำตาล 500 มล.", 0, 11, 20, 17, 12, 270, "sup_drink"],
    // ขนมขบเคี้ยว (10 SKU)
    ["S001", "มันฝรั่งทอดกรอบ รสดั้งเดิม", 1, 11, 20, 17, 12, 180, "sup_snack"],
    ["S002", "มันฝรั่งทอดกรอบ รสสาหร่าย", 1, 11, 20, 17, 12, 180, "sup_snack"],
    ["S003", "ข้าวเกรียบกุ้ง 60 กรัม", 1, 8, 15, 13, 12, 180, "sup_snack"],
    ["S004", "ข้าวโพดอบกรอบ รสชีส", 1, 9, 16, 14, 12, 150, "sup_snack"],
    ["S005", "สาหร่ายทอดกรอบ รสเผ็ด", 1, 8, 15, 13, 12, 150, "sup_snack"],
    ["S006", "ปลาเส้นปรุงรส รสเข้มข้น", 1, 10, 18, 15, 12, 120, "sup_snack"],
    ["S007", "ถั่วลิสงอบเกลือ", 1, 8, 15, 13, 12, 150, "sup_snack"],
    ["S008", "เวเฟอร์สอดไส้ช็อกโกแลต", 1, 6, 12, 10, 24, 240, "sup_snack"],
    ["S009", "แครกเกอร์รสงา", 1, 8, 15, 13, 12, 180, "sup_snack"],
    ["S010", "ช็อกโกแลตบาร์ 40 กรัม", 1, 12, 22, 19, 24, 240, "sup_snack"],
    // บะหมี่กึ่งสำเร็จรูป (8 SKU)
    ["N001", "บะหมี่ซอง รสต้มยำกุ้ง", 2, 4.5, 7, 6, 30, 180, "sup_noodle"],
    ["N002", "บะหมี่ซอง รสหมูสับ", 2, 4.5, 7, 6, 30, 180, "sup_noodle"],
    ["N003", "บะหมี่ซอง รสเย็นตาโฟต้มยำ", 2, 4.5, 7, 6, 30, 180, "sup_noodle"],
    [
      "N004",
      "บะหมี่ซอง รสต้มยำกุ้งน้ำข้น",
      2,
      5,
      8,
      6.5,
      30,
      180,
      "sup_noodle",
    ],
    ["N005", "บะหมี่ถ้วย รสต้มยำกุ้ง", 2, 10, 16, 14, 12, 150, "sup_noodle"],
    ["N006", "บะหมี่ถ้วย รสหมูสับ", 2, 10, 16, 14, 12, 150, "sup_noodle"],
    ["N007", "เส้นหมี่กึ่งสำเร็จรูป น้ำใส", 2, 4.5, 7, 6, 30, 180, "sup_noodle"],
    ["N008", "บะหมี่แห้ง รสไก่เผ็ด", 2, 8, 14, 12, 24, 150, "sup_noodle"],
  ];

  let barcodeSeq = 8850000000001;
  for (const [
    sku,
    name,
    cat,
    cost,
    retail,
    wholesale,
    pack,
    shelf,
    sup,
  ] of productDefs) {
    await prisma.product.create({
      data: {
        id: `p_${sku}`,
        sku,
        barcode: String(barcodeSeq++),
        name,
        categoryId: `cat_${cat}`,
        costPrice: cost,
        retailPrice: retail,
        wholesalePrice: wholesale,
        packSize: pack,
        shelfLifeDays: shelf,
      },
    });
    await prisma.supplierProduct.create({
      data: { supplierId: sup, productId: `p_${sku}`, unitCost: cost },
    });
  }
  // ซัพพลายเออร์รายที่สองสำหรับเปรียบเทียบราคา
  await prisma.supplierProduct.createMany({
    data: [
      { supplierId: "sup_multi", productId: "p_K001", unitCost: 4.5 },
      { supplierId: "sup_multi", productId: "p_S001", unitCost: 11.8 },
      { supplierId: "sup_multi", productId: "p_N001", unitCost: 4.8 },
    ],
  });

  const products = await prisma.product.findMany();
  const productBySku = new Map(products.map((p) => [p.sku, p]));

  // ===== สต๊อก DC เป็น lot (2 ล็อตอายุต่างกันให้เห็น FEFO) =====
  const lotRows: any[] = [];
  const mvRows: any[] = [];
  for (const p of products) {
    const shelf = p.shelfLifeDays;
    const total = ri(150, 320);
    const oldQty = Math.floor(total * 0.35);
    const newQty = total - oldQty;
    // ให้บาง SKU มีล็อตใกล้หมดอายุ (≤ 5 วัน) เพื่อทดสอบการแจ้งเตือน FEFO
    const isNearExpiry = ["K005", "S006"].includes(p.sku);
    const oldExp = isNearExpiry
      ? daysFromNow(3)
      : daysFromNow(Math.floor(shelf * 0.35));
    const newExp = daysFromNow(shelf);
    lotRows.push(
      {
        id: `lot_dc_${p.sku}_a`,
        outletId: dc.id,
        productId: p.id,
        lotCode: `L-${p.sku}-A`,
        expiryDate: oldExp,
        qty: oldQty,
        unitCost: p.costPrice,
        sourceType: "PO",
        sourceId: "po_seed1",
        receivedAt: daysFromNow(-6),
      },
      {
        id: `lot_dc_${p.sku}_b`,
        outletId: dc.id,
        productId: p.id,
        lotCode: `L-${p.sku}-B`,
        expiryDate: newExp,
        qty: newQty,
        unitCost: p.costPrice,
        sourceType: "PO",
        sourceId: "po_seed2",
        receivedAt: daysFromNow(-2),
      },
    );
    mvRows.push(
      {
        outletId: dc.id,
        productId: p.id,
        lotId: `lot_dc_${p.sku}_a`,
        type: "IN",
        qty: oldQty,
        refType: "PO",
        refId: "PO-SEED-001",
        userId: dcUser.id,
        createdAt: daysFromNow(-6),
        note: "รับเข้าล็อต A",
      },
      {
        outletId: dc.id,
        productId: p.id,
        lotId: `lot_dc_${p.sku}_b`,
        type: "IN",
        qty: newQty,
        refType: "PO",
        refId: "PO-SEED-002",
        userId: dcUser.id,
        createdAt: daysFromNow(-2),
        note: "รับเข้าล็อต B",
      },
    );
  }
  // ล็อตหมดอายุค้าง 1 รายการ เพื่อทดสอบแจ้งเตือนตัดของเสีย
  lotRows.push({
    id: "lot_dc_N001_exp",
    outletId: dc.id,
    productId: "p_N001",
    lotCode: "L-N001-OLD",
    expiryDate: daysFromNow(-1),
    qty: 8,
    unitCost: 4.5,
    sourceType: "PO",
    sourceId: "po_seed1",
    receivedAt: daysFromNow(-7),
  });

  const dcExpiry = new Map<string, Date>(
    lotRows.map((l) => [l.lotCode, l.expiryDate]),
  );

  // ===== สต๊อกสาขา (ครบทั้ง 3 หมวดทุกสาขา) =====
  const defaultStoreSkus = [
    [
      "K001",
      "K002",
      "K003",
      "K004",
      "K005",
      "K006",
      "S001",
      "S002",
      "S003",
      "S004",
      "S005",
      "N001",
      "N002",
      "N003",
      "N005",
      "N006",
    ],
    [
      "K001",
      "K002",
      "K003",
      "K005",
      "K007",
      "K008",
      "S001",
      "S003",
      "S006",
      "S007",
      "S008",
      "N001",
      "N002",
      "N004",
      "N005",
      "N007",
      "N008",
    ],
    [
      "K001",
      "K003",
      "K004",
      "K006",
      "K009",
      "K010",
      "S001",
      "S002",
      "S004",
      "S008",
      "S009",
      "N001",
      "N002",
      "N003",
      "N005",
      "N006",
    ],
    [
      "K001",
      "K002",
      "K003",
      "K004",
      "K005",
      "K007",
      "K008",
      "K009",
      "S001",
      "S002",
      "S005",
      "S006",
      "S007",
      "S010",
      "N001",
      "N002",
      "N004",
      "N005",
      "N006",
      "N008",
    ],
  ];

  const storeProductSet: Record<string, string[]> = {};
  spokes.forEach((oid, idx) => {
    storeProductSet[oid] = defaultStoreSkus[idx % defaultStoreSkus.length];
  });

  for (let idx = 0; idx < spokes.length; idx++) {
    const oid = spokes[idx];
    const skus = storeProductSet[oid];
    for (let sIdx = 0; sIdx < skus.length; sIdx++) {
      const sku = skus[sIdx];
      const p = productBySku.get(sku)!;
      // ตั้งใจให้บางรายการแรกของสาขา 2 ต่ำกว่า minQty เพื่อแสดงแจ้งเตือนเติมสต๊อก
      const qty = idx === 1 && sIdx < 2 ? ri(5, 10) : ri(24, 65);
      const exp = dcExpiry.get(`L-${sku}-A`)!;
      const lotId = `lot_${oid}_${sku}`;
      lotRows.push({
        id: lotId,
        outletId: oid,
        productId: p.id,
        lotCode: `L-${sku}-A`,
        expiryDate: exp,
        qty,
        unitCost: p.costPrice,
        sourceType: "TRANSFER",
        sourceId: "do_seed",
        receivedAt: daysFromNow(-5),
      });
      mvRows.push({
        outletId: oid,
        productId: p.id,
        lotId,
        type: "TRANSFER_IN",
        qty,
        refType: "DO",
        refId: "DO-SEED",
        userId: smOf[oid],
        createdAt: daysFromNow(-5),
        note: "รับจาก DC (ล็อต A)",
      });
    }
  }
  await prisma.stockLot.createMany({ data: lotRows });

  // Stock ยอดรวม = ผลรวม lot (invariant)
  const sumMap = new Map<string, number>();
  for (const l of lotRows) {
    const k = `${l.outletId}:${l.productId}`;
    sumMap.set(k, (sumMap.get(k) ?? 0) + Number(l.qty));
  }
  await prisma.stock.createMany({
    data: [...sumMap.entries()].map(([k, qty]) => {
      const [outletId, productId] = k.split(":");
      return { outletId, productId, qty };
    }),
  });
  await prisma.stockMovement.createMany({ data: mvRows });

  // ===== กฎเติมสต๊อก min/max =====
  const ruleRows: any[] = [];
  for (const oid of spokes) {
    const skus = storeProductSet[oid];
    const picked = [skus[0], skus[1], skus[6], skus[7], skus[11], skus[12]].filter(
      Boolean,
    );
    for (const sku of picked) {
      const p = productBySku.get(sku)!;
      ruleRows.push({
        outletId: oid,
        productId: p.id,
        minQty: 18,
        maxQty: 60,
        createdBy: smOf[oid],
      });
    }
  }
  await prisma.replenishmentRule.createMany({ data: ruleRows });

  // ===== โปรโมชั่น + ลูกค้าขายส่ง =====
  await prisma.promotion.createMany({
    data: [
      {
        id: "promo_noodle_5_1",
        name: "ซื้อ 5 แถม 1 (บะหมี่กึ่งสำเร็จรูป)",
        type: "BUY_X_GET_Y",
        scope: "CATEGORY",
        scopeId: "cat_2",
        buyQty: 5,
        getQty: 1,
        active: true,
      },
      {
        id: "promo_snack_10pct",
        name: "ลด 10% หมวดขนมขบเคี้ยว",
        type: "PERCENT_OFF",
        scope: "CATEGORY",
        scopeId: "cat_1",
        percent: 10,
        active: true,
      },
    ],
  });

  await prisma.customer.createMany({
    data: [
      {
        id: "cus_school",
        name: "สหกรณ์โรงเรียนอุดรวิทยา",
        type: "EVENT",
        phone: "0890000001",
        defaultTier: "WHOLESALE",
      },
      {
        id: "cus_resell",
        name: "ร้านโชห่วยเจริญพาณิชย์ (ขอนแก่น)",
        type: "RESELLER",
        phone: "0890000002",
        defaultTier: "WHOLESALE",
        creditLimit: 25000,
      },
      {
        id: "cus_office",
        name: "บริษัท อีสานโลจิสติกส์ (จัดซื้อสวัสดิการ)",
        type: "EVENT",
        phone: "0890000003",
        defaultTier: "WHOLESALE",
      },
    ],
  });

  // ===== กะเงินสด + ประวัติขายย้อนหลัง 7 วัน =====
  const shiftRows: any[] = [];
  const cashEntryRows: any[] = [];
  const orderRows: any[] = [];
  const itemRows: any[] = [];
  let soSeq = 0;

  for (let d = 7; d >= 1; d--) {
    const dayBase = now - d * DAY;
    const growth = 1 + (7 - d) * 0.03;
    for (const oid of spokes) {
      const skus = storeProductSet[oid];
      const shiftId = `shift_${oid}_d${d}`;
      const opening = 1000;
      const openedAt = new Date(dayBase + 7 * 3600000);
      const closedAt = new Date(dayBase + 20 * 3600000);
      let cashSales = 0;

      const nOrders = Math.floor(ri(4, 7) * growth);
      for (let i = 0; i < nOrders; i++) {
        soSeq++;
        const hour = pick([8, 9, 11, 12, 14, 16, 17, 18, 19]);
        const at = new Date(dayBase + hour * 3600000 + ri(0, 59) * 60000);
        const nItems = ri(1, 3);
        let subtotal = 0;
        const its: any[] = [];
        const used = new Set<string>();
        for (let j = 0; j < nItems; j++) {
          let sku = pick(skus);
          if (used.has(sku)) sku = pick(skus);
          used.add(sku);
          const p = productBySku.get(sku)!;
          const qty = ri(1, 5);
          const up = Number(p.retailPrice);
          const lineTotal = round2(up * qty);
          subtotal = round2(subtotal + lineTotal);
          its.push({
            id: `soi_${soSeq}_${j}`,
            orderId: `so_${soSeq}`,
            productId: p.id,
            qty,
            unitPrice: up,
            lineTotal,
          });
        }
        const discount = subtotal >= 120 ? 10 : 0;
        const total = round2(subtotal - discount);
        const paymentMethod = pick(["CASH", "CASH", "TRANSFER", "CARD"]);
        if (paymentMethod === "CASH") cashSales = round2(cashSales + total);

        orderRows.push({
          id: `so_${soSeq}`,
          code: `INV-${dateKey(new Date(dayBase))}-${String(soSeq).padStart(5, "0")}`,
          outletId: oid,
          cashierId: cashierOf[oid],
          shiftId,
          orderType: "RETAIL",
          subtotal,
          discount,
          total,
          paymentMethod,
          status: "PAID",
          promoApplied: discount ? "ส่วนลดโปรโมชั่นประจำหมวด" : null,
          createdAt: at,
        });
        itemRows.push(...its);
      }

      // เงินเข้า/ออกระหว่างกะบางวัน
      let entryNet = 0;
      if (d % 2 === 1) {
        const amt = -100;
        entryNet += amt;
        cashEntryRows.push({
          id: `ce_${shiftId}_1`,
          shiftId,
          amount: amt,
          note: "เบิกซื้อถุงพลาสติกสำรอง",
          createdAt: new Date(dayBase + 13 * 3600000),
        });
      }
      const expected = round2(opening + entryNet + cashSales);
      const diff = d === 2 ? -5 : 0;
      shiftRows.push({
        id: shiftId,
        outletId: oid,
        cashierId: cashierOf[oid],
        openKey: null,
        opening,
        openedAt,
        closedAt,
        expected,
        counted: round2(expected + diff),
        approvedBy: d >= 2 ? smOf[oid] : null,
        approvedAt: d >= 2 ? new Date(closedAt.getTime() + 1800000) : null,
      });
    }
  }

  // ขายส่ง 6 บิลในช่วง 7 วัน
  const wholesaleTargets = [spokes[1] ?? spokes[0], spokes[3] ?? spokes[0]];
  for (let i = 0; i < 6; i++) {
    soSeq++;
    const oid = wholesaleTargets[i % wholesaleTargets.length];
    const at = new Date(now - ri(1, 7) * DAY);
    const sku = pick(["K001", "K002", "N001", "N002", "S001", "S003"]);
    const p = productBySku.get(sku)!;
    const qty = ri(24, 60);
    const up = Number(p.wholesalePrice);
    const total = round2(up * qty);
    orderRows.push({
      id: `so_${soSeq}`,
      code: `WS-${dateKey(at)}-${String(soSeq).padStart(5, "0")}`,
      outletId: oid,
      cashierId: smOf[oid],
      orderType: "WHOLESALE",
      customerId: pick(["cus_school", "cus_resell", "cus_office"]),
      subtotal: total,
      discount: 0,
      total,
      paymentMethod: "TRANSFER",
      status: "PAID",
      createdAt: at,
    });
    itemRows.push({
      id: `soi_${soSeq}_0`,
      orderId: `so_${soSeq}`,
      productId: p.id,
      qty,
      unitPrice: up,
      lineTotal: total,
    });
  }

  await prisma.cashShift.createMany({ data: shiftRows });
  if (cashEntryRows.length) {
    await prisma.cashEntry.createMany({ data: cashEntryRows });
  }
  await prisma.saleOrder.createMany({ data: orderRows });
  await prisma.saleOrderItem.createMany({ data: itemRows });
  console.log(
    `seed v3: กะเงินสด ${shiftRows.length} กะ · ขาย ${orderRows.length} บิล / ${itemRows.length} รายการ`,
  );

  // ===== รอบส่ง + ใบจัดส่ง (DO) ย้อนหลัง 7 วัน =====
  const s0 = spokes[0];
  const s1 = spokes[1] ?? s0;
  const s2 = spokes[2] ?? s0;
  const s3 = spokes[3] ?? s0;

  await prisma.deliveryTrip.createMany({
    data: [
      {
        id: "trip_1",
        code: "TRIP-00001",
        dcId: dc.id,
        routeName: "สายอุดรเมือง",
        scheduledDate: daysFromNow(-5),
        driverName: "สมชาย ขับดี",
        status: "COMPLETED",
        createdBy: dcUser.id,
        departedAt: daysFromNow(-5),
        completedAt: daysFromNow(-5),
        createdAt: daysFromNow(-6),
      },
      {
        id: "trip_2",
        code: "TRIP-00002",
        dcId: dc.id,
        routeName: "สายขอนแก่น",
        scheduledDate: daysFromNow(-3),
        driverName: "วิชัย ส่งไว",
        status: "COMPLETED",
        createdBy: dcUser.id,
        departedAt: daysFromNow(-3),
        completedAt: daysFromNow(-3),
        createdAt: daysFromNow(-4),
      },
      {
        id: "trip_3",
        code: "TRIP-00003",
        dcId: dc.id,
        routeName: "สายอุดร-ขอนแก่น",
        scheduledDate: daysFromNow(0),
        driverName: "สมชาย ขับดี",
        status: "PLANNED",
        createdBy: dcUser.id,
        createdAt: daysFromNow(-1),
      },
    ],
  });

  const doDefs: {
    id: string;
    code: string;
    to: string;
    status: string;
    daysAgo: number;
    tripId?: string;
  }[] = [
    {
      id: "do_1",
      code: "DO-00001",
      to: s0,
      status: "RECEIVED",
      daysAgo: 5,
      tripId: "trip_1",
    },
    {
      id: "do_2",
      code: "DO-00002",
      to: s1,
      status: "RECEIVED",
      daysAgo: 5,
      tripId: "trip_1",
    },
    {
      id: "do_3",
      code: "DO-00003",
      to: s2,
      status: "RECEIVED",
      daysAgo: 3,
      tripId: "trip_2",
    },
    {
      id: "do_4",
      code: "DO-00004",
      to: s3,
      status: "RECEIVED",
      daysAgo: 3,
      tripId: "trip_2",
    },
    {
      id: "do_5",
      code: "DO-00005",
      to: s1,
      status: "RECEIVED",
      daysAgo: 2,
    },
    {
      id: "do_6",
      code: "DO-00006",
      to: s3,
      status: "RECEIVED",
      daysAgo: 1,
    },
    {
      id: "do_7",
      code: "DO-00007",
      to: s0,
      status: "DISPATCHED",
      daysAgo: 0,
    },
    {
      id: "do_8",
      code: "DO-00008",
      to: s2,
      status: "DRAFT",
      daysAgo: 0,
      tripId: "trip_3",
    },
  ];
  const doItemRows: any[] = [];
  for (const d of doDefs) {
    const skus = [
      storeProductSet[d.to][0],
      storeProductSet[d.to][6],
      storeProductSet[d.to][11],
    ].filter(Boolean);
    const created = daysFromNow(-d.daysAgo - 1);
    await prisma.dispatchOrder.create({
      data: {
        id: d.id,
        code: d.code,
        fromHubId: dc.id,
        toOutletId: d.to,
        tripId: d.tripId ?? null,
        status: d.status as any,
        note: d.status === "DRAFT" ? "รอออกรถรอบส่งวันนี้" : null,
        createdBy: dcUser.id,
        dispatchedBy: d.status !== "DRAFT" ? dcUser.id : null,
        dispatchedAt: d.status !== "DRAFT" ? daysFromNow(-d.daysAgo) : null,
        receivedBy: d.status === "RECEIVED" ? smOf[d.to] : null,
        receivedAt: d.status === "RECEIVED" ? daysFromNow(-d.daysAgo) : null,
        createdAt: created,
      },
    });
    for (const sku of skus) {
      const p = productBySku.get(sku)!;
      const qty = ri(24, 48);
      const recv =
        d.status === "RECEIVED" ? (rnd() < 0.2 ? qty - ri(1, 2) : qty) : null;
      const alloc =
        d.status !== "DRAFT"
          ? [
              {
                lotId: `lot_dc_${sku}_a`,
                lotCode: `L-${sku}-A`,
                expiryDate: dcExpiry.get(`L-${sku}-A`)!.toISOString(),
                qty,
                unitCost: Number(p.costPrice),
              },
            ]
          : null;
      doItemRows.push({
        id: `doi_${d.id}_${sku}`,
        dispatchId: d.id,
        productId: p.id,
        qty,
        qtyReceived: recv,
        lotAllocations: alloc as any,
      });
    }
  }
  await prisma.dispatchOrderItem.createMany({ data: doItemRows });

  // ===== ใบขอสินค้า (MANUAL + AUTO) =====
  await prisma.stockRequest.create({
    data: {
      id: "sr_1",
      code: "SR-00001",
      outletId: s0,
      hubId: dc.id,
      status: "PENDING",
      source: "MANUAL",
      needByDate: daysFromNow(1),
      note: "ขอเพิ่มเครื่องดื่มและบะหมี่สำหรับปลายสัปดาห์",
      createdBy: smOf[s0],
      createdAt: daysFromNow(-1),
      items: {
        create: [
          { productId: "p_K001", qty: 48 },
          { productId: "p_N001", qty: 60 },
        ],
      },
    },
  });
  await prisma.stockRequest.create({
    data: {
      id: "sr_2",
      code: "SR-00002",
      outletId: s2,
      hubId: dc.id,
      status: "PENDING",
      source: "AUTO",
      createdBy: null,
      note: "ระบบร่างอัตโนมัติจากกฎเติมสต๊อก min/max",
      createdAt: daysFromNow(0),
      items: {
        create: [
          { productId: "p_S001", qty: 36 },
          { productId: "p_K003", qty: 24 },
        ],
      },
    },
  });
  await prisma.stockRequest.create({
    data: {
      id: "sr_3",
      code: "SR-00003",
      outletId: s2,
      hubId: dc.id,
      status: "CONVERTED",
      source: "MANUAL",
      createdBy: smOf[s2],
      createdAt: daysFromNow(-2),
      handledAt: daysFromNow(-1),
      handledBy: dcUser.id,
      convertedDoId: "do_8",
      items: { create: [{ productId: "p_S001", qty: 36, qtyApproved: 36 }] },
    },
  });
  await prisma.stockRequest.create({
    data: {
      id: "sr_4",
      code: "SR-00004",
      outletId: s1,
      hubId: dc.id,
      status: "REJECTED",
      source: "MANUAL",
      note: "สินค้าในสต๊อกสาขายังเพียงพอ",
      createdBy: smOf[s1],
      createdAt: daysFromNow(-4),
      handledAt: daysFromNow(-3),
      handledBy: dcUser.id,
      items: { create: [{ productId: "p_S003", qty: 40 }] },
    },
  });

  // ===== ใบสั่งซื้อ (PO) =====
  const yr = new Date().getFullYear();
  await prisma.purchaseOrder.create({
    data: {
      id: "po_seed1",
      code: `PO-${yr}-000001`,
      supplierId: "sup_drink",
      outletId: dc.id,
      status: "RECEIVED",
      totalCost: 4 * 240 + 11 * 120,
      createdBy: dcUser.id,
      approvedBy: managerUser.id,
      createdAt: daysFromNow(-6),
      receivedAt: daysFromNow(-5),
      items: {
        create: [
          {
            productId: "p_K001",
            qty: 240,
            unitCost: 4,
            lotCode: "L-K001-A",
            expiryDate: daysFromNow(120),
            qtyReceived: 240,
          },
          {
            productId: "p_K003",
            qty: 120,
            unitCost: 11,
            lotCode: "L-K003-A",
            expiryDate: daysFromNow(90),
            qtyReceived: 120,
          },
        ],
      },
    },
  });
  await prisma.purchaseOrder.create({
    data: {
      id: "po_seed2",
      code: `PO-${yr}-000002`,
      supplierId: "sup_noodle",
      outletId: dc.id,
      status: "RECEIVED",
      totalCost: 4.5 * 300 + 10 * 120,
      createdBy: dcUser.id,
      approvedBy: managerUser.id,
      createdAt: daysFromNow(-4),
      receivedAt: daysFromNow(-2),
      items: {
        create: [
          {
            productId: "p_N001",
            qty: 300,
            unitCost: 4.5,
            lotCode: "L-N001-B",
            expiryDate: daysFromNow(180),
            qtyReceived: 300,
          },
          {
            productId: "p_N005",
            qty: 120,
            unitCost: 10,
            lotCode: "L-N005-B",
            expiryDate: daysFromNow(150),
            qtyReceived: 120,
          },
        ],
      },
    },
  });
  await prisma.purchaseOrder.create({
    data: {
      id: "po_seed3",
      code: `PO-${yr}-000003`,
      supplierId: "sup_snack",
      outletId: dc.id,
      status: "APPROVED",
      totalCost: 11 * 120 + 8 * 120,
      createdBy: dcUser.id,
      approvedBy: managerUser.id,
      createdAt: daysFromNow(-1),
      items: {
        create: [
          { productId: "p_S001", qty: 120, unitCost: 11 },
          { productId: "p_S003", qty: 120, unitCost: 8 },
        ],
      },
    },
  });
  await prisma.purchaseOrder.create({
    data: {
      id: "po_seed4",
      code: `PO-${yr}-000004`,
      supplierId: "sup_drink",
      outletId: dc.id,
      status: "DRAFT",
      totalCost: 10 * 120,
      createdBy: dcUser.id,
      createdAt: daysFromNow(0),
      items: { create: [{ productId: "p_K004", qty: 120, unitCost: 10 }] },
    },
  });

  // ===== ของเสีย (7 วัน) =====
  const wasteRows: any[] = [];
  for (let i = 0; i < 8; i++) {
    const oid = spokes[i % spokes.length];
    const sku = pick(storeProductSet[oid]);
    const p = productBySku.get(sku)!;
    const qty = ri(1, 5);
    wasteRows.push({
      outletId: oid,
      productId: p.id,
      lotId: `lot_${oid}_${sku}`,
      qty,
      cost: round2(qty * Number(p.costPrice)),
      reason: pick(["หมดอายุ", "เสียหายระหว่างขนส่ง", "บรรจุภัณฑ์ชำรุด"]),
      userId: smOf[oid],
      createdAt: daysFromNow(-ri(1, 7)),
    });
  }
  await prisma.wasteLog.createMany({ data: wasteRows });

  // ===== รายจ่าย (7 วัน) =====
  const expenseRows: any[] = [
    {
      outletId: dc.id,
      category: "ค่าขนส่ง",
      amount: 3200,
      note: "ค่าน้ำมันรถส่งสินค้าประจำสัปดาห์",
      date: daysFromNow(-5),
      userId: accountUser.id,
    },
    {
      outletId: dc.id,
      category: "ค่าสาธารณูปโภค",
      amount: 4500,
      note: "ค่าไฟฟ้าคลังสินค้า DC",
      date: daysFromNow(-2),
      userId: accountUser.id,
    },
    {
      outletId: dc.id,
      category: "ค่าวัสดุ",
      amount: 950,
      note: "ซื้อฟิล์มยืดและลังกระดาษแพ็คของ",
      date: daysFromNow(-4),
      userId: accountUser.id,
    },
  ];
  for (const oid of spokes) {
    expenseRows.push(
      {
        outletId: oid,
        category: "ค่าสาธารณูปโภค",
        amount: ri(1200, 2200),
        note: `ค่าน้ำ-ค่าไฟประจำสัปดาห์ (${storeCodeById.get(oid) ?? oid})`,
        date: daysFromNow(-ri(1, 6)),
        userId: accountUser.id,
      },
      {
        outletId: oid,
        category: "ค่าวัสดุ",
        amount: ri(350, 750),
        note: `ซื้อถุงหิ้วและใบเสร็จ (${storeCodeById.get(oid) ?? oid})`,
        date: daysFromNow(-ri(1, 6)),
        userId: accountUser.id,
      },
    );
  }
  await prisma.expense.createMany({ data: expenseRows });

  // ===== ประวัติพยากรณ์ + นำเข้าข้อมูล + บันทึกตรวจสอบ =====
  await prisma.forecastLog.createMany({
    data: [
      {
        outletId: s0,
        productId: "p_K001",
        suggestedQty: 36,
        basisDays: 7,
        reason: "ค่าเฉลี่ยยอดขาย 7 วันล่าสุด",
        forecastDate: daysFromNow(1),
        generatedAt: daysFromNow(-1),
      },
      {
        outletId: s0,
        productId: "p_N001",
        suggestedQty: 45,
        basisDays: 7,
        reason: "ค่าเฉลี่ยยอดขาย 7 วันล่าสุด",
        forecastDate: daysFromNow(1),
        generatedAt: daysFromNow(-1),
      },
      {
        outletId: s1,
        productId: "p_K001",
        suggestedQty: 42,
        basisDays: 7,
        reason: "ค่าเฉลี่ยยอดขาย 7 วันล่าสุด",
        forecastDate: daysFromNow(1),
        generatedAt: daysFromNow(-1),
      },
      {
        outletId: s1,
        productId: "p_S001",
        suggestedQty: 28,
        basisDays: 7,
        reason: "ค่าเฉลี่ยยอดขาย 7 วันล่าสุด",
        forecastDate: daysFromNow(1),
        generatedAt: daysFromNow(-1),
      },
      {
        outletId: s2,
        productId: "p_N002",
        suggestedQty: 35,
        basisDays: 7,
        reason: "ค่าเฉลี่ยยอดขาย 7 วันล่าสุด",
        forecastDate: daysFromNow(1),
        generatedAt: daysFromNow(-1),
      },
      {
        outletId: s3,
        productId: "p_S001",
        suggestedQty: 30,
        basisDays: 7,
        reason: "ค่าเฉลี่ยยอดขาย 7 วันล่าสุด",
        forecastDate: daysFromNow(1),
        generatedAt: daysFromNow(-1),
      },
    ],
  });

  await prisma.importJob.create({
    data: {
      type: "PRODUCT",
      fileName: "products-initial.xlsx",
      totalRows: products.length,
      okRows: products.length,
      errorRows: 0,
      status: "DONE",
      userId: adminUser.id,
      createdAt: daysFromNow(-6),
    },
  });

  await prisma.auditLog.createMany({
    data: [
      {
        userId: adminUser.id,
        action: "IMPORT_PRODUCT",
        entity: "Product",
        entityId: "batch-init",
        meta: { count: products.length },
        createdAt: daysFromNow(-6),
      },
      {
        userId: managerUser.id,
        action: "APPROVE_PO",
        entity: "PurchaseOrder",
        entityId: "po_seed1",
        meta: { code: `PO-${yr}-000001` },
        createdAt: daysFromNow(-6),
      },
      {
        userId: dcUser.id,
        action: "RECEIVE_PO",
        entity: "PurchaseOrder",
        entityId: "po_seed1",
        meta: { code: `PO-${yr}-000001` },
        createdAt: daysFromNow(-5),
      },
      {
        userId: dcUser.id,
        action: "DISPATCH_DO",
        entity: "DispatchOrder",
        entityId: "do_1",
        meta: { code: "DO-00001" },
        createdAt: daysFromNow(-5),
      },
      {
        userId: smOf[s0],
        action: "RECEIVE_DO",
        entity: "DispatchOrder",
        entityId: "do_1",
        meta: { code: "DO-00001" },
        createdAt: daysFromNow(-5),
      },
      {
        userId: dcUser.id,
        action: "REJECT_SR",
        entity: "StockRequest",
        entityId: "sr_4",
        meta: { code: "SR-00004" },
        createdAt: daysFromNow(-3),
      },
      {
        userId: managerUser.id,
        action: "APPROVE_PO",
        entity: "PurchaseOrder",
        entityId: "po_seed3",
        meta: { code: `PO-${yr}-000003` },
        createdAt: daysFromNow(-1),
      },
      {
        userId: dcUser.id,
        action: "DISPATCH_DO",
        entity: "DispatchOrder",
        entityId: "do_7",
        meta: { code: "DO-00007" },
        createdAt: daysFromNow(0),
      },
    ],
  });

  // ===== แจ้งเตือนตั้งต้น =====
  await prisma.notification.createMany({
    data: [
      {
        type: "EXPIRING",
        severity: "CRITICAL",
        outletId: dc.id,
        roles: ["DC_STAFF"],
        title: "ล็อตหมดอายุค้าง: บะหมี่ซอง รสต้มยำกุ้ง",
        body: "ล็อต L-N001-OLD หมดอายุแล้ว เหลือ 8 ซอง — บันทึกของเสียเพื่อตัดออกจากคลัง",
        refType: "LOT",
        refId: "lot_dc_N001_exp",
      },
      {
        type: "PO_PENDING",
        severity: "WARN",
        outletId: dc.id,
        roles: ["DC_STAFF"],
        title: "ใบขอสินค้ารออนุมัติ: SR-00001",
        body: "สาขาขอเพิ่มเครื่องดื่มและบะหมี่รวม 108 ชิ้น",
        refType: "STOCK_REQUEST",
        refId: "SR-00001",
      },
      {
        type: "REPLENISH",
        severity: "INFO",
        outletId: s2,
        roles: ["STORE_MANAGER"],
        title: "ระบบร่างใบขอสินค้าให้: SR-00002",
        body: "จากกฎ min/max + ยอดขายเฉลี่ย — ตรวจสอบและรอ DC อนุมัติ",
        refType: "SR_AUTO",
        refId: "sr-auto:SR-00002",
      },
      {
        type: "DO_PENDING",
        severity: "INFO",
        outletId: s0,
        roles: ["STORE_MANAGER", "CASHIER"],
        title: "รอตรวจรับ: DO-00007",
        body: "ศูนย์กระจายสินค้าส่งมาแล้ว กรุณาตรวจรับ",
        refType: "DO",
        refId: "DO-00007",
      },
      {
        type: "LOW_STOCK",
        severity: "WARN",
        outletId: s1,
        roles: ["STORE_MANAGER", "NETWORK_MANAGER"],
        title: "สินค้าต่ำกว่าจุดเติม",
        body: "มีสินค้าต่ำกว่า minQty — กรุณาตรวจสอบหน้าเติมสต๊อก",
        refType: "PRODUCT",
        refId: `low:${s1}`,
      },
    ],
  });

  console.log(
    `seed v3: เสร็จ — DC 1 + สาขา ${spokes.length} + สินค้า ${products.length} SKU (3 หมวด) + ผู้ใช้ ${users.length}`,
  );
}

main()
  .catch(() => {
    console.error("Seed failed or target rejected");
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
