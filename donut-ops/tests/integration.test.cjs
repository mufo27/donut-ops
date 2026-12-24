const test = require("node:test");
const assert = require("node:assert/strict");
const { PrismaClient } = require("@prisma/client");
const { spawn } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const review =
  process.env.BRANCHFLOW_API_REVIEW === "1"
    ? require("./api-review.cjs")
    : null;
const base = "http://127.0.0.1:33147";

async function signIn(name, context) {
  const csrf = await fetch(base + "/api/auth/csrf");
  const cookie = (res) =>
    res.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
  const res = await fetch(base + "/api/auth/callback/credentials", {
    method: "POST",
    redirect: "manual",
    headers: { cookie: cookie(csrf) },
    body: new URLSearchParams({
      csrfToken: (await csrf.json()).csrfToken,
      email: name + "@donutops.test",
      password: "123456",
      json: "true",
    }),
  });
  const session = cookie(res);
  assert.ok(session.includes("session-token"), "Sign-in failed");
  if (context)
    await context.addCookies(
      session
        .split("; ")
        .filter((c) => c.includes("session-token"))
        .map((c) => ({
          name: c.split("=")[0],
          value: c.slice(c.indexOf("=") + 1),
          url: base,
        })),
    );
  return async (path, body, expected = 200, method = body ? "POST" : "GET") => {
    const r = await fetch(base + "/api/v1/" + path, {
      headers: { cookie: session, "Content-Type": "application/json" },
      method,
      body: JSON.stringify(body),
    });
    review?.observe(method, path, r.status);
    if (path === "reports/export" && r.ok) {
      assert.equal(r.status, expected);
      const workbook = new (require("exceljs").Workbook)();
      await workbook.xlsx.load(await r.arrayBuffer());
      if (body?.from)
        return workbook.getWorksheet("กระทบยอด").getRow(2).values.slice(1);
      return workbook.getWorksheet("เครือข่ายสาขา").getColumn(1).values.slice(2);
    }
    const json = await r.json();
    if (expected)
      assert.equal(r.status, expected, path + " " + JSON.stringify(json.error));
    return expected ? json.data : r.status;
  };
}

test("seeded BranchFlow transactions", { timeout: 180000 }, async (t) => {
  const url = new URL(process.env.DATABASE_URL);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/branchflow_test");
  const db = new PrismaClient();
  const server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "33147",
    ],
    {
      env: {
        ...process.env,
        BRANCHFLOW_ENV: "test",
        NEXTAUTH_URL: base,
        NEXTAUTH_SECRET: crypto.randomUUID(),
      },
      stdio: "inherit",
      windowsHide: true,
    },
  );
  t.after(async () => {
    server.kill();
    await db.$disconnect();
  });
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) throw Error("Server failed");
    try {
      if ((await fetch(base + "/api/auth/csrf")).ok) break;
    } catch {}
    await delay(500);
  }
  if (process.env.BRANCHFLOW_RESPONSIVE === "1")
    return require("./responsive.cjs")(base, signIn);
  const call = await signIn("cashier");
  const manager = await signIn("sm-ud-01");
  const outletId = "out_ud1";
  const all = ["out_dc", "out_ud1", "out_ud2", "out_kk1", "out_kk2"];
  for (const [login, ids, exportAllowed, purchaseAllowed] of [
    ["admin", all, false, false],
    ["exec", all, true, true],
    ["account", all, true, true],
    ["manager", ["out_ud1", "out_ud2"], true, true],
    ["produce", ["out_dc"], false, true],
    ["sm-ud-01", [outletId], false, false],
    ["cashier", [outletId], false, false],
  ]) {
    await t.test(`scope and export: ${login}`, async () => {
      const api = await signIn(login);
      const { outlets } = await api("outlets/mine");
      assert.deepEqual(outlets.map((o) => o.id).sort(), [...ids].sort());
      const stockPath = "stock?outletId=" + ids[0];
      if (login === "admin") await api(stockPath, undefined, 403);
      else {
        const rows = await api(stockPath);
        assert.ok(rows.length && rows.every((r) => r.outletId === ids[0]));
      }
      await api("purchase-orders", undefined, purchaseAllowed ? 200 : 403);
      const outside = all.find((id) => !ids.includes(id));
      if (outside) {
        await api("stock?outletId=" + outside, undefined, 403);
        await api("reports/export", { outletId: outside }, 403);
      }
      const names = await api("reports/export", {}, exportAllowed ? 200 : 403);
      if (exportAllowed)
        assert.deepEqual(names.sort(), outlets.map((o) => o.name).sort());
    });
  }
  await call("sales?outletId=out_ud2", undefined, 403);
  const suggestions = await manager(
    "replenishment/suggest?outletId=" + outletId + "&days=14&horizon=3",
  );
  assert.ok(suggestions.length > 0);
  const first = await db.stockLot.findFirstOrThrow({ where: { outletId } });
  const extra = await db.stockLot.create({
    data: {
      outletId,
      productId: first.productId,
      lotCode: crypto.randomUUID(),
      qty: 0,
      expiryDate: new Date(Date.now() + 86400000),
      sourceType: "ADJUST",
    },
  });
  const adjust = (lotId, value) =>
    manager("stock/adjust", {
      outletId,
      productId: first.productId,
      lotId,
      mode: "delta",
      value,
      reason: "integration",
    });
  const total = async () =>
    Number(
      (
        await db.stock.findUniqueOrThrow({
          where: {
            outletId_productId: { outletId, productId: first.productId },
          },
        })
      ).qty,
    );
  const before = await total();
  await Promise.all([adjust(first.id, 2), adjust(extra.id, 3)]);
  assert.equal(await total(), before + 5);
  await Promise.all([adjust(first.id, -2), adjust(extra.id, -3)]);
  assert.equal(await total(), before);
  const shift = await call("shifts", { outletId, action: "open", amount: 150 });
  await call("shifts", {
    outletId,
    action: "entry",
    direction: "out",
    note: "change",
    id: shift.id,
    amount: 20,
  });
  const row = await db.stockLot.findFirstOrThrow({
    where: { outletId, qty: { gte: 10 }, expiryDate: { gt: new Date() } },
    orderBy: { expiryDate: "asc" },
  });
  const productId = row.productId;
  const stock = async () =>
    Number(
      (
        await db.stock.findUniqueOrThrow({
          where: { outletId_productId: { outletId, productId } },
        })
      ).qty,
    );
  const initial = await stock();
  const missing = [{ productId: crypto.randomUUID(), qty: 1 }];
  await call("promotions/preview", { items: missing }, 404);
  const { total: expectedTotal } = await call("promotions/preview", {
    items: [{ productId, qty: 1 }],
  });
  const sale = () => ({
    expectedTotal,
    outletId,
    shiftId: shift.id,
    requestId: crypto.randomUUID(),
    items: [{ productId, qty: 1 }],
  });
  await call("sales", { ...sale(), items: missing }, 404);
  await call("sales", { ...sale(), expectedTotal: expectedTotal + 1 }, 409);
  await call("sales", { ...sale(), expectedTotal: undefined }, 422);
  assert.equal(await stock(), initial);
  const orders = await Promise.all(
    Array.from({ length: 4 }, () => call("sales", sale(), 201)),
  );
  assert.equal(new Set(orders.map((o) => o.code)).size, 4);
  const same = sale();
  assert.deepEqual(
    (
      await Promise.all([call("sales", same, 0), call("sales", same, 0)])
    ).sort(),
    [201, 409],
  );
  assert.equal(await stock(), initial - 5);
  const order = await db.saleOrder.findUniqueOrThrow({
    where: { code: orders[0].code },
  });
  await call("sales/" + order.id + "/void", {}, 400);
  assert.equal(await stock(), initial - 5);
  const voidSale = () =>
    call("sales/" + order.id + "/void", { reason: "integration" }, 0);
  assert.deepEqual(
    (await Promise.all([voidSale(), voidSale()])).sort(),
    [200, 409],
  );
  assert.equal(await stock(), initial - 4);
  const lots = await db.stockLot.aggregate({
    where: { outletId, productId },
    _sum: { qty: true },
  });
  assert.equal(Number(lots._sum.qty), await stock());
  const anotherShift = await manager("shifts", {
    outletId,
    action: "open",
    amount: 0,
  });
  const anotherSale = await manager(
    "sales",
    { ...sale(), shiftId: anotherShift.id },
    201,
  );
  const otherBill = await db.saleOrder.findUniqueOrThrow({
    where: { code: anotherSale.code },
  });
  const ownBills = await call("sales");
  assert.equal(ownBills.length, 5);
  await call("sales/" + otherBill.id + "/void", { reason: "test" }, 403);
  assert.ok(!ownBills.some((s) => s.id === otherBill.id));
  await manager("sales/" + otherBill.id + "/void", { reason: "test" });
  await manager("shifts", {
    action: "close",
    id: anotherShift.id,
    outletId,
    amount: 0,
  });
  const openOrder = ownBills.find((b) => b.canVoid);
  assert.ok(
    (await manager("sales")).some((b) => b.id === openOrder.id && b.canVoid),
  );
  const current = await call("shifts?outletId=" + outletId);
  assert.equal(current.active.expected, 130 + current.active.cash);
  const close = () =>
    call(
      "shifts",
      {
        action: "close",
        outletId,
        id: shift.id,
        amount: current.active.expected,
      },
      0,
    );
  assert.deepEqual((await Promise.all([close(), close()])).sort(), [200, 409]);
  await call("sales", sale(), 409);
  assert.equal((await call("sales")).length, 0);
  await manager("sales/" + openOrder.id + "/void", { reason: "test" }, 409);
  assert.equal(await stock(), initial - 4);
  await call("shifts", { action: "approve", outletId, id: shift.id }, 403);
  await manager("shifts", { action: "approve", outletId, id: shift.id });
  const dc = await signIn("produce");
  const grid = await dc("products?page=2&sort=sku");
  assert.ok(grid.total > 20);
  assert.equal(grid.rows.length, Math.min(20, grid.total - 20));
  await dc("products?page=1&export=csv", undefined, 403);
  await dc("openapi", undefined, 403);
  const admin = await signIn("admin");
  const exec = await signIn("exec");
  const region = await signIn("manager");
  await manager("reports/purchase-by-supplier?outletId=out_dc", undefined, 403);
  const account = await signIn("account");
  const closed = (await account("shifts?outletId=" + outletId)).history;
  assert.ok(closed.some((s) => s.id === shift.id && !s.canApprove));
  await account("shifts", { action: "open", outletId, amount: 0 }, 403);
  await call("waste", { outletId, productId, qty: 1 }, 400);
  await manager(
    "stock/adjust",
    { outletId, productId, lotId: row.id, mode: "delta", value: 1 },
    400,
  );
  await account("expenses", { outletId, category: "test", amount: 10 }, 400);
  await account(
    "expenses",
    { outletId, category: "test", amount: 10, note: "test" },
    201,
  );
  assert.equal(await stock(), initial - 4);
  const log = await region("audit-logs?entity=saleOrder");
  assert.ok(log.some((l) => l.action === "VOID" && l.reason === "integration"));
  const otherRegion = await signIn("manager2");
  assert.ok(
    !(await otherRegion("audit-logs")).some((l) => l.entityId === order.code),
  );
  assert.ok(!("costPrice" in (await call("products"))[0]));
  assert.ok(!("unitCost" in (await manager("stock/lots"))[0]));
  assert.ok(!("grossProfit" in (await manager("reports/summary"))));
  assert.ok("grossProfit" in (await account("reports/summary")));
  await dc("products", {}, 403);
  await dc("promotions", {}, 403);
  await dc("import/jobs", undefined, 403);
  await dc("import/products", {}, 403);
  await dc("products");
  const supplier = await db.supplier.findFirstOrThrow();
  const po = await dc(
    "purchase-orders",
    {
      outletId: "out_dc",
      supplierId: supplier.id,
      items: [{ productId, qty: 2 }],
    },
    201,
  );
  const path = "purchase-orders/" + po.id;
  await region(path, undefined, 403);
  await region(path + "/approve", {}, 403, "PATCH");
  await dc(path + "/approve", {}, 403, "PATCH");
  assert.equal((await dc(path)).status, "DRAFT");
  assert.ok(
    (await exec("work")).some((r) => r.group === "pending" && r.id === po.id),
  );
  assert.ok(!(await region("work")).some((r) => r.id === po.id));
  await manager("work?outletId=out_dc", undefined, 403);
  await admin(path + "/approve", {}, 403, "PATCH");
  const approve = () => exec(path + "/approve", {}, 0, "PATCH");
  assert.deepEqual(
    (await Promise.all([approve(), approve()])).sort(),
    [200, 409],
  );
  assert.equal((await dc(path)).status, "APPROVED");
  const after = await exec("work");
  assert.deepEqual(
    after
      .filter((r) => r.id === po.id)
      .map((r) => r.group)
      .sort(),
    ["history", "receiving"],
  );
  await admin(
    "purchase-orders",
    {
      outletId: "out_dc",
      supplierId: supplier.id,
      items: [{ productId, qty: 1, unitCost: 7 }],
    },
    403,
  );
  // Model a historical PO whose creator now holds the approval role.
  const fixturePO = async (login, outletId) => {
    const creator = await db.user.findUniqueOrThrow({
      where: { email: login + "@donutops.test" },
      select: { id: true },
    });
    return db.purchaseOrder.create({
      data: {
        code: crypto.randomUUID(),
        createdBy: creator.id,
        outletId,
        supplierId: supplier.id,
        totalCost: 7,
        items: { create: { productId, qty: 1, unitCost: 7 } },
      },
    });
  };
  const own = await fixturePO("exec", "out_dc");
  await exec("purchase-orders/" + own.id + "/approve", {}, 403, "PATCH");
  const second = await db.outlet.create({
    data: {
      code: "TEST-" + crypto.randomUUID(),
      name: "ศูนย์ทดสอบ",
      type: "DISTRIBUTION_CENTER",
      region: "อุดรธานี",
    },
  });
  try {
    const assigned = await fixturePO("produce", second.id);
    const assignedPath = "purchase-orders/" + assigned.id;
    await dc(assignedPath, undefined, 403);
    await dc("stock?outletId=" + second.id, undefined, 403);
    assert.deepEqual(
      (await dc("outlets/hubs")).map((d) => d.id),
      ["out_dc"],
    );
    await otherRegion(assignedPath + "/approve", {}, 403, "PATCH");
    assert.ok(
      (await region("purchase-orders")).some(
        (p) => p.id === assigned.id && p.canApprove,
      ),
    );
    await region(assignedPath + "/approve", {}, 200, "PATCH");
    assert.equal((await region(assignedPath)).status, "APPROVED");
  } finally {
    // Seeding retains outlets, and exports include inactive ones.
    await db.$transaction([
      db.purchaseOrderItem.deleteMany({
        where: { po: { outletId: second.id } },
      }),
      db.purchaseOrder.deleteMany({ where: { outletId: second.id } }),
      db.outlet.delete({ where: { id: second.id } }),
    ]);
  }
  const sku = "p_N001";
  const balance = async (location) =>
    Number(
      (
        await db.stock.findUniqueOrThrow({
          where: { outletId_productId: { outletId: location, productId: sku } },
        })
      ).qty,
    );
  const origin = await balance("out_dc");
  const dest = await balance(outletId);
  const doc = await dc(
    "dispatch",
    {
      fromHubId: "out_dc",
      toOutletId: outletId,
      items: [{ productId: sku, qty: 3 }],
    },
    201,
  );
  const otherStore = await signIn("sm-ud-02");
  await otherStore("dispatch/" + doc.id, undefined, 403);
  await manager("dispatch/" + doc.id);
  await dc("dispatch/" + doc.id);
  await region("dispatch/" + doc.id);
  await region("dispatch/" + doc.id + "/dispatch", {}, 403, "PATCH");
  await region("dispatch", {}, 403);
  await dc(
    "dispatch",
    {
      fromHubId: second.id,
      toOutletId: outletId,
      items: [{ productId: sku, qty: 1 }],
    },
    403,
  );
  const send = () => dc("dispatch/" + doc.id + "/dispatch", {}, 0, "PATCH");
  assert.deepEqual((await Promise.all([send(), send()])).sort(), [200, 409]);
  assert.equal(await balance("out_dc"), origin - 3);
  const line = await db.dispatchOrderItem.findFirstOrThrow({
    where: { dispatchId: doc.id },
  });
  assert.equal(line.lotAllocations[0].lotCode, "L-N001-A");
  await manager("dispatch/" + doc.id + "/receive", { items: [] }, 422);
  await manager(
    "dispatch/" + doc.id + "/receive",
    {
      items: [
        { productId: sku, qtyReceived: 1 },
        { productId: sku, qtyReceived: 1 },
      ],
    },
    422,
  );
  const receive = () =>
    manager(
      "dispatch/" + doc.id + "/receive",
      { items: [{ productId: sku, qtyReceived: 2 }] },
      0,
    );
  assert.deepEqual(
    (await Promise.all([receive(), receive()])).sort(),
    [200, 409],
  );
  assert.equal(await balance(outletId), dest + 2);
  await region("forecast/purchase?dcId=out_dc", undefined, 403);
  await dc("forecast/purchase?dcId=out_ud1", undefined, 403);
  await dc("forecast/purchase?dcId=out_dc");
  const requestBody = { outletId, items: [{ productId: sku, qty: 1 }] };
  await otherStore("stock-requests", requestBody, 403);
  await dc("stock-requests", requestBody, 403);
  const request = await manager("stock-requests", requestBody, 201);
  const sr = "stock-requests/" + request.id;
  await manager(sr + "/convert", {}, 403);
  await manager(sr + "/reject", {}, 403);
  await otherStore(sr, {}, 403, "PATCH");
  await dc(sr + "/reject", {});
  await dc(sr + "/convert", {}, 422);
  assert.equal(await balance(outletId), dest + 2);
  await t.test("partial purchase, request, dispatch and trip", async () => {
    const item = (await dc(path)).items[0];
    const receivePO = () =>
      dc(
        path + "/receive",
        {
          items: [
            {
              itemId: item.id,
              qtyReceived: 1,
              lotCode: crypto.randomUUID(),
              expiryDate: new Date(Date.now() + 60 * 86400000),
            },
          ],
        },
        0,
      );
    assert.deepEqual(
      (await Promise.all([receivePO(), receivePO()])).sort(),
      [200, 409],
    );
    const next = await manager("stock-requests", requestBody, 201);
    const converted = await dc(
      "stock-requests/" + next.id + "/convert",
      {},
      201,
    );
    const dispatchId = converted.dispatchOrderId;
    const trip = await dc(
      "trips",
      {
        dcId: "out_dc",
        routeName: "test",
        scheduledDate: new Date(),
        dispatchIds: [dispatchId],
      },
      201,
    );
    const link = "trips/" + trip.id;
    await otherStore(link, undefined, 403);
    assert.equal((await manager(link)).dispatches.length, 1);
    await dc(link + "/depart", {});
    await dc(link + "/complete", {}, 422);
    await manager("dispatch/" + dispatchId + "/receive", {
      items: [{ productId: sku, qtyReceived: 1 }],
    });
    await dc(link + "/complete", {});
    assert.equal(await balance(outletId), dest + 3);
    const excess = await dc(
      "dispatch",
      {
        fromHubId: "out_dc",
        toOutletId: outletId,
        items: [{ productId: sku, qty: 999999 }],
      },
      201,
    );
    const blocked = await dc(
      "trips",
      {
        dcId: "out_dc",
        routeName: "blocked",
        scheduledDate: new Date(),
        dispatchIds: [excess.id],
      },
      201,
    );
    const saved = await balance("out_dc");
    await dc("trips/" + blocked.id + "/depart", {}, 422);
    assert.equal(await balance("out_dc"), saved);
  });
  const from = "2020-01-01T00:00:00Z",
    to = new Date().toISOString();
  const finance = (
    await account(
      "reports/finance?outletId=" + outletId + "&from=" + from + "&to=" + to,
    )
  )[0];
  assert.deepEqual(
    await account("reports/export", { outletId, from, to }),
    [
      "name",
      "CASH",
      "TRANSFER",
      "CARD",
      "revenue",
      "wholesale",
      "voided",
      "cost",
      "waste",
      "expenses",
      "variance",
      "profit",
    ].map((key) => finance[key]),
  );
  await manager("reports/finance", undefined, 403);
  const generate = () =>
    manager(
      "replenishment/generate",
      { outletId, items: [{ productId: "p_K002", qty: 2 }] },
      0,
    );
  assert.deepEqual(
    (await Promise.all([generate(), generate()])).sort(),
    [201, 422],
  );
  await t.test("two registers compete for the final unit", async () => {
    const productId = "p_K001";
    const lots = await db.stockLot.findMany({
      where: {
        productId,
        outletId,
        expiryDate: { gt: new Date() },
        qty: { gt: 0 },
      },
    });
    assert.ok(lots.length);
    for (const [index, lot] of lots.entries()) {
      const delta = (index === 0 ? 1 : 0) - Number(lot.qty);
      await db.stockLot.update({
        where: { id: lot.id },
        data: { qty: { increment: delta } },
      });
      await db.stock.update({
        where: { outletId_productId: { productId, outletId } },
        data: { qty: { increment: delta } },
      });
    }
    const items = [{ productId, qty: 1 }];
    const { total } = await call("promotions/preview", { items });
    const registers = await Promise.all(
      [manager, call].map(async (api) => {
        const { id } = await api("shifts", {
          action: "open",
          amount: 0,
          outletId,
        });
        return () =>
          api(
            "sales",
            {
              items,
              outletId,
              requestId: crypto.randomUUID(),
              shiftId: id,
              expectedTotal: total,
            },
            0,
          );
      }),
    );
    const outcomes = (
      await Promise.all(registers.map((sell) => sell()))
    ).sort();
    assert.equal(outcomes[0], 201);
    assert.ok([400, 409, 422].includes(outcomes[1]));
    const check = (await call("stock?outletId=" + outletId)).find(
      (s) => s.productId === productId,
    );
    assert.equal(check.available, 0);
    assert.equal(check.mismatch, false);
  });
  if (review)
    await t.test("API route contracts", () =>
      review.check({
        base,
        signIn,
        db,
        admin,
        manager,
        account,
        region,
        exec,
        dc,
        call,
      }),
    );
  if (process.env.BRANCHFLOW_BROWSER === "1")
    await t.test("browser states and carts", () =>
      require("./browser.cjs")(base, signIn),
    );
  const report = await exec("reports/executive?days=7");
  assert.ok(report.branches.length > 0);
  assert.ok(Array.isArray(report.wasteReasons));
  await t.test("audit metadata and volume", async () => {
    const logs = await db.auditLog.findMany({ select: { meta: true } });
    assert.ok(logs.length);
    assert.doesNotMatch(
      JSON.stringify(logs),
      /password|accessToken|postgresql:\/\/|authorization|session-token/i,
    );
    if (process.env.BRANCHFLOW_VOLUME !== "1") return;
    const { cashierId, outletId } = await db.saleOrder.findFirstOrThrow({
      where: { outletId: "out_ud1" },
    });
    const { productId } = await db.saleOrderItem.findFirstOrThrow();
    const prefix = "perf-" + crypto.randomUUID();
    const orders = Array.from({ length: 5000 }, (_, i) => ({
      id: prefix + i,
      code: prefix + i,
      outletId,
      cashierId,
      total: 30,
      subtotal: 30,
      discount: 0,
    }));
    try {
      await db.saleOrder.createMany({ data: orders });
      await db.saleOrderItem.createMany({
        data: orders.map(({ id }) => ({
          orderId: id,
          productId,
          qty: 1,
          unitPrice: 30,
          lineTotal: 30,
          lotAllocations: [{ qty: 1, unitCost: 12 }],
        })),
      });
      for (const path of [
        "reports/finance?outletId=out_ud1&from=2020-01-01",
        "stock?outletId=out_ud1",
      ]) {
        const times = [];
        for (let i = 0; i < 11; i++) {
          const start = performance.now();
          const rows = await exec(path);
          if (i) times.push(Math.round(performance.now() - start));
          assert.ok(rows.length);
          if (path.startsWith("reports")) assert.ok(rows[0].revenue >= 150000);
        }
        times.sort((a, b) => a - b);
        console.log(path, "5000 orders p50/p95 ms", times[4], times[9]);
      }
    } finally {
      await db.saleOrder.deleteMany({ where: { id: { startsWith: prefix } } });
    }
  });
});
