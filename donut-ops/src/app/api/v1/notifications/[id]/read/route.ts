import { prisma } from "@/lib/prisma";
import { handler, ok, requireAuth } from "@/lib/api";

export const POST = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    await requireAuth();
    const n = await prisma.notification.update({
      where: { id: params.id },
      data: { read: true },
    });
    return ok(n);
  },
);
