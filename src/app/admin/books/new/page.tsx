import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { newBookFolder } from "@/lib/upload";

/**
 * "Thêm giáo trình" không còn là một biểu mẫu.
 *
 * Trước đây bước này bắt chọn file PDF, điền tên sách, số bài, nhà xuất bản,
 * ISBN rồi mới cho vào soạn. Giờ nội dung do admin tự soạn, nên không có gì
 * để chờ nữa: tạo ngay một cuốn sách trắng kèm đầu mục đầu tiên rồi mở thẳng
 * màn hình soạn. Tên sách và thông tin còn lại sửa lúc nào cũng được ở trang
 * thông tin sách.
 */
export default async function NewBookPage() {
  const session = await requireAdmin();

  const book = await db.book.create({
    data: { title: "Giáo trình mới", folder: newBookFolder() },
  });

  await db.tocEntry.create({
    data: { bookId: book.id, title: "Bài 1", sortOrder: 0 },
  });

  console.log(`[admin] ${session.username} tạo giáo trình mới #${book.id}`);

  redirect(`/admin/books/${book.id}/edit`);
}
