// Quản lý phiên đăng nhập.
//
// Cách làm: đặt một thẻ đã ký (JWT) trong cookie httpOnly. Trình duyệt tự
// gửi kèm cookie này ở mọi yêu cầu, nhưng JavaScript của trang KHÔNG đọc
// được nó (đó là ý nghĩa của httpOnly), nên kể cả khi có lỗ hổng chèn mã
// vào trang thì kẻ tấn công cũng không lấy được phiên đăng nhập.
//
// Thẻ được ký bằng SESSION_SECRET. Đổi chuỗi này thì mọi người đang đăng
// nhập sẽ bị đăng xuất — đó cũng là cách đăng xuất khẩn cấp toàn hệ thống.

import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";

export const SESSION_COOKIE = "cp_session";

/** Phiên có hiệu lực 7 ngày. */
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export interface SessionPayload {
  userId: number;
  username: string;
  role: "admin" | "student";
}

function getSecretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      "Thiếu SESSION_SECRET trong file .env, hoặc chuỗi ngắn hơn 32 ký tự. " +
        "Tạo chuỗi mới bằng lệnh: " +
        `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`,
    );
  }
  return new TextEncoder().encode(secret);
}

/** Tạo chuỗi thẻ đã ký. */
export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getSecretKey());
}

/** Kiểm tra chuỗi thẻ. Trả về null nếu sai chữ ký hoặc đã hết hạn. */
export async function verifySession(
  token: string | undefined | null,
): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    const { userId, username, role } = payload as unknown as SessionPayload;
    if (typeof userId !== "number" || (role !== "admin" && role !== "student")) {
      return null;
    }
    return { userId, username, role };
  } catch {
    return null;
  }
}

/**
 * Cookie phiên có được đánh dấu "chỉ gửi qua kết nối mã hóa" hay không.
 *
 * Đánh dấu đó rất nên bật khi chạy qua HTTPS, nhưng nếu bật khi đang chạy
 * qua HTTP thường thì trình duyệt sẽ KHÔNG gửi cookie lại — người dùng nhập
 * đúng mật khẩu vẫn bị đá về trang đăng nhập, mà không có thông báo lỗi nào.
 * Đó chính là điều xảy ra khi mở hệ thống từ máy khác trong mạng nội bộ qua
 * địa chỉ dạng http://192.168.x.x
 *
 * Vì vậy phải tự dò theo giao thức thật của yêu cầu, chứ không cứ chạy ở
 * chế độ production là bật.
 */
async function shouldUseSecureCookie(): Promise<boolean> {
  try {
    const h = await headers();
    // Khi đứng sau máy chủ trung gian (nginx, Cloudflare...), giao thức thật
    // nằm ở tiêu đề này chứ không phải ở đường dẫn.
    const forwarded = h.get("x-forwarded-proto");
    if (forwarded) return forwarded.split(",")[0].trim() === "https";

    const host = h.get("host") ?? "";
    // Chạy trực tiếp không qua trung gian thì gần như chắc chắn là HTTP
    return host.endsWith(":443");
  } catch {
    return false;
  }
}

/** Đặt cookie phiên. Gọi sau khi đăng nhập thành công. */
export async function createSessionCookie(payload: SessionPayload) {
  const token = await signSession(payload);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: await shouldUseSecureCookie(),
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

/** Xóa cookie phiên. Gọi khi đăng xuất. */
export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

/** Đọc phiên hiện tại từ cookie. Trả về null nếu chưa đăng nhập. */
export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value);
}
