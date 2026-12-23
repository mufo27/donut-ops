import {
  buildCacheKey,
  getOrSetCache,
  okCached,
  timeBucket,
} from "@/lib/cache";
import { prisma } from "@/lib/prisma";
import { handler, requirePerm, num } from "@/lib/api";
import { resolveScopeFilter } from "@/lib/scope";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("report.read");
  const url = new URL(req.url);
  const days = Number(url.searchParams.get("days") ?? 30);
  const filter = await resolveScopeFilter(
    user,
    url.searchParams.get("outletId") || undefined,
    url.searchParams.get("region") || undefined,
  );
  const cacheKey = buildCacheKey({
    resource: "reports:sales-trend",
    scope: user.scopeOutlets,
    params: {
      days,
      from: timeBucket(url.searchParams.get("from"), 60),
      outletId: url.searchParams.get("outletId") || "",
      region: url.searchParams.get("region") || "",
    },
  });
  const { data, status } = await getOrSetCache(cacheKey, 60, async () => {
    const orders = await prisma.saleOrder.findMany({
      where: {
        status: "PAID",
        createdAt: {
          gte: url.searchParams.has("from")
            ? new Date(url.searchParams.get("from")!)
            : new Date(Date.now() - days * 86400000),
        },
        ...filter,
      },
    });
    const map: Record<
      string,
      { date: string; revenue: number; orders: number }
    > = {};
    for (const o of orders) {
      const d = new Date(o.createdAt.getTime() + 7 * 3600000)
        .toISOString()
        .slice(0, 10);
      map[d] = map[d] || { date: d, revenue: 0, orders: 0 };
      map[d].revenue += num(o.total);
      map[d].orders += 1;
    }
    return Object.values(map).sort((a, b) => a.date.localeCompare(b.date));
  });
  return okCached(data, status);
});

// Vercel: route นี้ aggregate ข้อมูลหลายพันแถว ให้มีเวลาสูงสุด 60 วินาที
export const maxDuration = 60;
