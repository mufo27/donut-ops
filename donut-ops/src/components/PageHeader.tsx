"use client";
import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import { navigation } from "@/lib/navigation";
export function PageHeader() {
  const { data } = useSession(),
    path = usePathname();
  const user = data?.user;
  return (
    <h1 className="text-2xl font-semibold tracking-tight">
      {user &&
        navigation(user.roleName, user.permissions, true).find(
          (item) => item.key === path,
        )?.label}
    </h1>
  );
}
