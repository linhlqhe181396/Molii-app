import Link from "next/link";
import { getSession } from "@/lib/session";

export const metadata = { title: "Không tìm thấy trang — Chinese Practice" };

/**
 * Trang hiện ra khi đường dẫn không tồn tại.
 *
 * Quan trọng nhất ở đây là cái nút quay về: màn hình 404 trắng trơn của
 * Next.js không có lối thoát nào, người dùng phải tự sửa thanh địa chỉ.
 */
export default async function NotFound() {
  let home = "/login";
  try {
    const session = await getSession();
    if (session) home = session.role === "admin" ? "/admin" : "/home";
  } catch {
    // Không đọc được phiên đăng nhập thì cứ đưa về trang đăng nhập
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 text-5xl text-[#c9b791]">中</div>

      <h1 className="mb-2 text-xl font-semibold">Không tìm thấy trang này</h1>
      <p className="mb-6 max-w-[420px] text-sm text-[var(--cp-text-muted)]">
        Đường dẫn không đúng, hoặc thứ bạn đang tìm đã bị xóa.
      </p>

      <Link href={home} className="cp-btn cp-btn-primary">
        Về trang chủ
      </Link>
    </main>
  );
}
