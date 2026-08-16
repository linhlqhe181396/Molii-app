import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/generated/prisma/client";

// Từ Prisma 7, PrismaClient không tự kết nối tới cơ sở dữ liệu nữa mà cần
// một "bộ chuyển đổi" (adapter) tương ứng với loại cơ sở dữ liệu. Với SQLite
// đó là PrismaBetterSqlite3.
//
// Cũng lưu ý: PrismaClient được nhập từ "@/generated/prisma/client" chứ không
// phải "@prisma/client" như các phiên bản trước. Thư mục đó do lệnh
// "npx prisma generate" sinh ra — chưa chạy lệnh đó thì VSCode sẽ báo đỏ.

function createPrismaClient(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Thiếu DATABASE_URL. Kiểm tra file .env ở thư mục gốc dự án, " +
        'phải có dòng: DATABASE_URL="file:./dev.db"',
    );
  }

  return new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url }),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

// Ở chế độ phát triển, Next.js nạp lại code mỗi khi bạn lưu file. Nếu tạo
// PrismaClient mới mỗi lần thì sau vài chục lần lưu sẽ mở quá nhiều kết nối
// và báo lỗi. Vì vậy giữ một thể hiện duy nhất trong biến toàn cục.
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const db = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
