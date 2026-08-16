import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL! }),
});

const [username, password, roleArg] = process.argv.slice(2);

if (!username || !password) {
  console.log("Cach dung: npm run user -- <tai_khoan> <mat_khau> [student|admin]");
  process.exit(1);
}

const role = roleArg === "admin" ? "admin" : "student";

async function main() {
  const passwordHash = await bcrypt.hash(password, 10);
  const existing = await db.user.findUnique({ where: { username } });

  if (existing) {
    await db.user.update({
      where: { username },
      data: { passwordHash, isActive: true },
    });
    console.log(`Da doi mat khau cho "${username}" (vai tro: ${existing.role})`);
  } else {
    await db.user.create({
      data: { username, passwordHash, role, displayName: username },
    });
    console.log(`Da tao "${username}" / "${password}" - vai tro: ${role}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
