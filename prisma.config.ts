// Cấu hình Prisma.
//
// Từ Prisma 7, đường dẫn cơ sở dữ liệu KHÔNG còn khai báo trong
// schema.prisma nữa mà chuyển sang file này. File phải nằm ở thư mục
// gốc dự án, ngang hàng với package.json.

import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
