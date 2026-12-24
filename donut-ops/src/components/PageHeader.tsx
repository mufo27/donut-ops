"use client";
import type { ReactNode } from "react";
import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import { navigation } from "@/lib/navigation";
import { useViewScope } from "@/hooks/useOutlet";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
} = {}) {
  const { data } = useSession();
  const path = usePathname();
  const scope = useViewScope();
  const user = data?.user;
  const resolvedTitle =
    title ??
    (user
      ? navigation(user.roleName, user.permissions, true, scope.kind).find(
          (item) => item.key === path,
        )?.label
      : undefined);

  if (!description && !actions) {
    return (
      <h1 className="text-xl font-semibold leading-snug sm:text-2xl">
        {resolvedTitle}
      </h1>
    );
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 space-y-0.5">
        <h1 className="text-xl font-semibold leading-snug sm:text-2xl">
          {resolvedTitle}
        </h1>
        {description && (
          <p className="text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      )}
    </div>
  );
}
