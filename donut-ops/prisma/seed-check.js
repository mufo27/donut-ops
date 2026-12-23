const { PrismaClient, Prisma } = require("@prisma/client");
const db = new PrismaClient();
async function empty() {
  for (const { name, fields } of Prisma.dmmf.datamodel.models) {
    const table = db[name[0].toLowerCase() + name.slice(1)];
    if (
      await table.findFirst({
        select: { [fields.find((f) => f.kind === "scalar").name]: true },
      })
    )
      return false;
  }
  return true;
}
empty()
  .then((isEmpty) => {
    process.exitCode = isEmpty ? 0 : 1;
  })
  .catch(() => {
    process.exitCode = 2;
  })
  .finally(() => db.$disconnect());
