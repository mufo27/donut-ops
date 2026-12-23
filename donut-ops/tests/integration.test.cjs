const test = require("node:test");
const assert = require("node:assert/strict");
const { PrismaClient } = require("@prisma/client");
const { spawn } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const base = "http://127.0.0.1:33147";

async function signIn(name) {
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
  return async (path, body, expected = 200, method = body ? "POST" : "GET") => {
    const r = await fetch(base + "/api/v1/" + path, {
      headers: { cookie: session, "Content-Type": "application/json" },
      method,
      body: JSON.stringify(body),
    });
    const json = await r.json();
    if (expected)
      assert.equal(r.status, expected, path + " " + JSON.stringify(json.error));
    return expected ? json.data : r.status;
  };
}

test("seeded BranchFlow transactions", { timeout: 90000 }, async (t) => {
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
  const call = await signIn("cashier");
  const manager = await signIn("sm-ud-01");
  const outletId = "out_ud1";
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
  const sale = () => ({
    outletId,
    shiftId: shift.id,
    requestId: crypto.randomUUID(),
    items: [{ productId, qty: 1 }],
  });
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
  const voidSale = () => call("sales/" + order.id + "/void", {}, 0);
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
  await call("shifts", { action: "approve", outletId, id: shift.id }, 403);
  await manager("shifts", { action: "approve", outletId, id: shift.id });
  const dc = await signIn("produce");
  const sku = "p_D003";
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
  const send = () => dc("dispatch/" + doc.id + "/dispatch", {}, 0, "PATCH");
  assert.deepEqual((await Promise.all([send(), send()])).sort(), [200, 409]);
  assert.equal(await balance("out_dc"), origin - 3);
  const line = await db.dispatchOrderItem.findFirstOrThrow({
    where: { dispatchId: doc.id },
  });
  assert.equal(line.lotAllocations[0].lotCode, "L-D003-A");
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
  const exec = await signIn("exec");
  const report = await exec("reports/executive?days=7");
  assert.ok(report.branches.length > 0);
  assert.ok(Array.isArray(report.wasteReasons));
});
