import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("DATABASE_URL is not set");
}
const prisma = new PrismaClient({ adapter: new PrismaLibSql({ url }) });

const TEST_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@example.com";
const TEST_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "password123";

async function main() {
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);
  const user = await prisma.user.upsert({
    where: { email: TEST_EMAIL },
    update: { passwordHash },
    create: {
      email: TEST_EMAIL,
      passwordHash,
      name: "Test Admin",
    },
  });
  console.log(`Seeded admin: ${user.email} (password: ${TEST_PASSWORD})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
