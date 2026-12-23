import type { Session } from "next-auth";

export function mayApprovePurchase(
  user: Session["user"],
  po: {
    createdBy: string | null;
    outletId: string;
    status: string;
    outlet: { region: string | null; type: string };
  },
) {
  if (
    !user.permissions.includes("purchase.approve") ||
    po.createdBy === user.id ||
    po.status !== "DRAFT" ||
    po.outlet.type !== "DISTRIBUTION_CENTER"
  )
    return false;
  if (!po.outlet.region?.trim()) return user.roleName === "EXECUTIVE";
  return (
    user.roleName === "NETWORK_MANAGER" &&
    user.region === po.outlet.region &&
    !!user.scopeOutlets?.includes(po.outletId)
  );
}
