// Tạo dữ liệu khởi tạo: tài khoản admin đầu tiên.
//
// Chạy bằng lệnh:  npm run seed
//
// Chạy nhiều lần cũng không sao — nếu tài khoản đã tồn tại thì bỏ qua,
// không ghi đè mật khẩu bạn đã đổi.
//
// File này chạy ngoài Next.js nên phải tự nạp file .env bằng dotenv,
// và nhập PrismaClient theo đường dẫn tương đối thay vì bí danh "@/".

import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";

const ADMIN_USERNAME = "admin";
const ADMIN_PASSWORD = "admin123";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('Thiếu DATABASE_URL trong file .env (ví dụ: "file:./dev.db")');
}

const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });

async function main() {
  const existing = await db.user.findUnique({
    where: { username: ADMIN_USERNAME },
  });

  if (existing) {
    console.log(`Tài khoản "${ADMIN_USERNAME}" đã tồn tại, không tạo lại.`);
    return;
  }

  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);

  await db.user.create({
    data: {
      username: ADMIN_USERNAME,
      passwordHash,
      role: "admin",
      displayName: "Quản trị viên",
    },
  });

  console.log("─".repeat(56));
  console.log("  Đã tạo tài khoản admin đầu tiên");
  console.log(`  Tài khoản: ${ADMIN_USERNAME}`);
  console.log(`  Mật khẩu:  ${ADMIN_PASSWORD}`);
  console.log("");
  console.log("  ĐĂNG NHẬP XONG HÃY ĐỔI MẬT KHẨU NGAY.");
  console.log("─".repeat(56));
}

main()
  .catch((e) => {
    console.error("Tạo dữ liệu khởi tạo thất bại:", e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
