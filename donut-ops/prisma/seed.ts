import { canSeed } from "../src/lib/runtime";
/* Seed v3 — โมเดลศูนย์กระจายสินค้า (DC) แบบ 7-11
   DC 1 แห่ง (อุดรธานี) + 4 สาขา (2 จังหวัด) + ซัพพลายเออร์ 5 ราย
   สินค้าหลายหมวด · สต๊อกเป็น lot (เลขล็อต+วันหมดอายุ) · รอบส่ง · กฎเติมสต๊อก
   รัน: npx tsx prisma/seed.ts (หรือ auto ตอน docker entrypoint เมื่อ DB ว่าง) */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// PRNG แบบ deterministic (seed=7) ให้ข้อมูลเล่าเรื่องเหมือนเดิมทุกรัน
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

async function main() {
  if (!canSeed(process.env)) throw new Error("Seed target rejected");
  if (process.env.BRANCHFLOW_ENV !== "demo") {
    console.log("seed v3: ล้างข้อมูลเดิม...");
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
      prisma.user.deleteMany(),
      prisma.rolePermission.deleteMany(),
      prisma.permission.deleteMany(),
      prisma.role.deleteMany(),
      prisma.outlet.deleteMany(),
      prisma.franchisee.deleteMany(),
    ]);
  }

  // ===== บทบาท/สิทธิ์ (จาก lib/rbac) =====
  const { PERMISSIONS, ROLE_PERMISSIONS, ROLE_LABELS } =
    await import("../src/lib/rbac");
  for (const key of PERMISSIONS) {
    await prisma.permission.create({ data: { key } });
  }
  const perms = await prisma.permission.findMany();
  const permId = new Map(perms.map((p) => [p.key, p.id]));
  for (const [roleName, keys] of Object.entries(ROLE_PERMISSIONS)) {
    const role = await prisma.role.create({
      data: { name: roleName, description: ROLE_LABELS[roleName] ?? roleName },
    });
    for (const k of keys) {
      await prisma.rolePermission.create({
        data: { roleId: role.id, permissionId: permId.get(k)! },
      });
    }
  }
  const roles = await prisma.role.findMany();
  const roleId = new Map(roles.map((r) => [r.name, r.id]));

  // ===== เครือข่าย =====
  const fr1 = await prisma.franchisee.create({
    data: {
      id: "fr_ud",
      name: "แฟรนไชส์ซี อุดรธานี (คุณวิไล)",
      province: "อุดรธานี",
      phone: "0812345601",
    },
  });
  const fr2 = await prisma.franchisee.create({
    data: {
      id: "fr_kk",
      name: "แฟรนไชส์ซี ขอนแก่น (คุณกานดา)",
      province: "ขอนแก่น",
      phone: "0812345602",
    },
  });
  const dc = await prisma.outlet.create({
    data: {
      id: "out_dc",
      code: "DC-UD",
      name: "ศูนย์กระจายสินค้าอุดรธานี",
      type: "DISTRIBUTION_CENTER",
      province: "อุดรธานี",
      region: null,
      address: "นิคมอุตสาหกรรมอุดรธานี",
    },
  });
  const outletDefs = [
    {
      id: "out_ud1",
      code: "UD-01",
      name: "คีออส เซ็นทรัลอุดร",
      type: "KIOSK",
      province: "อุดรธานี",
      region: "อุดรธานี",
      franchiseeId: fr1.id,
    },
    {
      id: "out_ud2",
      code: "UD-02",
      name: "ร้าน ตลาดบ้านห้วย",
      type: "SHOP",
      province: "อุดรธานี",
      region: "อุดรธานี",
      franchiseeId: fr1.id,
    },
    {
      id: "out_kk1",
      code: "KK-01",
      name: "คีออส เซ็นทรัลขอนแก่น",
      type: "KIOSK",
      province: "ขอนแก่น",
      region: "ขอนแก่น",
      franchiseeId: fr2.id,
    },
    {
      id: "out_kk2",
      code: "KK-02",
      name: "ร้าน EXTRA ตลาดต้นตาล",
      type: "EXTRA",
      province: "ขอนแก่น",
      region: "ขอนแก่น",
      franchiseeId: fr2.id,
    },
  ];
  for (const o of outletDefs) {
    await prisma.outlet.create({
      data: { ...o, type: o.type as any, hubId: dc.id },
    });
  }
  const spokes = outletDefs.map((o) => o.id);

  // ===== Master =====
  for (const name of ["ชิ้น", "แพ็ค", "ลัง", "ขวด", "กล่อง"]) {
    await prisma.unit.create({ data: { name } });
  }
  const catDefs = ["โดนัท", "เบเกอรี่", "ขนมขบเคี้ยว", "เครื่องดื่ม", "ของใช้ประจำวัน"];
  for (const name of catDefs) {
    await prisma.category.create({
      data: { id: `cat_${catDefs.indexOf(name)}`, name },
    });
  }
  const supDefs = [
    {
      id: "sup_donut",
      name: "โรงงานโดนัท เดย์ลี่ (OEM)",
      leadDays: 1,
      phone: "042111001",
    },
    { id: "sup_bakery", name: "เบเกอรี่อีสานใต้", leadDays: 2, phone: "042111002" },
    { id: "sup_snack", name: "สแน็คไทยฟู้ด", leadDays: 3, phone: "042111003" },
    { id: "sup_drink", name: "เครื่องดื่มสดชื่นดี", leadDays: 2, phone: "042111004" },
    { id: "sup_home", name: "ของใช้ดีมาร์ต", leadDays: 4, phone: "042111005" },
  ];
  for (const s of supDefs) {
    await prisma.supplier.create({ data: s });
  }

  // สินค้า: [sku, ชื่อ, หมวด, ทุน, ปลีก, ส่ง, แพ็ค, อายุ(วัน), ซัพพลายเออร์]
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
    ["D001", "โดนัทช็อกโกแลต", 0, 6, 10, 8.5, 10, 3, "sup_donut"],
    ["D002", "โดนัทสตรอว์เบอร์รี", 0, 6, 10, 8.5, 10, 3, "sup_donut"],
    ["D003", "โดนัทน้ำตาล", 0, 5, 10, 8.5, 10, 3, "sup_donut"],
    ["D004", "โดนัทชาเขียว", 0, 6.5, 12, 10, 10, 3, "sup_donut"],
    ["D005", "โดนัทสังขยา", 0, 6.5, 12, 10, 10, 3, "sup_donut"],
    ["D006", "โดนัทรวมรส (แพ็ค 6)", 0, 32, 55, 48, 6, 3, "sup_donut"],
    ["B001", "ครัวซองต์เนย", 1, 12, 25, 21, 6, 5, "sup_bakery"],
    ["B002", "ขนมปังไส้ครีม", 1, 8, 15, 13, 8, 5, "sup_bakery"],
    ["B003", "เค้กกล้วยหอม", 1, 10, 20, 17, 6, 5, "sup_bakery"],
    ["B004", "พายสับปะรด", 1, 9, 18, 15, 8, 7, "sup_bakery"],
    ["S001", "มันฝรั่งทอดแผ่น", 2, 11, 20, 17, 12, 180, "sup_snack"],
    ["S002", "ข้าวเกรียบกุ้ง", 2, 8, 15, 13, 12, 180, "sup_snack"],
    ["S003", "ถั่วอบน้ำผึ้ง", 2, 13, 25, 21, 10, 150, "sup_snack"],
    ["S004", "เวเฟอร์ช็อกโกแลต", 2, 7, 12, 10, 24, 240, "sup_snack"],
    ["S005", "ปลาเส้นอบกรอบ", 2, 9, 16, 14, 12, 120, "sup_snack"],
    ["K001", "น้ำดื่ม 600ml", 3, 4, 7, 6, 12, 365, "sup_drink"],
    ["K002", "ชาเขียวพร้อมดื่ม", 3, 9, 16, 14, 12, 270, "sup_drink"],
    ["K003", "กาแฟกระป๋อง", 3, 11, 20, 17, 12, 365, "sup_drink"],
    ["K004", "น้ำผลไม้กล่อง", 3, 8, 15, 13, 12, 180, "sup_drink"],
    ["K005", "นมถั่วเหลือง", 3, 8, 14, 12, 12, 180, "sup_drink"],
    ["H001", "ทิชชู่พกพา", 4, 5, 10, 8.5, 24, 730, "sup_home"],
    ["H002", "หน้ากากอนามัย (แพ็ค 5)", 4, 8, 15, 13, 20, 730, "sup_home"],
    ["H003", "เจลล้างมือพกพา", 4, 10, 20, 17, 12, 540, "sup_home"],
    ["H004", "ถุงขยะม้วนเล็ก", 4, 7, 13, 11, 12, 730, "sup_home"],
    ["D007", "โดนัทครีมวานิลลา", 0, 6.5, 12, 10, 10, 3, "sup_donut"],
    ["D008", "โดนัทมัทฉะ", 0, 7, 13, 11, 10, 3, "sup_donut"],
    ["D009", "โดนัทคาราเมล", 0, 6.5, 12, 10, 10, 3, "sup_donut"],
    ["D010", "โดนัทบลูเบอร์รี", 0, 7, 13, 11, 10, 3, "sup_donut"],
    ["D011", "โดนัทมะพร้าว", 0, 6, 10, 8.5, 10, 3, "sup_donut"],
    ["D012", "โดนัทสังขยาใบเตย", 0, 6.5, 12, 10, 10, 3, "sup_donut"],
    ["B005", "ครัวซองต์ช็อกโกแลต", 1, 14, 28, 24, 6, 5, "sup_bakery"],
    ["B006", "ขนมปังเนยนม", 1, 9, 17, 14, 8, 5, "sup_bakery"],
    ["B007", "เค้กช็อกโกแลต", 1, 12, 25, 21, 6, 5, "sup_bakery"],
    ["B008", "บราวนี่", 1, 11, 22, 19, 8, 7, "sup_bakery"],
    ["B009", "ครัวซองต์แฮมชีส", 1, 15, 30, 26, 6, 5, "sup_bakery"],
    ["B010", "ขนมปังไส้หมูหยอง", 1, 9, 16, 14, 8, 5, "sup_bakery"],
    ["B011", "มัฟฟินบลูเบอร์รี", 1, 11, 22, 19, 6, 7, "sup_bakery"],
    ["B012", "ทาร์ตไข่", 1, 10, 20, 17, 6, 5, "sup_bakery"],
    ["S006", "ข้าวโพดอบกรอบ", 2, 9, 16, 14, 12, 180, "sup_snack"],
    ["S007", "มันฝรั่งรสชีส", 2, 12, 22, 19, 12, 180, "sup_snack"],
    ["S008", "สาหร่ายทอด", 2, 8, 15, 13, 12, 150, "sup_snack"],
    ["S009", "หมึกอบกรอบ", 2, 12, 22, 19, 10, 120, "sup_snack"],
    ["S010", "ถั่วลิสงอบ", 2, 8, 15, 13, 12, 150, "sup_snack"],
    ["S011", "ขนมปังกรอบเนย", 2, 9, 16, 14, 12, 120, "sup_snack"],
    ["S012", "เจลลี่ผลไม้", 2, 6, 12, 10, 24, 240, "sup_snack"],
    ["S013", "ลูกอมสมุนไพร", 2, 7, 13, 11, 24, 365, "sup_snack"],
    ["S014", "ช็อกโกแลตบาร์", 2, 11, 20, 17, 24, 240, "sup_snack"],
    ["S015", "แครกเกอร์", 2, 8, 15, 13, 12, 180, "sup_snack"],
    ["K006", "น้ำดื่ม 1.5 ลิตร", 3, 6, 12, 10, 6, 365, "sup_drink"],
    ["K007", "โซดา", 3, 6, 11, 9, 12, 365, "sup_drink"],
    ["K008", "ชาดำเย็น", 3, 8, 15, 13, 12, 270, "sup_drink"],
    ["K009", "กาแฟลาเต้กระป๋อง", 3, 12, 22, 19, 12, 365, "sup_drink"],
    ["K010", "น้ำส้ม", 3, 9, 16, 14, 12, 180, "sup_drink"],
    ["K011", "นมช็อกโกแลต", 3, 9, 16, 14, 12, 180, "sup_drink"],
    ["K012", "เครื่องดื่มเกลือแร่", 3, 8, 15, 13, 12, 270, "sup_drink"],
    ["K013", "ชาอู่หลง", 3, 9, 16, 14, 12, 270, "sup_drink"],
    ["H005", "ทิชชู่กล่อง", 4, 12, 22, 19, 12, 730, "sup_home"],
    ["H006", "ถุงมือพลาสติก", 4, 6, 12, 10, 20, 730, "sup_home"],
    ["H007", "น้ำยาเช็ดกระจก", 4, 14, 26, 22, 12, 540, "sup_home"],
    ["H008", "ฟองน้ำล้างจาน", 4, 5, 10, 8.5, 24, 730, "sup_home"],
    ["H009", "ถุงซิปล็อก", 4, 8, 15, 13, 20, 730, "sup_home"],
    ["H010", "ผ้าไมโครไฟเบอร์", 4, 9, 17, 14, 12, 730, "sup_home"],
    ["H011", "ถ่านไฟฉาย", 4, 12, 22, 19, 12, 1095, "sup_home"],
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
  // บางสินค้ามีซัพพลายเออร์รายที่สอง (ราคาแพงกว่า — ระบบเลือกถูกสุด)
  await prisma.supplierProduct.create({
    data: { supplierId: "sup_snack", productId: "p_K001", unitCost: 4.5 },
  });
  const products = await prisma.product.findMany();

  // ===== ผู้ใช้ (17 บัญชี รวมลาออก/พักใช้งาน) =====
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
    await prisma.user.create({
      data: {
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
        outletId,
        region,
      },
    });
  }
  const users = await prisma.user.findMany();
  const uid = (email: string) => users.find((u) => u.email === email)!.id;
  const dcUser = uid("produce@donutops.test");
  const smOf: Record<string, string> = {
    out_ud1: uid("sm-ud-01@donutops.test"),
    out_ud2: uid("sm-ud-02@donutops.test"),
    out_kk1: uid("sm-kk-01@donutops.test"),
    out_kk2: uid("sm-kk-02@donutops.test"),
  };

  // ===== สต๊อก DC เป็น lot (2 ล็อตอายุต่างกันให้เห็น FEFO) =====
  const lotRows: any[] = [];
  const mvRows: any[] = [];
  for (const p of products) {
    const shelf = p.shelfLifeDays;
    const total = ri(120, 400);
    const oldQty = Math.floor(total * 0.35);
    const newQty = total - oldQty;
    const oldExp =
      shelf <= 7 ? daysFromNow(1) : daysFromNow(Math.floor(shelf * 0.3));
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
        receivedAt: daysFromNow(-Math.min(shelf, 5)),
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
        sourceId: "po_seed1",
        receivedAt: daysFromNow(-1),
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
        userId: dcUser,
        createdAt: daysFromNow(-Math.min(shelf, 5)),
        note: "รับเข้าล็อต A",
      },
      {
        outletId: dc.id,
        productId: p.id,
        lotId: `lot_dc_${p.sku}_b`,
        type: "IN",
        qty: newQty,
        refType: "PO",
        refId: "PO-SEED-001",
        userId: dcUser,
        createdAt: daysFromNow(-1),
        note: "รับเข้าล็อต B",
      },
    );
  }
  // ล็อตหมดอายุค้าง 1 รายการ (เรื่องเล่า: ต้องตัดเป็น waste — Console จะเตือน)
  lotRows.push({
    id: "lot_dc_D003_exp",
    outletId: dc.id,
    productId: "p_D003",
    lotCode: "L-D003-OLD",
    expiryDate: daysFromNow(-1),
    qty: 6,
    unitCost: 5,
    sourceType: "PO",
    sourceId: "po_seed0",
    receivedAt: daysFromNow(-4),
  });

  const dcExpiry = new Map<string, Date>(
    lotRows.map((l) => [l.lotCode, l.expiryDate]),
  );
  // ===== สต๊อกร้าน (lot เดิมโอนจาก DC) =====
  const storeProductSet: Record<string, string[]> = {
    out_ud1: [
      "D001",
      "D002",
      "D003",
      "D004",
      "D007",
      "K001",
      "K002",
      "K006",
      "S001",
      "S006",
      "H005",
    ],
    out_ud2: [
      "D001",
      "D002",
      "D003",
      "D005",
      "D006",
      "D009",
      "B001",
      "B002",
      "B005",
      "K001",
      "K003",
      "K006",
      "S002",
      "S007",
    ],
    out_kk1: [
      "D001",
      "D002",
      "D004",
      "D008",
      "K001",
      "K002",
      "K006",
      "S001",
      "S008",
      "H001",
    ],
    out_kk2: [
      "D001",
      "D002",
      "D003",
      "D004",
      "D005",
      "D006",
      "D010",
      "B001",
      "B003",
      "B004",
      "B008",
      "K001",
      "K002",
      "K004",
      "K007",
      "S003",
      "S004",
      "S010",
      "H002",
      "H005",
    ],
  };
  for (const [oid, skus] of Object.entries(storeProductSet)) {
    for (const sku of skus) {
      const p = products.find((x) => x.sku === sku)!;
      const qty = ri(15, 60);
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
        receivedAt: daysFromNow(-1),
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
        createdAt: daysFromNow(-1),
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
  for (const [oid, skus] of Object.entries(storeProductSet)) {
    for (const sku of skus.slice(0, 5)) {
      const p = products.find((x) => x.sku === sku)!;
      const isFresh = p.shelfLifeDays <= 7;
      ruleRows.push({
        outletId: oid,
        productId: p.id,
        minQty: isFresh ? 30 : 20,
        maxQty: isFresh ? 80 : 60,
        createdBy: smOf[oid],
      });
    }
  }
  await prisma.replenishmentRule.createMany({ data: ruleRows });

  // ===== โปรโมชั่น + ลูกค้าขายส่ง =====
  await prisma.promotion.create({
    data: {
      id: "promo_10_1",
      name: "ซื้อ 10 แถม 1 (โดนัท)",
      type: "BUY_X_GET_Y",
      scope: "CATEGORY",
      scopeId: "cat_0",
      buyQty: 10,
      getQty: 1,
      active: true,
    },
  });
  await prisma.customer.createMany({
    data: [
      {
        id: "cus_event",
        name: "งานเลี้ยงโรงเรียนอุดร",
        type: "EVENT",
        phone: "0890000001",
        defaultTier: "WHOLESALE",
      },
      {
        id: "cus_resell",
        name: "ตัวแทนขายส่ง ขอนแก่น",
        type: "RESELLER",
        phone: "0890000002",
        defaultTier: "WHOLESALE",
        creditLimit: 20000,
      },
    ],
  });

  // ===== ประวัติขาย 60 วัน (createMany เป็นชุด) =====
  const orderRows: any[] = [];
  const itemRows: any[] = [];
  let soSeq = 0;
  const cashierOf: Record<string, string> = {
    out_ud1: uid("cashier@donutops.test"),
    out_ud2: uid("cashier-ud-02@donutops.test"),
    out_kk1: uid("cashier-kk-01@donutops.test"),
    out_kk2: uid("cashier-kk-02@donutops.test"),
  };
  for (let d = 60; d >= 1; d--) {
    const dayBase = now - d * DAY;
    const growth = 1 + (60 - d) * 0.004; // เทรนด์โตช้า ๆ
    for (const oid of spokes) {
      const skus = storeProductSet[oid];
      const nOrders = Math.floor(ri(6, 14) * growth);
      for (let i = 0; i < nOrders; i++) {
        soSeq++;
        const hour = pick([7, 8, 9, 11, 12, 16, 17, 18, 19]);
        const at = new Date(dayBase + hour * 3600000 + ri(0, 59) * 60000);
        const nItems = ri(1, 3);
        let subtotal = 0;
        const its: any[] = [];
        for (let j = 0; j < nItems; j++) {
          const sku = pick(skus);
          const p = products.find((x) => x.sku === sku)!;
          const qty = ri(1, 12);
          const up = Number(p.retailPrice);
          subtotal += up * qty;
          its.push({
            id: `soi_${soSeq}_${j}`,
            orderId: `so_${soSeq}`,
            productId: p.id,
            qty,
            unitPrice: up,
            lineTotal: up * qty,
          });
        }
        const discount = subtotal >= 100 ? 10 : 0; // โปร 10 แถม 1 แบบย่อในประวัติ
        orderRows.push({
          id: `so_${soSeq}`,
          code: `INV-${new Date(dayBase).toISOString().slice(0, 10).replace(/-/g, "")}-${String(soSeq).padStart(5, "0")}`,
          outletId: oid,
          cashierId: cashierOf[oid],
          orderType: "RETAIL",
          subtotal,
          discount,
          total: subtotal - discount,
          paymentMethod: pick(["CASH", "CASH", "CASH", "TRANSFER", "CARD"]),
          status: "PAID",
          promoApplied: discount ? "ซื้อ 10 แถม 1" : null,
          createdAt: at,
        });
        itemRows.push(...its);
      }
    }
  }
  // ขายส่ง ~12 บิลที่ร้านใหญ่
  for (let i = 0; i < 12; i++) {
    soSeq++;
    const oid = pick(["out_ud2", "out_kk2"]);
    const at = new Date(now - ri(2, 55) * DAY);
    const sku = pick(["D006", "D001", "K001"]);
    const p = products.find((x) => x.sku === sku)!;
    const qty = ri(40, 120);
    const up = Number(p.wholesalePrice);
    orderRows.push({
      id: `so_${soSeq}`,
      code: `WS-${at.toISOString().slice(0, 10).replace(/-/g, "")}-${String(soSeq).padStart(5, "0")}`,
      outletId: oid,
      cashierId: smOf[oid],
      orderType: "WHOLESALE",
      customerId: pick(["cus_event", "cus_resell"]),
      subtotal: up * qty,
      discount: 0,
      total: up * qty,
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
      lineTotal: up * qty,
    });
  }
  for (let i = 0; i < orderRows.length; i += 800) {
    await prisma.saleOrder.createMany({ data: orderRows.slice(i, i + 800) });
  }
  for (let i = 0; i < itemRows.length; i += 800) {
    await prisma.saleOrderItem.createMany({ data: itemRows.slice(i, i + 800) });
  }
  console.log(
    `seed v3: ขาย ${orderRows.length} บิล / ${itemRows.length} รายการ`,
  );

  // ===== ประวัติส่งของ + รอบส่ง =====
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
      to: "out_ud1",
      status: "RECEIVED",
      daysAgo: 18,
      tripId: "trip_1",
    },
    {
      id: "do_2",
      code: "DO-00002",
      to: "out_ud2",
      status: "RECEIVED",
      daysAgo: 18,
      tripId: "trip_1",
    },
    {
      id: "do_3",
      code: "DO-00003",
      to: "out_kk1",
      status: "RECEIVED",
      daysAgo: 12,
      tripId: "trip_2",
    },
    {
      id: "do_4",
      code: "DO-00004",
      to: "out_kk2",
      status: "RECEIVED",
      daysAgo: 12,
      tripId: "trip_2",
    },
    {
      id: "do_5",
      code: "DO-00005",
      to: "out_ud1",
      status: "RECEIVED",
      daysAgo: 6,
    },
    {
      id: "do_6",
      code: "DO-00006",
      to: "out_kk1",
      status: "RECEIVED",
      daysAgo: 6,
    },
    {
      id: "do_7",
      code: "DO-00007",
      to: "out_ud2",
      status: "RECEIVED",
      daysAgo: 2,
    },
    {
      id: "do_8",
      code: "DO-00008",
      to: "out_kk2",
      status: "RECEIVED",
      daysAgo: 2,
    },
    {
      id: "do_9",
      code: "DO-00009",
      to: "out_ud1",
      status: "DISPATCHED",
      daysAgo: 0,
    },
    {
      id: "do_10",
      code: "DO-00010",
      to: "out_kk1",
      status: "DRAFT",
      daysAgo: 0,
      tripId: "trip_3",
    },
  ];
  await prisma.deliveryTrip.createMany({
    data: [
      {
        id: "trip_1",
        code: "TRIP-00001",
        dcId: dc.id,
        routeName: "สายอุดรเมือง",
        scheduledDate: daysFromNow(-18),
        driverName: "สมชาย ขับดี",
        status: "COMPLETED",
        createdBy: dcUser,
        departedAt: daysFromNow(-18),
        completedAt: daysFromNow(-17),
        createdAt: daysFromNow(-19),
      },
      {
        id: "trip_2",
        code: "TRIP-00002",
        dcId: dc.id,
        routeName: "สายขอนแก่น",
        scheduledDate: daysFromNow(-12),
        driverName: "สมชาย ขับดี",
        status: "COMPLETED",
        createdBy: dcUser,
        departedAt: daysFromNow(-12),
        completedAt: daysFromNow(-11),
        createdAt: daysFromNow(-13),
      },
      {
        id: "trip_3",
        code: "TRIP-00003",
        dcId: dc.id,
        routeName: "สายขอนแก่น",
        scheduledDate: daysFromNow(0),
        driverName: "วิชัย ส่งไว",
        status: "PLANNED",
        createdBy: dcUser,
        createdAt: daysFromNow(-1),
      },
    ],
  });
  const doItemRows: any[] = [];
  for (const d of doDefs) {
    const skus = storeProductSet[d.to].slice(0, 3);
    const created = daysFromNow(-d.daysAgo - 1);
    await prisma.dispatchOrder.create({
      data: {
        id: d.id,
        code: d.code,
        fromHubId: dc.id,
        toOutletId: d.to,
        tripId: d.tripId ?? null,
        status: d.status as any,
        note: d.status === "DRAFT" ? "รอผูกออก รอบส่งวันนี้" : null,
        createdBy: dcUser,
        dispatchedBy: d.status !== "DRAFT" ? dcUser : null,
        dispatchedAt: d.status !== "DRAFT" ? daysFromNow(-d.daysAgo) : null,
        receivedBy: d.status === "RECEIVED" ? smOf[d.to] : null,
        receivedAt: d.status === "RECEIVED" ? daysFromNow(-d.daysAgo) : null,
        createdAt: created,
      },
    });
    for (const sku of skus) {
      const p = products.find((x) => x.sku === sku)!;
      const qty = ri(30, 60);
      const recv =
        d.status === "RECEIVED" ? (rnd() < 0.2 ? qty - ri(1, 3) : qty) : null;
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
      outletId: "out_ud1",
      hubId: dc.id,
      status: "PENDING",
      source: "MANUAL",
      needByDate: daysFromNow(1),
      note: "ขอเพิ่มสำหรับสุดสัปดาห์",
      createdBy: smOf["out_ud1"],
      createdAt: daysFromNow(-1),
      items: {
        create: [
          { productId: "p_D001", qty: 50 },
          { productId: "p_D002", qty: 40 },
        ],
      },
    },
  });
  await prisma.stockRequest.create({
    data: {
      id: "sr_2",
      code: "SR-00002",
      outletId: "out_kk1",
      hubId: dc.id,
      status: "PENDING",
      source: "AUTO",
      createdBy: null,
      note: "ระบบร่างจากกฎเติมสต๊อก min/max",
      createdAt: daysFromNow(0),
      items: {
        create: [
          { productId: "p_D001", qty: 48 },
          { productId: "p_K001", qty: 36 },
        ],
      },
    },
  });
  await prisma.stockRequest.create({
    data: {
      id: "sr_3",
      code: "SR-00003",
      outletId: "out_kk1",
      hubId: dc.id,
      status: "CONVERTED",
      source: "MANUAL",
      createdBy: smOf["out_kk1"],
      createdAt: daysFromNow(-2),
      handledAt: daysFromNow(-1),
      handledBy: dcUser,
      convertedDoId: "do_10",
      items: { create: [{ productId: "p_D001", qty: 40, qtyApproved: 40 }] },
    },
  });

  // ===== ใบสั่งซื้อ (สินค้าสำเร็จ) =====
  await prisma.purchaseOrder.create({
    data: {
      id: "po_seed1",
      code: `PO-${new Date().getFullYear()}-000001`,
      supplierId: "sup_donut",
      outletId: dc.id,
      status: "RECEIVED",
      totalCost: 6 * 300 + 6 * 300,
      createdBy: dcUser,
      approvedBy: uid("manager@donutops.test"),
      createdAt: daysFromNow(-3),
      receivedAt: daysFromNow(-1),
      items: {
        create: [
          {
            productId: "p_D001",
            qty: 300,
            unitCost: 6,
            lotCode: "L-D001-B",
            expiryDate: daysFromNow(3),
            qtyReceived: 300,
          },
          {
            productId: "p_D002",
            qty: 300,
            unitCost: 6,
            lotCode: "L-D002-B",
            expiryDate: daysFromNow(3),
            qtyReceived: 300,
          },
        ],
      },
    },
  });
  await prisma.purchaseOrder.create({
    data: {
      id: "po_seed2",
      code: `PO-${new Date().getFullYear()}-000002`,
      supplierId: "sup_drink",
      outletId: dc.id,
      status: "APPROVED",
      totalCost: 4 * 240 + 9 * 120,
      createdBy: dcUser,
      approvedBy: uid("manager@donutops.test"),
      createdAt: daysFromNow(-1),
      items: {
        create: [
          { productId: "p_K001", qty: 240, unitCost: 4 },
          { productId: "p_K002", qty: 120, unitCost: 9 },
        ],
      },
    },
  });
  await prisma.purchaseOrder.create({
    data: {
      id: "po_seed3",
      code: `PO-${new Date().getFullYear()}-000003`,
      supplierId: "sup_snack",
      outletId: dc.id,
      status: "DRAFT",
      totalCost: 11 * 100,
      createdBy: dcUser,
      createdAt: daysFromNow(0),
      items: { create: [{ productId: "p_S001", qty: 100, unitCost: 11 }] },
    },
  });

  // ===== ของเสีย + รายจ่าย =====
  const wasteRows: any[] = [];
  for (let i = 0; i < 10; i++) {
    const oid = pick(spokes);
    const sku = pick(storeProductSet[oid]);
    const p = products.find((x) => x.sku === sku)!;
    const qty = ri(2, 8);
    wasteRows.push({
      outletId: oid,
      productId: p.id,
      lotId: `lot_${oid}_${sku}`,
      qty,
      cost: qty * Number(p.costPrice),
      reason: pick(["หมดอายุ", "เสียหายระหว่างขนส่ง", "คุณภาพไม่ผ่าน"]),
      userId: smOf[oid],
      createdAt: daysFromNow(-ri(1, 30)),
    });
  }
  await prisma.wasteLog.createMany({ data: wasteRows });
  const expenseRows: any[] = [];
  for (const oid of [dc.id, ...spokes]) {
    for (const category of ["ค่าขนส่ง", "ค่าสาธารณูปโภค", "ค่าวัสดุ", "ค่าจ้างชั่วคราว"]) {
      expenseRows.push({
        outletId: oid,
        category,
        amount: ri(500, 4000) * (oid === dc.id ? 1.6 : 1),
        date: daysFromNow(-ri(1, 28)),
        userId: uid("account@donutops.test"),
      });
    }
  }
  await prisma.expense.createMany({ data: expenseRows });

  // ===== แจ้งเตือนตั้งต้น =====
  await prisma.notification.createMany({
    data: [
      {
        type: "EXPIRING",
        severity: "CRITICAL",
        outletId: dc.id,
        roles: ["DC_STAFF", "HQ_ADMIN"],
        title: "ล็อตหมดอายุค้าง: โดนัทน้ำตาล",
        body: "ล็อต L-D003-OLD หมดอายุแล้ว เหลือ 6 ชิ้น — บันทึกของเสียเพื่อตัดออกจากคลัง",
        refType: "LOT",
        refId: "lot_dc_D003_exp",
      },
      {
        type: "PO_PENDING",
        severity: "WARN",
        outletId: dc.id,
        roles: ["DC_STAFF", "HQ_ADMIN"],
        title: "ใบขอสินค้ารออนุมัติ: SR-00001",
        body: "คีออส เซ็นทรัลอุดร ขอ 90 ชิ้น",
        refType: "STOCK_REQUEST",
        refId: "SR-00001",
      },
      {
        type: "REPLENISH",
        severity: "INFO",
        outletId: "out_kk1",
        roles: ["STORE_MANAGER", "DC_STAFF"],
        title: "ระบบร่างใบขอสินค้าให้: SR-00002",
        body: "จากกฎ min/max + ยอดขายเฉลี่ย — ตรวจสอบและรอ DC อนุมัติ",
        refType: "STOCK_REQUEST",
        refId: "SR-00002",
      },
      {
        type: "DO_PENDING",
        severity: "INFO",
        outletId: "out_ud1",
        roles: ["STORE_MANAGER", "CASHIER"],
        title: "รอตรวจรับ: DO-00009",
        body: "ศูนย์กระจายสินค้าส่งมาแล้ว กรุณาตรวจรับ",
        refType: "DO",
        refId: "DO-00009",
      },
      {
        type: "LOW_STOCK",
        severity: "WARN",
        outletId: "out_ud2",
        roles: ["STORE_MANAGER", "NETWORK_MANAGER"],
        title: "สินค้าต่ำกว่าจุดเติม",
        body: "ร้าน ตลาดบ้านห้วย มีสินค้าต่ำกว่า min — ดูหน้าเติมสต๊อก",
        refType: "PRODUCT",
        refId: "low:out_ud2",
      },
    ],
  });

  console.log(
    "seed v3: เสร็จ — DC 1 + สาขา 4 + สินค้า",
    products.length,
    "SKU + ผู้ใช้",
    users.length,
  );
}

main()
  .catch((e) => {
    console.error("Seed failed or target rejected");
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
