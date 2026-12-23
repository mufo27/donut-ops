// Manual portfolio refresh. Does not run on app startup or replace identity records.
const { PrismaClient } = require("@prisma/client");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const target = new URL(process.env.DATABASE_URL);
assert.equal(target.host, "127.0.0.1:5433");
assert.equal(target.pathname, "/donutops");
assert.equal(target.search, "");
const db = new PrismaClient();
const commit = process.argv[2] === "--apply";
const now = Date.now(),
  day = 86400000;
const bangkok = new Date(now + 7 * 3600000);
const midnight = Date.parse(
  bangkok.toISOString().slice(0, 10) + "T00:00:00+07:00",
);
const at = (d, h = 0) =>
  new Date(Math.min(now, midnight + d * day + Math.round(h * 3600000)));
const future = (d) => new Date(midnight + d * day + 7 * 3600000);
const dateCode = (d) =>
  new Date(midnight + d * day + 7 * 3600000)
    .toISOString()
    .slice(2, 10)
    .replaceAll("-", "");
const money = (x) => Math.round(x * 100) / 100;
// Preview and apply use identical amounts on the same Bangkok business day.
let seed = Number(dateCode(0));
function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const pick = (a) => a[Math.floor(random() * a.length)];
const int = (a, b) => a + Math.floor(random() * (b - a + 1));
const dc = "out_dc";
const shops = ["out_ud1", "out_ud2", "out_kk1", "out_kk2"];
const locations = [
  "เมืองอุดร • หนองประจักษ์",
  "อุดรธานี • บ้านห้วย",
  "ขอนแก่น • บึงแก่นนคร",
  "ขอนแก่น • ต้นตาล",
];
const groups = [
  [
    "โดนัทและขนมอบ",
    "อบอุ่น เบเกอรี",
    10,
    35,
    "โดนัทน้ำผึ้ง|โดนัทโกโก้ครั้นช์|โดนัทมัทฉะ|โดนัทนมฮอกไกโด|โดนัทคาราเมลเกลือ|โดนัทอัลมอนด์|เค้กกล้วยหอม|บราวนี่ดาร์กช็อก|มัฟฟินบลูเบอร์รี|เค้กมะพร้าว|ขนมปังเนยสด|มินิโรลกาแฟ",
  ],
  [
    "กาแฟและชา",
    "ภูหมอก โรสเตอร์ส",
    90,
    49,
    "กาแฟสกัดเย็น 250 มล.|ลาเต้ข้าวโอ๊ต|มอคค่าดาร์ก|กาแฟดำยูซุ|คาปูชิโน่พร้อมดื่ม|ชาไทยนมสด|มัทฉะลาเต้|ชาอู่หลงพีช|ชามะลิไร้น้ำตาล|ชาเลมอนน้ำผึ้ง|โกโก้เข้มข้น|ชากุหลาบลิ้นจี่",
  ],
  [
    "เครื่องดื่ม",
    "สายธาร ฟู้ดแอนด์เบฟ",
    75,
    29,
    "น้ำแร่ 500 มล.|น้ำส้มคั้นพาสเจอร์ไรส์|น้ำมะพร้าวหอม|น้ำลิ้นจี่|น้ำองุ่นแดง|น้ำแอปเปิลเขียว|น้ำเสาวรส|น้ำมะตูม|น้ำกระเจี๊ยบ|น้ำเก๊กฮวย|โซดามะนาว|โซดาบ๊วย",
  ],
  [
    "ของว่างท้องถิ่น",
    "ครัวลุ่มโขง",
    120,
    45,
    "ข้าวแต๋นน้ำแตงโม|กล้วยอบน้ำผึ้ง|ทองม้วนกะทิ|มะม่วงอบแห้ง|ข้าวเกรียบฟักทอง|มันม่วงอบกรอบ|มะพร้าวแก้ว|กล้วยเบรกแตก|คุกกี้งาดำ|ข้าวพองธัญพืช|สับปะรดกวน|ข้าวเกรียบเห็ด",
  ],
  [
    "อาหารเช้า",
    "บ้านธัญพืช",
    150,
    65,
    "กราโนล่าน้ำผึ้ง|กราโนล่าช็อกโกแลต|มูสลี่ผลไม้|ข้าวโอ๊ตพร้อมชง|ธัญพืชอัดแท่ง|อัลมอนด์อบ|เม็ดมะม่วงอบ|แครนเบอร์รีอบแห้ง|ซีเรียลข้าวกล้อง|นมถั่วเหลือง UHT|นมอัลมอนด์ UHT|นมข้าวโอ๊ต UHT",
  ],
  [
    "ของฝาก",
    "ละไม กิฟต์เฮาส์",
    180,
    155,
    "คุกกี้เนยกล่องเล็ก|ชุดชาดอกไม้|ชุดกาแฟดริป 5 ซอง|น้ำผึ้งดอกลำไย|กล่องขนมปังกรอบ|ชุดข้าวแต๋นสามรส|ชุดผลไม้อบรวม|กาแฟคั่วบด 100 กรัม|ชาผู่เอ๋อร์ 10 ซอง|ชุดถั่วรวม 3 รส|ช็อกโกแลตบาร์คู่|แยมเสาวรส 200 กรัม",
  ],
];
const models = [
  "unit",
  "category",
  "supplier",
  "product",
  "supplierProduct",
  "replenishmentRule",
  "promotion",
  "customer",
  "purchaseOrder",
  "purchaseOrderItem",
  "deliveryTrip",
  "dispatchOrder",
  "dispatchOrderItem",
  "stockRequest",
  "stockRequestItem",
  "stockLot",
  "stock",
  "stockMovement",
  "cashShift",
  "cashEntry",
  "saleOrder",
  "saleOrderItem",
  "wasteLog",
  "expense",
  "auditLog",
  "notification",
  "notificationRead",
  "forecastLog",
  "importJob",
];
const rows = Object.fromEntries(models.map((m) => [m, []]));
function add(model, data) {
  const row = { id: randomUUID(), ...data };
  rows[model].push(row);
  return row;
}
const identity = async (tx) =>
  Promise.all(
    ["user", "role", "permission", "rolePermission"].map((m) =>
      tx[m].findMany().then((a) => a.map((r) => JSON.stringify(r)).sort()),
    ),
  );
async function refresh(tx) {
  await tx.$executeRawUnsafe(
    'LOCK TABLE "User", "Role", "Permission", "RolePermission" IN SHARE MODE',
  );
  const snapshot = await identity(tx);
  const users = await tx.user.findMany({
    select: { email: true, id: true, outletId: true },
  });
  const uid = (prefix) =>
    users.find((u) => u.email === prefix + "@donutops.test").id;
  const warehouse = uid("produce"),
    manager = uid("manager"),
    admin = uid("admin"),
    account = uid("account");
  const staff = [
    "cashier",
    "cashier-ud-02",
    "cashier-kk-01",
    "cashier-kk-02",
  ].map(uid);
  const supervisors = ["sm-ud-01", "sm-ud-02", "sm-kk-01", "sm-kk-02"].map(uid);
  assert.equal(await tx.outlet.count(), 5);
  assert.equal(await tx.franchisee.count(), 2);
  const audit = (userId, action, entity, entityId, createdAt) =>
    add("auditLog", { userId, action, entity, entityId, createdAt });
  for (const [i, id] of ["fr_ud", "fr_kk"].entries()) {
    await tx.franchisee.update({
      where: { id },
      data: {
        name: ["หจก. อุดร เบคแอนด์บรู", "บริษัท แก่นนคร รีเทล จำกัด"][i],
        contact: ["ทีมสาขาอุดร", "ทีมสาขาขอนแก่น"][i],
        phone: "000000000" + i,
        email: "partner" + i + "@branchflow.example",
        royaltyPct: i ? 4 : 3.5,
        creditLimit: i ? 180000 : 150000,
        contractEnd: future(i ? 350 : 185),
      },
    });
  }
  for (const [i, id] of [...shops, dc].entries()) {
    await tx.outlet.update({
      where: { id },
      data: {
        name: locations[i] ?? "คลังกลาง • อุดรธานี",
        address: [
          "ถนนเพาะนิยม",
          "ถนนอุดรดุษฎี",
          "ถนนรอบบึง",
          "ถนนมิตรภาพ",
          "เขตโลจิสติกส์ ถนนเลี่ยงเมือง",
        ][i],
        active: true,
      },
    });
  }
  for (const name of ["ชิ้น", "ขวด", "กล่อง", "ถุง", "แพ็ก", "กระปุก", "ลัง"])
    add("unit", { name });
  const catalog = groups.map(
    ([name, supplier, shelfLifeDays, base, list], g) => {
      const categoryId = add("category", { name }).id;
      const supplierId = add("supplier", {
        name: supplier,
        contact: "ฝ่ายจัดส่ง " + supplier,
        email: "orders" + g + "@branchflow.example",
        phone: "000000002" + g,
        leadDays: 1 + (g % 3),
      }).id;
      return list.split("|").map((name, i) => {
        const sku = ["BK", "CF", "DR", "SN", "GR", "GF"][g] + String(i + 101);
        const retailPrice = g === 2 && i === 0 ? 12 : base + 5 * (i % 4);
        const costPrice = Math.round(
          retailPrice * (0.4 + ((i + g) % 6) * 0.04),
        );
        const stem = "885270" + String(100000 + g * 100 + i);
        const barcode =
          stem +
          ((10 -
            ([...stem].reduce((s, v, k) => s + Number(v) * (k % 2 ? 3 : 1), 0) %
              10)) %
            10);
        const p = add("product", {
          name,
          categoryId,
          sku,
          barcode,
          costPrice,
          retailPrice,
          wholesalePrice: Math.round(retailPrice * 0.8),
          shelfLifeDays,
          packSize: g === 5 ? 2 : 6,
        });
        add("supplierProduct", {
          supplierId,
          productId: p.id,
          unitCost: costPrice,
          packSize: p.packSize,
        });
        return p;
      });
    },
  );
  const products = catalog.flat();
  const promo = "อร่อยทุกวัน • ขนมอบลด 10%";
  add("promotion", {
    name: promo,
    type: "PERCENT_OFF",
    scope: "CATEGORY",
    scopeId: rows.category[0].id,
    percent: 10,
    validFrom: at(-13),
  });
  add("promotion", {
    name: "กาแฟสกัดเย็น ซื้อ 6 ฟรี 1",
    type: "BUY_X_GET_Y",
    scope: "PRODUCT",
    scopeId: catalog[1][0].id,
    buyQty: 6,
    getQty: 1,
  });
  add("promotion", {
    name: "ของฝากประจำเดือน ลด 5%",
    type: "PERCENT_OFF",
    scope: "CATEGORY",
    scopeId: rows.category[5].id,
    percent: 5,
    active: false,
  });
  const customers = [
    "สตูดิโอริมบึง",
    "ครัวกลางบ้านสวน",
    "ร้านกาแฟลานไม้",
    "โรงแรมแสงเช้า",
    "กลุ่มประชุมเมืองเก่า",
    "ทีมวิ่งวันอาทิตย์",
    "ศูนย์ประชุมแก่นเมือง",
    "ตลาดนัดงานคราฟต์",
  ].map((name, i) =>
    add("customer", {
      name,
      type: i < 4 ? "RESELLER" : "EVENT",
      phone: "000000004" + i,
      defaultTier: "WHOLESALE",
      creditLimit: 15000 + i * 5000,
    }),
  );
  const assortment = shops.map((outletId, i) =>
    catalog.flatMap((items, g) =>
      items
        .filter((p, j) => j < 4 || j % 4 === i || (i === 3 && j % 2 === 0))
        .map((p, j) => {
          add("replenishmentRule", {
            outletId,
            productId: p.id,
            minQty: g === 5 ? 3 : 8,
            maxQty: g === 5 ? 12 : 36,
            createdBy: supervisors[i],
          });
          return p;
        }),
    ),
  );
  const key = (outletId, p) => outletId + ":" + p.id;
  const balances = new Map();
  function lot(outletId, p, sourceId, receivedAt, origin) {
    const l = add("stockLot", {
      productId: p.id,
      outletId,
      qty: 0,
      unitCost: p.costPrice,
      sourceId,
      receivedAt,
      sourceType: origin ? "TRANSFER" : "PO",
      lotCode:
        origin?.lotCode ??
        p.sku + "-" + receivedAt.toISOString().slice(0, 10).replaceAll("-", ""),
      expiryDate:
        origin?.expiryDate ?? new Date(+receivedAt + p.shelfLifeDays * day),
    });
    balances.set(key(outletId, p), l);
    return l;
  }
  function move(l, type, delta, userId, refType, refId, createdAt) {
    l.qty += delta;
    add("stockMovement", {
      outletId: l.outletId,
      productId: l.productId,
      lotId: l.id,
      type,
      qty: Math.abs(delta),
      userId,
      refType,
      refId,
      createdAt,
    });
  }
  const alloc = (l, qty) => [
    {
      lotId: l.id,
      qty,
      lotCode: l.lotCode,
      expiryDate: l.expiryDate.toISOString(),
      unitCost: l.unitCost,
    },
  ];
  function purchase(g, d, status) {
    const po = add("purchaseOrder", {
      code: "PO-" + dateCode(d) + "-" + (g + 1),
      supplierId: rows.supplier[g].id,
      outletId: dc,
      status,
      createdBy: warehouse,
      approvedBy: status === "DRAFT" ? null : manager,
      totalCost: 0,
      createdAt: at(d - 2, 11),
      receivedAt: status === "RECEIVED" ? at(d, 4) : null,
    });
    audit(
      warehouse,
      po.receivedAt ? "RECEIVE" : "CREATE",
      "purchaseOrder",
      po.code,
      po.receivedAt ?? po.createdAt,
    );
    return po;
  }
  function dispatch(i, d, status, trip, tag) {
    const sent = status !== "DRAFT",
      received = status === "RECEIVED";
    const doc = add("dispatchOrder", {
      code: "DO-" + tag,
      tripId: trip.id,
      fromHubId: dc,
      toOutletId: shops[i],
      status,
      createdBy: warehouse,
      createdAt: at(d - 1, 17),
      dispatchedBy: sent ? warehouse : null,
      dispatchedAt: sent ? trip.departedAt : null,
      receivedBy: received ? supervisors[i] : null,
      receivedAt: received ? at(d, 7) : null,
    });
    audit(
      warehouse,
      sent ? "DISPATCH" : "CREATE",
      "dispatchOrder",
      doc.code,
      doc.dispatchedAt ?? doc.createdAt,
    );
    if (received)
      audit(
        supervisors[i],
        "RECEIVE",
        "dispatchOrder",
        doc.code,
        doc.receivedAt,
      );
    return doc;
  }

  const totals = new Map();
  for (let d = -62; d <= 0; d += 7) {
    const current = d === -6;
    const tag = dateCode(d);
    const trips = [0, 1].map((zone) =>
      add("deliveryTrip", {
        code: "TRIP-" + tag + "-" + zone,
        dcId: dc,
        routeName: zone ? "สายอุดร–ขอนแก่น" : "สายอุดรในเมือง",
        driverName: zone ? "พงศ์ • รถ 02" : "ภัทร • รถ 01",
        scheduledDate: at(d, 5),
        status: "COMPLETED",
        createdBy: warehouse,
        createdAt: at(d - 1, 15),
        departedAt: at(d, 5),
        completedAt: at(d, 8),
      }),
    );
    const pos = catalog.map((_, g) => purchase(g, d, "RECEIVED"));
    const sources = new Map(
      products.map((p) => [
        p.id,
        lot(
          dc,
          p,
          pos[rows.category.findIndex((c) => c.id === p.categoryId)].id,
          at(d, 4),
        ),
      ]),
    );
    for (const [i, outletId] of shops.entries()) {
      const doc = dispatch(
        i,
        d,
        "RECEIVED",
        trips[Math.floor(i / 2)],
        tag + "-" + (i + 1),
      );
      const goods = assortment[i];
      const store = new Map(
        goods.map((p) => [
          p.id,
          lot(outletId, p, doc.id, doc.receivedAt, sources.get(p.id)),
        ]),
      );
      for (let k = d; k < d + 7; k++) {
        const weekend = [0, 6].includes(
          new Date(midnight + k * day + 12 * 3600000).getUTCDay(),
        );
        const volume = Math.ceil(
          ([22, 17, 25, 31][i] + int(-4, 4)) *
            (weekend ? 1.33 : 1) *
            (k < -30 ? 0.88 : 1) *
            (k === 0 ? 0.66 : 1),
        );
        const cashierId = staff[i];
        const closedAt = at(k, k === 0 ? 14 : 20);
        const shift = add("cashShift", {
          outletId,
          cashierId,
          opening: 1000,
          openedAt: at(k, 7.5),
          closedAt,
          expected: 1000,
          counted: 0,
          approvedBy: k === 0 ? null : supervisors[i],
          approvedAt: k === 0 ? null : at(k, 20.3),
        });
        const entry = k % 3 === 0 ? -200 : 100;
        add("cashEntry", {
          shiftId: shift.id,
          amount: entry,
          note: entry < 0 ? "นำเงินสดส่งตู้กลาง" : "เพิ่มเงินทอน",
          createdAt: at(k, 11),
        });
        shift.expected += entry;
        for (let j = 0; j < volume; j++) {
          const wholesale = j === 0 && (k + i) % 3 === 0;
          const createdAt = at(
            k,
            8 + ((k === 0 ? 5.8 : 11.7) * (j + random())) / volume,
          );
          const code =
            (wholesale ? "WS" : "INV") +
            "-" +
            dateCode(k) +
            "-" +
            (i + 1) +
            "-" +
            String(j + 1).padStart(3, "0");
          const voided = j === 4 && (k + i) % 13 === 0;
          const sale = add("saleOrder", {
            code,
            outletId,
            cashierId: wholesale ? supervisors[i] : cashierId,
            shiftId: wholesale ? null : shift.id,
            orderType: wholesale ? "WHOLESALE" : "RETAIL",
            customerId: wholesale ? pick(customers).id : null,
            createdAt,
            status: voided ? "VOID" : "PAID",
            paymentMethod: wholesale
              ? "TRANSFER"
              : pick(["CASH", "CASH", "TRANSFER", "TRANSFER", "CARD"]),
            subtotal: 0,
            discount: 0,
            total: 0,
          });
          const basket = new Set([pick(goods.slice(0, 12)), pick(goods)]);
          if (random() < 0.35) basket.add(pick(goods));
          for (const p of basket) {
            const qty = wholesale ? int(8, 20) : int(1, 3);
            const unitPrice = wholesale ? p.wholesalePrice : p.retailPrice;
            const l = store.get(p.id);
            const lineTotal = qty * unitPrice;
            add("saleOrderItem", {
              orderId: sale.id,
              productId: p.id,
              qty,
              unitPrice,
              lineTotal,
              lotAllocations: alloc(l, qty),
            });
            sale.subtotal += lineTotal;
            if (
              !wholesale &&
              p.categoryId === rows.category[0].id &&
              k >= -13
            ) {
              sale.discount += lineTotal * 0.1;
              sale.promoApplied = promo + " (-10%)";
            }
            move(l, "OUT", -qty, sale.cashierId, "SALE", code, createdAt);
            if (voided)
              move(l, "IN", qty, supervisors[i], "VOID", code, createdAt);
          }
          sale.discount = money(sale.discount);
          sale.total = money(sale.subtotal - sale.discount);
          if (!voided && !wholesale && sale.paymentMethod === "CASH")
            shift.expected = money(shift.expected + sale.total);
          audit(sale.cashierId, "SALE", "saleOrder", code, createdAt);
          if (voided)
            audit(supervisors[i], "VOID", "saleOrder", code, createdAt);
        }
        shift.counted = money(shift.expected + (k === 0 && i === 1 ? -10 : 0));
        audit(cashierId, "SHIFT_CLOSE", "cashShift", shift.id, closedAt);
        const p = pick(goods.slice(0, 12)),
          l = store.get(p.id),
          qty = int(1, i === 1 ? 5 : 2);
        const w = add("wasteLog", {
          outletId,
          productId: p.id,
          lotId: l.id,
          qty,
          cost: qty * p.costPrice,
          reason: pick([
            "บรรจุภัณฑ์ชำรุด",
            "เสียหายขณะจัดเรียง",
            "คุณภาพไม่ผ่านเกณฑ์",
            "สินค้าเหลือหลังปิดกะ",
          ]),
          createdAt: at(k, k === 0 ? 13 : 19),
          userId: supervisors[i],
        });
        move(l, "WASTE", -qty, w.userId, "WASTE", w.id, w.createdAt);
      }
      const sr = add("stockRequest", {
        code: "SR-" + tag + "-" + i,
        outletId,
        hubId: dc,
        status: "CONVERTED",
        source: i % 2 ? "AUTO" : "MANUAL",
        createdBy: i % 2 ? null : supervisors[i],
        createdAt: at(d - 1, 12),
        handledAt: doc.createdAt,
        handledBy: warehouse,
        convertedDoId: doc.id,
        needByDate: at(d, 7),
      });
      for (const [j, p] of goods.entries()) {
        const l = store.get(p.id),
          origin = sources.get(p.id);
        const remain = current
          ? j % 9 === i
            ? int(1, 4)
            : p.sku.startsWith("GF")
              ? int(5, 12)
              : int(10, 34)
          : 0;
        const qty = remain - l.qty;
        if (!qty) {
          rows.stockLot.splice(rows.stockLot.indexOf(l), 1);
          continue;
        }
        move(
          l,
          "TRANSFER_IN",
          qty,
          supervisors[i],
          "DO",
          doc.code,
          doc.receivedAt,
        );
        move(
          origin,
          "TRANSFER_OUT",
          -qty,
          warehouse,
          "DO",
          doc.code,
          doc.dispatchedAt,
        );
        add("dispatchOrderItem", {
          dispatchId: doc.id,
          productId: p.id,
          qty,
          qtyReceived: qty,
          lotAllocations: alloc(origin, qty),
        });
        add("stockRequestItem", {
          requestId: sr.id,
          productId: p.id,
          qty,
          qtyApproved: qty,
        });
      }
      for (const [category, amount, note] of [
        ["ค่าขนส่ง", int(450, 900), "ค่าขนส่งประจำสัปดาห์"],
        ["ค่าแรง", int(3200, 4800), "ค่าพนักงานหน้าร้าน"],
        ["ค่าเช่า", int(1400, 2300), "ค่าเช่าพื้นที่รายสัปดาห์"],
        ["ค่าสาธารณูปโภค", int(480, 880), "ค่าไฟและน้ำ"],
      ]) {
        add("expense", {
          outletId,
          category,
          amount,
          note,
          userId: account,
          date: at(d + 5, 15),
        });
      }
    }
    for (const [g, items] of catalog.entries()) {
      const po = pos[g];
      for (const p of items) {
        const l = sources.get(p.id);
        const qty = (current ? int(70, 160) : 0) - l.qty;
        if (!qty) {
          rows.stockLot.splice(rows.stockLot.indexOf(l), 1);
          continue;
        }
        move(l, "IN", qty, warehouse, "PO", po.code, po.receivedAt);
        po.totalCost += qty * p.costPrice;
        add("purchaseOrderItem", {
          poId: po.id,
          productId: p.id,
          qty,
          qtyReceived: qty,
          unitCost: p.costPrice,
          lotCode: l.lotCode,
          expiryDate: l.expiryDate,
        });
      }
    }
    add("expense", {
      outletId: dc,
      category: "ค่าขนส่ง",
      note: "ค่าน้ำมันรอบกระจายสินค้า",
      amount: int(1100, 1900),
      date: at(d, 16),
      userId: account,
    });
  }
  for (const [g, items] of catalog.entries()) {
    const po = purchase(g, 1, g % 2 ? "DRAFT" : "APPROVED");
    for (const p of items.slice(0, 4)) {
      const qty = p.packSize * int(8, 20);
      add("purchaseOrderItem", {
        poId: po.id,
        productId: p.id,
        qty,
        unitCost: p.costPrice,
      });
      po.totalCost += qty * p.costPrice;
    }
    if (po.status === "DRAFT")
      add("notification", {
        type: "PO_PENDING",
        severity: "INFO",
        title: "รออนุมัติ " + po.code,
        body: rows.supplier[g].name + " • " + po.totalCost + " บาท",
        outletId: dc,
        refType: "PO",
        refId: po.id,
      });
  }
  for (const [i, outletId] of shops.entries()) {
    const pending = i % 2 === 0;
    const tag = dateCode(0) + "-R" + i;
    const trip = add("deliveryTrip", {
      code: "TRIP-" + tag,
      dcId: dc,
      routeName: "รอบเสริม " + locations[i],
      driverName: i < 2 ? "ภัทร • รถ 01" : "พงศ์ • รถ 02",
      scheduledDate: pending ? future(1) : at(0, 12),
      status: pending ? "PLANNED" : "DEPARTED",
      createdBy: warehouse,
      createdAt: at(-1, 16),
      departedAt: pending ? null : at(0, 12),
    });
    const doc = dispatch(i, 0, pending ? "DRAFT" : "DISPATCHED", trip, tag);
    const req = add("stockRequest", {
      code: "SR-" + tag,
      outletId,
      hubId: dc,
      status: "PENDING",
      source: pending ? "AUTO" : "MANUAL",
      createdBy: pending ? null : supervisors[i],
      createdAt: at(0, 10),
      needByDate: future(1),
      note: "เติมสินค้าขายดีสำหรับรอบเช้า",
    });
    for (const p of assortment[i].slice(0, 3)) {
      const origin = balances.get(key(dc, p)),
        qty = 12;
      add("dispatchOrderItem", {
        dispatchId: doc.id,
        productId: p.id,
        qty,
        ...(pending ? {} : { lotAllocations: alloc(origin, qty) }),
      });
      if (!pending)
        move(
          origin,
          "TRANSFER_OUT",
          -qty,
          warehouse,
          "DO",
          doc.code,
          doc.dispatchedAt,
        );
    }
    for (const p of assortment[i].slice(6, 9)) {
      add("stockRequestItem", { requestId: req.id, productId: p.id, qty: 18 });
    }
    for (const p of assortment[i]) {
      const l = balances.get(key(outletId, p));
      if (l.qty <= 8)
        add("notification", {
          outletId,
          type: "LOW_STOCK",
          severity: "WARN",
          title: p.name + " ใกล้หมด",
          body: locations[i] + " • เหลือ " + l.qty + " ชิ้น",
          refId: p.id,
          refType: "PRODUCT",
          createdAt: at(0, 13),
        });
      if (p.sku.startsWith("BK"))
        add("notification", {
          outletId,
          type: "EXPIRING",
          severity: "WARN",
          title: "ตรวจสอบล็อต " + l.lotCode,
          body: p.name + " หมดอายุภายใน 5 วัน",
          refType: "LOT",
          refId: l.id,
          createdAt: at(0, 9),
        });
    }
    if (!pending)
      add("notification", {
        outletId,
        type: "DO_PENDING",
        title: "รอตรวจรับ " + doc.code,
        body: "สินค้ารอบเสริม 3 รายการ",
        refId: doc.id,
        refType: "DO",
        createdAt: at(0, 12.2),
      });
  }

  // A second delivery of fresh bakery stock allows a split FEFO pick.
  const extra = purchase(0, 0, "RECEIVED");
  for (const p of catalog[0].slice(0, 4)) {
    const l = lot(dc, p, extra.id, extra.receivedAt);
    move(l, "IN", 60, warehouse, "PO", extra.code, extra.receivedAt);
    add("purchaseOrderItem", {
      poId: extra.id,
      productId: p.id,
      qty: 60,
      qtyReceived: 60,
      unitCost: p.costPrice,
      lotCode: l.lotCode,
      expiryDate: l.expiryDate,
    });
    extra.totalCost += p.costPrice * 60;
  }
  const journal = new Map();
  for (const m of rows.stockMovement)
    journal.set(
      m.lotId,
      (journal.get(m.lotId) || 0) +
        (["OUT", "TRANSFER_OUT", "WASTE"].includes(m.type) ? -m.qty : m.qty),
    );
  for (const l of rows.stockLot) {
    assert.ok(l.qty >= 0);
    assert.equal(l.qty, journal.get(l.id));
    const k = l.outletId + ":" + l.productId;
    if (!totals.has(k))
      totals.set(
        k,
        add("stock", { outletId: l.outletId, productId: l.productId, qty: 0 }),
      );
    totals.get(k).qty += l.qty;
  }
  const salesById = new Map(rows.saleOrder.map((o) => [o.id, o]));
  const sold = new Map();
  for (const item of rows.saleOrderItem) {
    const o = salesById.get(item.orderId);
    if (o.status === "VOID" || o.createdAt < at(-6)) continue;
    const k = o.outletId + ":" + item.productId;
    sold.set(k, (sold.get(k) || 0) + item.qty);
  }
  for (const r of rows.replenishmentRule) {
    const k = r.outletId + ":" + r.productId;
    const suggestedQty = Math.max(
      0,
      Math.min(r.maxQty, Math.ceil(((sold.get(k) ?? 0) * 3) / 7) + r.minQty) -
        totals.get(k).qty,
    );
    add("forecastLog", {
      outletId: r.outletId,
      productId: r.productId,
      forecastDate: future(1),
      suggestedQty,
      reason: "ยอดขาย 7 วันล่าสุด สำหรับ 3 วันถัดไป ก่อนหักของระหว่างทาง",
    });
  }
  for (const [g, items] of catalog.entries()) {
    add("importJob", {
      type: "PRODUCT",
      fileName: items[0].sku + "-catalog.xlsx",
      totalRows: items.length,
      okRows: items.length,
      userId: admin,
      createdAt: at(-67 + g / 6, 9),
    });
  }
  // Keep foreign-key dependencies ordered. Never delete users, roles, permissions or outlets.
  for (const m of [...models].reverse()) await tx[m].deleteMany();
  for (const m of models) {
    const data = rows[m];
    for (let i = 0; i < data.length; i += 800)
      await tx[m].createMany({ data: data.slice(i, i + 800) });
  }
  const mismatches = await tx.$queryRawUnsafe(
    'SELECT s.id FROM "Stock" s LEFT JOIN "StockLot" l ON s."outletId"=l."outletId" AND s."productId"=l."productId" GROUP BY s.id HAVING s.qty<>coalesce(sum(l.qty),0)',
  );
  assert.equal(mismatches.length, 0);
  const cash = await tx.$queryRawUnsafe(
    `SELECT s.id FROM "CashShift" s WHERE s.expected<>s.opening+coalesce((SELECT sum(amount) FROM "CashEntry" WHERE "shiftId"=s.id),0)+coalesce((SELECT sum(total) FROM "SaleOrder" WHERE "shiftId"=s.id AND status='PAID' AND "paymentMethod"='CASH'),0)`,
  );
  assert.equal(cash.length, 0);
  if (JSON.stringify(snapshot) !== JSON.stringify(await identity(tx)))
    throw Error("Account or permissions changed");
  console.log({
    preservedUsers: users.length,
    stockErrors: mismatches.length,
    cashErrors: cash.length,
    ...Object.fromEntries(models.map((m) => [m, rows[m].length])),
  });
  if (!commit) throw rollback;
}
const rollback = new Error("preview");
db.$transaction(refresh, { timeout: 150000, isolationLevel: "Serializable" })
  .then(() => console.log("Committed"))
  .catch((e) => {
    if (e === rollback) console.log("Preview rolled back");
    else {
      console.error("Portfolio refresh failed");
      process.exitCode = 1;
    }
  })
  .finally(() => db.$disconnect());
