import "server-only";

import { db } from "./db";
import type { MissingReason } from "@/components/BookMissing";

export type AdminBookLookup =
  | { ok: true; id: number }
  | { ok: false; reason: MissingReason; deletedAt: Date | null };

/**
 * Tra một giáo trình cho khu vực quản trị, và khi không tra được thì nói rõ
 * VÌ SAO.
 *
 * Trước đây mọi trường hợp hỏng đều gọi notFound(), nên ba chuyện rất khác
 * nhau — gõ sai địa chỉ, giáo trình đã bị xóa, giáo trình chưa từng có — đều
 * hiện ra đúng một màn hình "không tìm thấy trang". Không lần nào biết được
 * mình đang gặp chuyện gì.
 *
 * Cũng ghi một dòng ra cửa sổ chạy máy chủ, để khi cần vẫn lần lại được.
 */
export async function lookupAdminBook(
  bookId: string,
): Promise<AdminBookLookup> {
  const id = Number(bookId);

  if (!Number.isInteger(id) || id <= 0) {
    console.warn(`[admin] mở giáo trình với số không hợp lệ: ${bookId}`);
    return { ok: false, reason: "badId", deletedAt: null };
  }

  // Cố ý KHÔNG lọc deletedAt ở đây — phải lấy được cả bản đã xóa thì mới
  // phân biệt được "đã xóa" với "chưa từng có".
  const row = await db.book.findUnique({
    where: { id },
    select: { id: true, deletedAt: true },
  });

  if (!row) {
    console.warn(`[admin] không có giáo trình số ${id} trong cơ sở dữ liệu`);
    return { ok: false, reason: "never", deletedAt: null };
  }

  if (row.deletedAt) {
    console.warn(
      `[admin] giáo trình số ${id} đã bị xóa lúc ${row.deletedAt.toISOString()}`,
    );
    return { ok: false, reason: "deleted", deletedAt: row.deletedAt };
  }

  return { ok: true, id };
}
