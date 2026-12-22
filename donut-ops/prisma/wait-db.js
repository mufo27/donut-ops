const { PrismaClient } = require("@prisma/client");
const p = new PrismaClient();
p.$queryRaw`SELECT 1`
  .then(() => {
    console.log("[wait-db] up");
    process.exit(0);
  })
  .catch((e) => {
    console.log("[wait-db] not ready:", e.message);
    process.exit(1);
  })
  .finally(() => p.$disconnect());
