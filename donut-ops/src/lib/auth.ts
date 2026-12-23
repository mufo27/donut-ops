import { loginEnabled, demoEnabled, errorEvent } from "@/lib/runtime";
import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { permissionsForRole, GLOBAL_ROLES } from "@/lib/rbac";

async function buildScope(
  roleName: string,
  outletId: string | null,
  region: string | null,
) {
  if (GLOBAL_ROLES.includes(roleName)) return null;
  if (roleName === "NETWORK_MANAGER") {
    if (!region) return [];
    const outs = await prisma.outlet.findMany({
      where: { region, active: true },
      select: { id: true },
    });
    return outs.map((o) => o.id);
  }
  if (!outletId) return [];
  const outlet = await prisma.outlet.findFirst({
    where: {
      id: outletId,
      active: true,
      type:
        roleName === "DC_STAFF"
          ? "DISTRIBUTION_CENTER"
          : { not: "DISTRIBUTION_CENTER" },
    },
    select: { id: true },
  });
  return outlet ? [outlet.id] : [];
}

export const authOptions: NextAuthOptions = {
  logger: {
    error() {
      console.error(errorEvent("auth", null));
    },
  },
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
  secret: process.env.NEXTAUTH_SECRET,
  pages: { signIn: "/login" },
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (
          !loginEnabled() ||
          (!demoEnabled() &&
            process.env.BRANCHFLOW_ENV !== "test" &&
            process.env.BRANCHFLOW_ENV !== "development" &&
            process.env.NODE_ENV !== "development" &&
            credentials?.password === "123456")
        )
          return null;
        if (!credentials?.email || !credentials?.password) return null;
        const user = await prisma.user.findUnique({
          where: { email: credentials.email.toLowerCase() },
          include: { role: true },
        });
        // บัญชีที่ถูกพักใช้งาน (soft delete) หรือสถานะไม่ใช่ "ทำงาน" → ห้ามเข้าระบบ
        if (!user || user.deletedAt || user.status !== "ACTIVE") return null;
        if (!(await bcrypt.compare(credentials.password, user.passwordHash)))
          return null;
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          roleId: user.roleId,
        } as any;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (!loginEnabled())
        return { ...token, id: "", scopeOutlets: [], permissions: [] };
      if (user || token.id) {
        const uid = user?.id ?? token.id;
        const u = await prisma.user.findUnique({
          where: { id: uid },
          include: {
            role: {
              include: {
                permissions: { include: { permission: true } },
              },
            },
            outlet: true,
          },
        });
        if (!u || u.deletedAt || u.status !== "ACTIVE")
          return { ...token, id: "", scopeOutlets: [], permissions: [] };
        token.id = uid;
        token.roleId = u.roleId;
        token.roleName = u.role.name;
        token.outletId = u.outletId;
        token.outletName = u.outlet?.name ?? null;
        token.region = u.region;
        token.scopeOutlets = await buildScope(
          u.role.name,
          u.outletId,
          u.region,
        );
        const dbPerms = u.role.permissions.map((rp) => rp.permission.key);
        const permissions =
          dbPerms.length > 0 ? dbPerms : permissionsForRole(u.role.name);
        // Keep shared demo logins intact while visitors test business workflows.
        token.permissions =
          process.env.BRANCHFLOW_PORTFOLIO === "1"
            ? permissions.filter(
                (key) => key !== "user.write" && key !== "user.delete",
              )
            : permissions;
        token.name = u.name;
        token.email = u.email;
      }
      return token;
    },
    async session({ session, token }) {
      session.user = {
        id: token.id,
        name: token.name as string,
        email: token.email as string,
        roleId: token.roleId,
        roleName: token.roleName,
        outletId: token.outletId,
        outletName: token.outletName ?? null,
        region: token.region,
        scopeOutlets: token.scopeOutlets,
        permissions: token.permissions,
      };
      return session;
    },
  },
};
