import { ApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";

type User = {
  outletId: string | null;
  scopeOutlets: string[] | null;
  permissions: string[];
};

// returns a Prisma where fragment for outletId, enforcing scope
export function outletFilter(user: User, requested?: string) {
  if (user.scopeOutlets === null) {
    return requested ? { outletId: requested } : {};
  }
  // scoped roles: must be within their outlets
  if (requested) {
    if (!user.scopeOutlets.includes(requested))
      throw new ApiError("OUT_OF_SCOPE", "ไม่มีสิทธิ์เข้าถึงข้อมูลสาขานี้", 403);
    return { outletId: requested };
  }
  return { outletId: { in: user.scopeOutlets } };
}

// returns a Prisma where fragment for outletId or region (non-DC stores only)
export async function resolveScopeFilter(
  user: User,
  outletId?: string,
  region?: string,
) {
  if (outletId || !region) return outletFilter(user, outletId);
  const outlets = await prisma.outlet.findMany({
    where: {
      active: true,
      region,
      type: { not: "DISTRIBUTION_CENTER" },
    },
    select: { id: true },
  });
  let ids = outlets.map((o) => o.id);
  if (user.scopeOutlets !== null) {
    ids = ids.filter((id) => user.scopeOutlets!.includes(id));
  }
  return { outletId: { in: ids } };
}

// assert a single outlet is in scope
export function assertScope(user: User, outletId: string) {
  if (user.scopeOutlets === null) return;
  if (!user.scopeOutlets.includes(outletId))
    throw new ApiError("OUT_OF_SCOPE", "ไม่มีสิทธิ์เข้าถึงข้อมูลสาขานี้", 403);
}

export function defaultOutlet(user: User): string | null {
  if (user.outletId) return user.outletId;
  if (user.scopeOutlets && user.scopeOutlets.length)
    return user.scopeOutlets[0];
  return null;
}
