import { handler, ok, requirePerm } from "@/lib/api";
import { PERMISSIONS } from "@/lib/rbac";

export const GET = handler(async () => {
  await requirePerm("user.read");
  return ok([...PERMISSIONS]);
});
