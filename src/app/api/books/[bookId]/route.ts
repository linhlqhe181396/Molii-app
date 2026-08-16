import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

const UpdateSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  publisher: z.string().trim().max(300).nullable().optional(),
  isbn: z.string().trim().max(50).nullable().optional(),
  lessonCount: z.number().int().min(0).max(9999).nullable().optional(),
  publishedAt: z.string().nullable().optional(),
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

  const { publishedAt, ...rest } = parsed.data;

  await db.book.update({
    where: { id },
    data: {
      ...rest,
      ...(publishedAt !== undefined
        ? { publishedAt: publishedAt ? new Date(publishedAt) : null }
        : {}),
    },
  });

  return NextResponse.json({ ok: true });
}

/**
 * Xóa giáo trình — XÓA MỀM (quy tắc số 22).
 *
 * Giáo trình biến mất khỏi màn hình học viên ngay lập tức, nhưng đề bài đã
 * đóng băng trong các bài đã giao và toàn bộ thống kê vẫn còn nguyên. Nếu
 * xóa thật, màn hình thống kê sẽ không còn đề bài để hiển thị.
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

  await db.book.update({
    where: { id },
    data: { deletedAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}
