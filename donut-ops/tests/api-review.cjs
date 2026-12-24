const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright-core");

const root = path.join(__dirname, "../src/app/api/v1");
const definitions = fs
  .readdirSync(root, { recursive: true })
  .filter((f) => f.endsWith("route.ts"))
  .flatMap((file) => {
    const source = fs.readFileSync(path.join(root, file), "utf8");
    const route = file.split(path.sep).slice(0, -1).join("/");
    const matcher = new RegExp("^" + route.replace(/\[\w+\]/g, "[^/]+") + "$");
    return Array.from(
      source.matchAll(
        /export (?:const |async function )(GET|POST|PATCH|PUT|DELETE)\b/g,
      ),
      ([, method]) => ({ method, route, matcher, passed: false }),
    );
  })
  .sort(
    (a, b) => Number(a.route.includes("[")) - Number(b.route.includes("[")),
  );
function observe(method, url, status) {
  if (status < 200 || status >= 300) return;
  const entry = definitions.find(
    (d) => d.method === method && d.matcher.test(url.split("?")[0]),
  );
  assert.ok(entry, method + " route missing");
  entry.passed = true;
}

async function check({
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
}) {
  const unique = crypto.randomUUID().slice(0, 8);
  const outletId = "out_ud1",
    productId = "p_N001";
  for (const [api, urls] of [
    [
      admin,
      [
        "admin/console",
        "audit-logs",
        "categories",
        "franchisees",
        "import/jobs",
        "outlets",
        "permissions",
        "products",
        "promotions",
        "roles",
        "suppliers",
        "units",
        "users",
      ],
    ],
    [
      call,
      [
        "products/lookup?barcode=8850000000003",
        "stock/expiring",
        "stock/lots",
        "stock/movements",
        "notifications/unread-count",
        "outlets/mine",
      ],
    ],
    [
      region,
      [
        "forecast/replenishment?outletId=out_ud1",
        "reports/network",
        "reports/sales-trend",
        "reports/summary",
      ],
    ],
    [
      dc,
      [
        "outlets/dispatchable",
        "outlets/hubs",
        "trips",
        "stock-requests",
        "dispatch",
        "work",
        "purchase-orders",
        "forecast/purchase",
      ],
    ],
    [
      manager,
      [
        "customers",
        "replenishment/rules",
        "replenishment/suggest",
        "stock",
        "waste",
      ],
    ],
    [
      account,
      [
        "expenses",
        "shifts",
        "sales",
        "reports/finance",
        "reports/purchase-by-supplier",
      ],
    ],
    [
      exec,
      [
        "reports/executive",
        "reports/products-performance",
        "reports/expiring",
        "reports/warehouse",
      ],
    ],
  ])
    for (const url of urls) assert.notEqual(await api(url), undefined, url);

  await region("reports/network?from=invalid", undefined, 422);
  await exec("reports/warehouse?days=bad", undefined, 400);
  await account("reports/export", { from: "bad" }, 422);
  await account("expenses?from=2026-02-30", undefined, 400);
  await admin("categories", { name: " " }, 400);
  const temp = async (api, key, body) => {
    const created = await api(key, body, 201);
    const url = key + "/" + created.id;
    const name = "updated-" + unique;
    const updated = await api(url, { ...body, name }, 200, "PUT");
    assert.equal(updated.name, name);
    await api(url, undefined, 200, "DELETE");
  };
  for (const key of ["categories", "units", "suppliers", "franchisees"])
    await temp(admin, key, { name: "review-" + unique });
  await temp(manager, "customers", { name: "review-" + unique });
  await temp(admin, "outlets", {
    name: "review-" + unique,
    code: unique,
    type: "SHOP",
    hubId: "out_dc",
  });

  const category = await db.category.findFirstOrThrow();
  await temp(admin, "products", {
    name: unique,
    sku: unique,
    categoryId: category.id,
    retailPrice: 10,
    wholesalePrice: 8,
  });
  const salesRows = await account(
    "reports/finance?orderType=WHOLESALE&from=2020-01-01",
  );
  assert.ok(
    salesRows.length &&
      salesRows.every((r) => r.id && r.revenue === r.wholesale),
  );
  const archived = await admin(
    "outlets",
    { name: unique, code: "C" + unique, type: "SHOP", active: false },
    201,
  );
  const archivedUrl = "reports/finance?outletId=" + archived.id;
  assert.deepEqual(await account(archivedUrl), []);
  await account(
    "expenses",
    { outletId: archived.id, category: "review", amount: 12, note: "test" },
    201,
  );
  const history = await account(archivedUrl);
  assert.equal(history[0].active, false);
  assert.equal(history[0].expenses, 12);
  assert.deepEqual(await account("reports/export", { outletId: archived.id }), [
    archived.name,
  ]);
  await db.expense.deleteMany({ where: { outletId: archived.id } });
  await admin("outlets/" + archived.id, undefined, 200, "DELETE");
  const promo = {
    name: unique,
    type: "PERCENT_OFF",
    scope: "PRODUCT",
    scopeId: productId,
    percent: 5,
    validFrom: "2100-01-01T00:00:00+07:00",
  };
  const items = [{ productId, qty: 1 }];
  const before = await call("promotions/preview", { items });
  await admin("promotions", { ...promo, validTo: promo.validFrom }, 400);
  const created = await admin("promotions", promo, 201);
  assert.deepEqual(await call("promotions/preview", { items }), before);
  await admin("promotions/" + created.id, { active: false }, 200, "PUT");
  await admin("promotions/" + created.id, undefined, 200, "DELETE");
  const role = await admin(
    "roles",
    {
      name: "TEST_" + unique.toUpperCase(),
      permissions: ["notification.read"],
    },
    201,
  );
  await admin("roles/" + role.id, { description: "review" }, 200, "PATCH");
  await admin("roles/" + role.id, undefined, 200, "DELETE");
  const cashierRole = await db.role.findUniqueOrThrow({
    where: { name: "CASHIER" },
  });
  const person = await admin(
    "users",
    {
      firstName: "Test",
      lastName: "Branch",
      email: unique + "@example.test",
      roleId: cashierRole.id,
      outletId,
      password: crypto.randomUUID(),
    },
    201,
  );
  const personPath = "users/" + person.id;
  await admin(personPath, { firstName: "Tester" }, 200, "PATCH");
  await admin(personPath, undefined, 200, "DELETE");
  await admin(personPath + "/restore", {});
  await admin(personPath, undefined, 200, "DELETE");
  const supplier = await admin("suppliers", { name: unique }, 201);
  const prices = "suppliers/" + supplier.id + "/products";
  await admin(prices, { items: [{ productId, unitCost: 5 }] }, 200, "PUT");
  assert.equal((await dc(prices))[0].unitCost, 5);
  await admin("suppliers/" + supplier.id, undefined, 200, "DELETE");
  const vendor = await db.supplier.findFirstOrThrow();
  const po = await dc(
    "purchase-orders",
    { supplierId: vendor.id, outletId: "out_dc", items },
    201,
  );
  await dc("purchase-orders/" + po.id, {}, 200, "PATCH");
  const req = await manager("stock-requests", { outletId, items }, 201);
  await manager("stock-requests/" + req.id, {}, 200, "PATCH");
  const item = await admin(
    "products",
    {
      name: unique,
      sku: unique,
      categoryId: category.id,
      retailPrice: 10,
      wholesalePrice: 8,
    },
    201,
  );
  const rule = await manager(
    "replenishment/rules",
    { outletId, productId: item.id, minQty: 1, maxQty: 3 },
    201,
  );
  await manager("replenishment/rules/" + rule.id, { maxQty: 4 }, 200, "PUT");
  await manager("replenishment/rules/" + rule.id, undefined, 200, "DELETE");
  await admin("products/" + item.id, undefined, 200, "DELETE");
  await manager(
    "waste",
    { outletId, productId, qty: 1, reason: "Review" },
    201,
  );
  const job = await dc(
    "dispatch",
    { fromHubId: "out_dc", toOutletId: outletId, items },
    201,
  );
  const trip = () =>
    dc(
      "trips",
      { dcId: "out_dc", scheduledDate: new Date(), routeName: "Test" },
      201,
    );
  const t1 = await trip(),
    t2 = await trip();
  const add = (t) =>
    dc("trips/" + t.id, { addDispatchIds: [job.id] }, 0, "PATCH");
  assert.deepEqual((await Promise.all([add(t1), add(t2)])).sort(), [200, 409]);
  for (const t of [t1, t2])
    await dc("trips/" + t.id + "/cancel", {}, 200, "PATCH");
  assert.equal(
    (await db.dispatchOrder.findUniqueOrThrow({ where: { id: job.id } }))
      .tripId,
    null,
  );
  const notices = await dc("notifications");
  assert.ok(notices.length);
  await dc("notifications/" + notices[0].id + "/read", {});
  await dc("notifications/read-all", {});
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const context = await browser.newContext({ baseURL: base });
    await signIn("admin", context);
    const api = context.request;
    const spec = await api.get("/api/v1/openapi");
    assert.equal(spec.status(), 200);
    assert.ok((await spec.json()).paths);
    observe("GET", "openapi", spec.status());
    const template = await api.get("/api/v1/import/template/products");
    assert.equal(template.status(), 200);
    observe("GET", "import/template/products", template.status());
    const load = await api.post("/api/v1/import/products", {
      multipart: {
        file: {
          name: "products.xlsx",
          mimeType:
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          buffer: await template.body(),
        },
      },
    });
    assert.equal(load.status(), 201);
    assert.equal((await load.json()).data.okRows, 1);
    observe("POST", "import/products", load.status());
  } finally {
    await browser.close();
  }
  const missed = definitions
    .filter((d) => !d.passed)
    .map((d) => d.method + " " + d.route);
  console.log(
    "API result",
    definitions.length - missed.length,
    definitions.length,
    "missing",
    missed.join(", "),
  );
  assert.deepEqual(missed, []);
}
module.exports = { observe, check };
