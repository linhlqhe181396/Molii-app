// Đăng nhập, mật khẩu và kiểm tra quyền.

import "server-only";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { db } from "./db";
import { CAN, type Role } from "./roles";
import { getSession, SessionPayload } from "./session";

/** Số vòng băm. 10 là mức cân bằng giữa an toàn và tốc độ. */
const BCRYPT_ROUNDS = 10;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export async function verifyPassword(
  plain: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * Kiểm tra thông tin đăng nhập.
 *
 * Trả về null cho MỌI trường hợp thất bại — sai tài khoản, sai mật khẩu,
 * hay tài khoản bị khóa. Giao diện chỉ hiện một thông báo chung
 * "Tài khoản hoặc mật khẩu không đúng", không nói rõ sai cái nào, để
 * người ngoài không dò được username nào có thật trong hệ thống.
 */
export async function authenticate(
  username: string,
  password: string,
): Promise<SessionPayload | null> {
  const user = await db.user.findUnique({
    where: { username: username.trim() },
  });

  // deletedAt cũng chặn đăng nhập: tài khoản đã bị xóa mềm vẫn còn nguyên
  // trong bảng để giữ liên kết với bài đã giao, nhưng người đó không được
  // vào nữa.
  if (!user || !user.isActive || user.deletedAt) {
    // Vẫn chạy một phép băm giả để thời gian phản hồi không khác nhau
    // giữa "username không tồn tại" và "username có nhưng sai mật khẩu".
    // Nếu bỏ qua, người ngoài đo thời gian phản hồi là đoán được
    // username nào có thật.
    await bcrypt.compare(password, "$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidin");
    return null;
  }

  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) return null;

  return {
    userId: user.id,
    username: user.username,
    role: user.role as Role,
  };
}

// ─────────────────────────────────────────────────────────────
// Kiểm tra quyền — dùng trong các trang và API
// ─────────────────────────────────────────────────────────────

/** Bắt buộc đã đăng nhập. Chưa đăng nhập thì chuyển về trang login. */
export async function requireUser(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

/**
 * Bắt buộc là người của nhà trường — quản trị viên HOẶC quản lý.
 *
 * Giữ nguyên tên cũ để không phải sửa hàng chục trang. Quản lý có mọi quyền
 * của quản trị viên và thêm vài quyền riêng, nên chỗ nào quản trị viên vào
 * được thì quản lý cũng vào được. Muốn chặn riêng cho quản lý thì dùng
 * requireManager bên dưới.
 */
export async function requireAdmin(): Promise<SessionPayload> {
  const session = await requireUser();
  if (!CAN.enterAdminArea(session.role)) redirect("/home");
  return session;
}

/** Bắt buộc là quản lý. */
export async function requireManager(): Promise<SessionPayload> {
  const session = await requireUser();
  if (!CAN.enterManagerArea(session.role)) redirect("/admin");
  return session;
}

/** Bắt buộc là học viên. */
export async function requireStudent(): Promise<SessionPayload> {
  const session = await requireUser();
  if (session.role !== "student") redirect("/admin");
  return session;
}

/**
 * Bản dùng trong API route: trả về null thay vì chuyển trang,
 * để route tự quyết định trả mã lỗi nào.
 */
export async function getApiUser(): Promise<SessionPayload | null> {
  return getSession();
}

/** Quản trị viên hoặc quản lý. */
export async function getApiAdmin(): Promise<SessionPayload | null> {
  const session = await getSession();
  return session && CAN.enterAdminArea(session.role) ? session : null;
}

/** Chỉ quản lý. Dùng cho các đường dẫn xóa và đổi logo. */
export async function getApiManager(): Promise<SessionPayload | null> {
  const session = await getSession();
  return session && CAN.enterManagerArea(session.role) ? session : null;
}
