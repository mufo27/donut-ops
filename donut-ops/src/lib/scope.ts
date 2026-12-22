import { ApiError } from "@/lib/api";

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
