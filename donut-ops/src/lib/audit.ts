import { errorEvent } from "@/lib/runtime";
import { prisma } from "@/lib/prisma";

export async function audit(opts: {
  userId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  meta?: any;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: opts.userId ?? null,
        action: opts.action,
        entity: opts.entity,
        entityId: opts.entityId ?? null,
        meta: opts.meta ?? undefined,
      },
    });
  } catch (e) {
    console.error(errorEvent("audit", e));
  }
}
