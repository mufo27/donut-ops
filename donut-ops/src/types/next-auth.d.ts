import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      name: string;
      email: string;
      roleId: string;
      roleName: string;
      outletId: string | null;
      outletName: string | null;
      region: string | null;
      scopeOutlets: string[] | null; // null = เห็นทุกสาขา (บทบาทระดับเครือข่าย)
      permissions: string[];
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    roleId: string;
    roleName: string;
    outletId: string | null;
    outletName: string | null;
    region: string | null;
    scopeOutlets: string[] | null;
    permissions: string[];
  }
}
