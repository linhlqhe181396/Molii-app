import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { deleteUploadedFolder } from "@/lib/upload";

export const runtime = "nodejs";

const UpdateSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  publisher: z.string().trim().max(300).nullable().optional(),
  isbn: z.string().trim().max(50).nullable().optional(),
  lessonCount: z.number().int().min(0).max(9999).nullable().optional(),
  publishedAt: z.string().nullable().optional(),
  /** Ngày thêm giáo trình — cho admin sửa lại nếu nhập liệu muộn hơn thực tế */
  createdAt: z.string().nullable().optional(),
});

/** Sửa thông tin sách. KHÔNG cho phép thay file PDF gốc (quy tắc số 10). */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ bookId: string }> },
) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const { bookId } = await params;
  const id = Number(bookId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã giáo trình sai" }, { status: 400 });
  }

  const parsed = UpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const { publishedAt, createdAt, ...rest } = parsed.data;

  await db.book.update({
    where: { id },
    data: {
      ...rest,
      ...(publishedAt !== undefined
        ? { publishedAt: publishedAt ? new Date(publishedAt) : null }
        : {}),
      // Bỏ trống thì giữ nguyên ngày cũ, không đặt về null — cột này không
      // cho phép null và cũng không có lý do gì để xóa.
      ...(createdAt ? { createdAt: new Date(createdAt) } : {}),
    },
  });

  return NextResponse.json({ ok: true });
}

/**
 * Xóa giáo trình. Hai kiểu, tự chọn theo tình trạng của giáo trình đó.
 *
 * ĐÃ TỪNG GIAO BÀI → XÓA MỀM (quy tắc số 22). Giáo trình biến mất khỏi màn
 * hình học viên ngay lập tức, nhưng file và dữ liệu vẫn nằm nguyên: đề bài
 * đã đóng băng trong các bài đã giao và toàn bộ thống kê còn phải dựa vào
 * chúng. Xóa thật lúc này là làm hỏng thống kê cũ.
 *
 * CHƯA GIAO BÀI BAO GIỜ → XÓA HẲN. Không có thống kê nào để giữ, nên giữ
 * lại chỉ tổ chiếm chỗ: một giáo trình vài trăm MB nằm mãi trên ổ đĩa mà
 * không ai nhìn thấy. Trường hợp hay gặp nhất là tải nhầm file hoặc file
 * tải lên bị hỏng.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ bookId: string }> },
) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const { bookId } = await params;
  const id = Number(bookId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã giáo trình sai" }, { status: 400 });
  }

  const book = await db.book.findUnique({
    where: { id },
    select: { id: true, folder: true },
  });
  if (!book) {
    return NextResponse.json(
      { error: "Không tìm thấy giáo trình" },
      { status: 404 },
    );
  }

  const assignmentCount = await db.assignment.count({ where: { bookId: id } });

  if (assignmentCount > 0) {
    await db.book.update({ where: { id }, data: { deletedAt: new Date() } });
    return NextResponse.json({ ok: true, mode: "soft" });
  }

  // Gỡ liên kết ảnh bìa trước khi xóa, vì bản ghi giáo trình đang trỏ tới
  // ảnh bìa mà ảnh bìa lại thuộc về giáo trình — xóa thẳng sẽ vướng nhau.
  await db.book.update({ where: { id }, data: { coverAssetId: null } });
  await db.book.delete({ where: { id } });

  // Xóa file sau cùng. Nếu ngược lại, xóa file xong mà ghi cơ sở dữ liệu
  // hỏng thì còn lại một giáo trình trỏ vào file không tồn tại.
  try {
    await deleteUploadedFolder(book.folder);
  } catch (e) {
    console.error("[DELETE /api/books] Không xóa được thư mục file:", e);
  }

  return NextResponse.json({ ok: true, mode: "hard" });
}
