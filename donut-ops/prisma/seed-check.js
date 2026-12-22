const { PrismaClient } = require("@prisma/client");
const p = new PrismaClient();
p.outlet
  .count()
  .then((c) => process.exit(c === 0 ? 0 : 1))
  .catch(() => process.exit(0))
  .finally(() => p.$disconnect());
