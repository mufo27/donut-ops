import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

export async function documentCode(
  prefix: string,
  db: Prisma.TransactionClient = prisma,
) {
  const period = new Date()
    .toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" })
    .slice(0, 7)
    .replace("-", "");
  const key = prefix + "-" + period;
  const counter = await db.documentCounter.upsert({
    where: { prefix: key },
    create: { prefix: key, value: 1 },
    update: { value: { increment: 1 } },
  });
  return key + "-" + String(counter.value).padStart(5, "0");
}
