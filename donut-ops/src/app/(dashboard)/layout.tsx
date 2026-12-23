import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import AppShell from "@/components/AppShell";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <AppShell
      user={{
        id: user.id,
        name: user.name,
        roleName: user.roleName,
        outletId: user.outletId,
        outletName: user.outletName ?? null,
        region: user.region ?? null,
        scopeOutlets: user.scopeOutlets,
        permissions: user.permissions,
      }}
    >
      {children}
    </AppShell>
  );
}
