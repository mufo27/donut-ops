"use client";
import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import { navigation } from "@/lib/navigation";
import { useViewScope } from "@/hooks/useOutlet";
export function PageHeader() {
  const { data } = useSession(),
    path = usePathname(),
    scope = useViewScope();
  const user = data?.user;
  return (
    <h1 className="text-2xl font-semibold tracking-tight">
      {user &&
        navigation(user.roleName, user.permissions, true, scope.kind).find(
          (item) => item.key === path,
        )?.label}
    </h1>
  );
}
