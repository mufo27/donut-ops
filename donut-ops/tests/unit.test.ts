import {
  buildCacheKey,
  getCacheDriver,
  getOrSetCache,
  timeBucket,
  type CacheStore,
} from "../src/lib/cache";
import {
  canSeed,
  loginEnabled,
  demoEnabled,
  errorEvent,
} from "../src/lib/runtime";
import test from "node:test";
import assert from "node:assert/strict";
import { refill, lotBalances } from "../src/lib/inventory";
import { soldCost } from "../src/lib/calc";
import { pickFefo } from "../src/lib/fefo";
import { outletFilter } from "../src/lib/scope";
import { Prisma } from "@prisma/client";
import { applyPromotions } from "../src/lib/promo";
import { promotionCreate } from "../src/lib/promotionFields";
import { reportPeriod } from "../src/lib/reportPeriod";
import { priceOrder } from "../src/lib/pricing";

test("retail applies promotions and ignores wholesale discounts", () => {
  const products = [
    {
      id: "a",
      active: true,
      categoryId: "food",
      retailPrice: new Prisma.Decimal(25),
      wholesalePrice: new Prisma.Decimal(18),
    },
  ];
  const items = [{ productId: "a", qty: 2 }];
  const promos = [
    {
      id: "p",
      name: "Sale",
      type: "PERCENT_OFF",
      scope: "CATEGORY",
      scopeId: "food",
      percent: 10,
      bundlePrice: null,
      buyQty: null,
      getQty: null,
    },
  ];
  const retail = priceOrder(items, products, "RETAIL", promos, 30);
  assert.equal(retail.subtotal, 50);
  assert.equal(retail.discount, 5);
  assert.equal(retail.total, 45);
  assert.equal(retail.applied.length, 1);
  const wholesale = priceOrder(items, products, "WHOLESALE", promos, 3);
  assert.equal(wholesale.total, 33);
  assert.deepEqual(wholesale.applied, []);
});
test("wholesale uses fallback pricing and caps the discount at subtotal", () => {
  const result = priceOrder(
    [{ productId: "b", qty: 3 }],
    [
      {
        id: "b",
        categoryId: "food",
        active: true,
        retailPrice: new Prisma.Decimal(25),
        wholesalePrice: new Prisma.Decimal(0),
      },
    ],
    "WHOLESALE",
    [],
    100,
  );
  assert.equal(result.lines[0].unitPrice, 20);
  assert.equal(result.discount, 60);
  assert.equal(result.total, 0);
});
test("missing or inactive products cannot be priced", () => {
  const items = [{ productId: "c", qty: 1 }];
  const inactive = {
    id: "c",
    categoryId: "food",
    active: false,
    retailPrice: new Prisma.Decimal(5),
    wholesalePrice: new Prisma.Decimal(4),
  };
  for (const products of [[], [inactive]])
    assert.throws(() => priceOrder(items, products, "RETAIL", []), {
      code: "NOT_FOUND",
    });
});

test("expired inventory cannot satisfy replenishment demand", () => {
  const balances = lotBalances(
    [0, 30, 1].map((d, i) => ({
      outletId: "A",
      productId: "B",
      expiryDate: new Date(d * 86400000),
      qty: [80, 16, 4][i],
    })),
    0,
  );
  assert.deepEqual(balances.get("A:B"), {
    available: 20,
    expired: 80,
    expiring: 4,
  });
  assert.equal(refill(10, 100, 20, 0, 0, 0, 1), 80);
});
test("forecast respects incoming quantity, safety and pack size", () => {
  assert.equal(refill(5, 40, 3, 4, 5, 3, 6), 18);
  assert.equal(refill(5, 40, 3, 40, 5, 3, 6), 0);
  assert.equal(refill(5, 40, 3, 0, 100, 3, 6), 37);
});
test("historical lot costs and legacy fallback", () => {
  const item = {
    qty: 3,
    productId: "a",
    lotAllocations: [
      { qty: 1, unitCost: 2 },
      { qty: 2, unitCost: 3 },
    ],
  };
  assert.equal(soldCost(item, { a: 10 }), 8);
  assert.equal(soldCost({ ...item, lotAllocations: null }, { a: 10 }), 30);
});
test("restricted users cannot select another outlet", () => {
  const user = { outletId: "a", scopeOutlets: ["a"], permissions: [] };
  assert.throws(() => outletFilter(user, "b"), { status: 403 });
  assert.deepEqual(outletFilter(user), { outletId: { in: ["a"] } });
});
test("FEFO skips expired stock and splits eligible lots", async () => {
  const db = {
    stockLot: {
      findMany: async () =>
        [-1, 1, 2].map((d) => ({
          id: String(d),
          expiryDate: new Date(Date.now() + d * 86400000),
          qty: 4,
          unitCost: 5,
        })),
    },
  } as unknown as Prisma.TransactionClient;
  const key = { outletId: "a", productId: "b" };
  assert.deepEqual(
    (await pickFefo(db, key, 5)).map((a) => [a.lotId, a.qty]),
    [
      ["1", 4],
      ["2", 1],
    ],
  );
  await assert.rejects(pickFefo(db, key, 9), { code: "INSUFFICIENT_STOCK" });
  const expired = {
    stockLot: { findMany: async () => [{ qty: 4, expiryDate: new Date(0) }] },
  } as unknown as Prisma.TransactionClient;
  await assert.rejects(pickFefo(expired, key, 9), {
    code: "LOT_EXPIRED",
    status: 422,
  });
  await assert.rejects(pickFefo(db, key, NaN), { code: "VALIDATION" });
});

test("Thai midnight and five-day expiry boundaries", () => {
  const now = Date.parse("2026-12-23T00:00:00+07:00");
  const result = lotBalances(
    [-1, 0, 1, 5 * 86400000, 5 * 86400000 + 1].map((ms) => ({
      outletId: "a",
      productId: "b",
      expiryDate: new Date(now + ms),
      qty: 1,
    })),
    now,
  );
  assert.deepEqual(result.get("a:b"), {
    available: 3,
    expiring: 2,
    expired: 2,
  });
});
test("protected environments isolate login and seed", () => {
  const env = {
    NEXTAUTH_URL: "https://example.invalid",
    NEXTAUTH_SECRET: "x".repeat(32),
    DATABASE_URL: "postgres:" + "//127.0.0.1/branchflow_test",
  };
  assert.ok(canSeed(env));
  assert.ok(!loginEnabled(env));
  assert.ok(demoEnabled({ BRANCHFLOW_ENV: "demo" }));
  for (const BRANCHFLOW_ENV of ["staging", "production"]) {
    const protectedEnv = { ...env, BRANCHFLOW_ENV };
    assert.ok(!canSeed(protectedEnv));
    assert.ok(loginEnabled(protectedEnv));
    assert.ok(!loginEnabled({ ...protectedEnv, NEXTAUTH_SECRET: "" }));
    assert.ok(!demoEnabled({ ...protectedEnv, BRANCHFLOW_PORTFOLIO: "1" }));
    assert.ok(!loginEnabled({ ...protectedEnv, BRANCHFLOW_PORTFOLIO: "1" }));
  }
});
test("errors discard sensitive metadata", () => {
  const event = errorEvent("api", {
    code: "P2002",
    message: "private",
    meta: { token: "private" },
  });
  assert.equal(event.code, "P2002");
  assert.ok(event.id);
  assert.doesNotMatch(JSON.stringify(event), /private/);
  assert.equal(errorEvent("audit", { code: "private" }).code, "INTERNAL");
});

test("cache driver selects upstash, redis, or none", () => {
  assert.equal(getCacheDriver({}), "none");
  assert.equal(
    getCacheDriver({ REDIS_URL: "redis://127.0.0.1:6379" }),
    "redis",
  );
  assert.equal(
    getCacheDriver({
      REDIS_URL: "redis://127.0.0.1:6379",
      UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "tok",
    }),
    "upstash",
  );
});

test("cache keys isolate env, scope, permission, and params", () => {
  const base = {
    resource: "reports:summary",
    env: { BRANCHFLOW_ENV: "production" },
    scope: ["b", "a"],
    perm: "fin",
    params: { days: 30, region: "BKK" },
  };
  const sameScopeOrder = buildCacheKey({ ...base, scope: ["a", "b"] });
  assert.equal(buildCacheKey(base), sameScopeOrder);
  assert.notEqual(
    buildCacheKey(base),
    buildCacheKey({ ...base, env: { BRANCHFLOW_ENV: "staging" } }),
  );
  assert.notEqual(buildCacheKey(base), buildCacheKey({ ...base, scope: null }));
  assert.notEqual(
    buildCacheKey(base),
    buildCacheKey({ ...base, perm: "nofin" }),
  );
  assert.notEqual(
    buildCacheKey(base),
    buildCacheKey({ ...base, params: { days: 7, region: "BKK" } }),
  );
  assert.equal(timeBucket("2026-12-01", 60, 125_000), "2026-12-01");
  assert.equal(timeBucket(null, 60, 125_000), "120000");
});

test("cache helper handles HIT, MISS, and fail-open BYPASS", async () => {
  const mem = new Map<string, unknown>();
  const store: CacheStore = {
    async get<T>(key: string) {
      return (mem.get(key) as T) ?? null;
    },
    async set(key: string, value: unknown) {
      mem.set(key, value);
    },
  };
  let calls = 0;
  const load = async () => ({ count: ++calls });

  const miss = await getOrSetCache("k1", 60, load, { store });
  assert.deepEqual(miss, { data: { count: 1 }, status: "MISS" });
  const hit = await getOrSetCache("k1", 60, load, { store });
  assert.deepEqual(hit, { data: { count: 1 }, status: "HIT" });
  assert.equal(calls, 1);

  const bypass = await getOrSetCache("k2", 60, load, { store: null });
  assert.deepEqual(bypass, { data: { count: 2 }, status: "BYPASS" });

  const broken: CacheStore = {
    async get() {
      throw new Error("redis down");
    },
    async set() {
      throw new Error("redis down");
    },
  };
  const fallback = await getOrSetCache("k3", 60, load, { store: broken });
  assert.deepEqual(fallback, { data: { count: 3 }, status: "BYPASS" });
});

test("promotion windows use inclusive start and exclusive end across Thai midnight", () => {
  const window = {
    name: "night",
    type: "PERCENT_OFF",
    percent: 10,
    validFrom: "2026-12-24T00:00:00+07:00",
    validTo: "2026-12-24T01:00:00+07:00",
  };
  const p = {
    id: "1",
    scopeId: null,
    buyQty: null,
    getQty: null,
    bundlePrice: null,
    percent: 10,
    ...promotionCreate.parse(window),
  };
  const discount = (time: string) =>
    applyPromotions(
      [{ productId: "a", categoryId: "c", qty: 1, unitPrice: 100 }],
      [p],
      new Date(time),
    ).discount;
  assert.equal(discount("2026-12-23T16:59:59Z"), 0);
  assert.equal(discount("2026-12-23T17:00:00Z"), 10);
  assert.equal(discount("2026-12-23T18:00:00Z"), 0);
  assert.equal(
    promotionCreate.safeParse({ ...window, validTo: window.validFrom }).success,
    false,
  );
});

test("report periods count Thai calendar days, including the current day", () => {
  const params = new URLSearchParams({ to: "2026-12-24T17:30:00Z" });
  assert.equal(
    reportPeriod(params).from.toISOString(),
    "2026-12-24T17:00:00.000Z",
  );
  assert.equal(
    reportPeriod(params, 7).from.toISOString(),
    "2026-12-18T17:00:00.000Z",
  );
  params.set("from", "2026-12-26T00:00:00Z");
  assert.throws(() => reportPeriod(params), { code: "VALIDATION" });
});
