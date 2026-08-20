// Tạo tài khoản từ dòng lệnh.
//
// Dùng tạm cho tới khi màn hình quản lý lớp học ở giai đoạn 5 hoàn thành.
//
// Cách dùng:
//   npm run user -- hocvien1 matkhau123
//   npm run user -- hocvien1 matkhau123 student
//   npm run user -- giaovien2 matkhau123 admin
//   npm run user -- quanly    matkhau123 manager
//
// Tham số thứ ba bỏ trống thì mặc định là student.
// Chạy lại với username đã tồn tại sẽ ĐỔI MẬT KHẨU của tài khoản đó.
//
// TÀI KHOẢN QUẢN LÝ CHỈ TẠO ĐƯỢC BẰNG LỆNH NÀY. Không có nút nào trên giao
// diện tạo ra nó, để không ai tự nâng quyền cho mình. Hệ thống chỉ chấp nhận
// MỘT quản lý duy nhất — muốn đổi người thì đổi mật khẩu của tài khoản đang
// có, hoặc xóa tay bản ghi cũ trong cơ sở dữ liệu.

import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('Thiếu DATABASE_URL trong file .env (ví dụ: "file:./dev.db")');
}

const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });

async function main() {
  const [username, password, roleArg] = process.argv.slice(2);

  if (!username || !password) {
    console.log("");
    console.log("  Thiếu tham số. Cách dùng:");
    console.log("");
    console.log("    npm run user -- <tài_khoản> <mật_khẩu> [student|admin|manager]");
    console.log("");
    console.log("  Ví dụ:");
    console.log("    npm run user -- hocvien1 matkhau123");
    console.log("    npm run user -- giaovien2 matkhau123 admin");
    console.log("    npm run user -- quanly    matkhau123 manager");
    console.log("");
    process.exit(1);
  }

  const role =
    roleArg === "admin" || roleArg === "manager" ? roleArg : "student";

  if (password.length < 6) {
    console.error("Mật khẩu phải từ 6 ký tự trở lên.");
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const existing = await db.user.findUnique({ where: { username } });

  // Chỉ một quản lý duy nhất. Kiểm tra trước khi tạo mới, chứ không phải sau.
  if (role === "manager" && !existing) {
    const other = await db.user.findFirst({
      where: { role: "manager", deletedAt: null },
      select: { username: true },
    });
    if (other) {
      console.error("");
      console.error(
        `  Hệ thống đã có tài khoản quản lý: "${other.username}".`,
      );
      console.error("  Chỉ được phép có một. Muốn đổi mật khẩu cho nó thì chạy:");
      console.error(`    npm run user -- ${other.username} <mật_khẩu_mới>`);
      console.error("");
      process.exit(1);
    }
  }

  if (existing) {
    await db.user.update({
      where: { username },
      // Ghi cả bản băm lẫn bản đọc được. Bản băm dùng để đăng nhập, bản đọc
      // được để quản lý tra lại khi có người quên.
      data: { passwordHash, passwordPlain: password, isActive: true, deletedAt: null },
    });
    console.log("");
    console.log(`  Tài khoản "${username}" đã có sẵn — đã đổi mật khẩu mới.`);
    console.log(`  Vai trò giữ nguyên: ${existing.role}`);
    console.log("");
    return;
  }

  await db.user.create({
    data: {
      username,
      passwordHash,
      passwordPlain: password,
      role,
      displayName: username,
    },
  });

  console.log("");
  console.log("  " + "─".repeat(46));
  console.log("  Đã tạo tài khoản");
  console.log(`    Tài khoản: ${username}`);
  console.log(`    Mật khẩu:  ${password}`);
  console.log(`    Vai trò:   ${role === "admin" ? "Quản trị viên" : "Học viên"}`);
  console.log("  " + "─".repeat(46));
  console.log("");

  if (role === "manager") {
    console.log("  Đăng nhập xong sẽ vào thẳng Khu quản lý. Ở đó xem được mật");
    console.log("  khẩu của mọi quản trị viên, xóa được quản trị viên và đổi");
    console.log("  được logo. Nút xóa giáo trình và xóa lớp cũng chỉ tài khoản");
    console.log("  này mới nhìn thấy.");
    console.log("");
  }

  if (role === "student") {
    console.log("  Học viên này chưa thuộc lớp nào, nhưng vẫn xem được tất cả");
    console.log("  giáo trình và làm bài tự do. Việc xếp lớp và giao bài thuộc");
    console.log("  giai đoạn 5.");
    console.log("");
  }
}

main()
  .catch((e) => {
    console.error("Tạo tài khoản thất bại:", e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
