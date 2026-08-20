import { NextRequest, NextResponse } from "next/server";
import { getApiAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/**
 * Khôi phục một giáo trình đã bị xóa mềm.
 *
 * Xóa mềm chỉ đặt một cái mốc thời gian, file PDF, mục lục, ô bài tập và các
 * vết cắt đều còn nguyên trên ổ đĩa. Nên bấm nhầm nút xóa không phải là mất
 * trắng — chỉ cần bỏ cái mốc đó đi là giáo trình hiện lại y như cũ.
 *
 * Giáo trình xóa hẳn (loại chưa từng giao bài) thì không khôi phục được, vì
 * bản ghi lẫn file đều đã bị xóa thật.
 */
export async function POST(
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
    select: { id: true, deletedAt: true },
  });

  if (!book) {
    return NextResponse.json(
      { error: "Giáo trình này đã bị xóa hẳn, không khôi phục được." },
      { status: 404 },
    );
  }

  if (!book.deletedAt) {
    // Không coi là lỗi: mở hai tab rồi bấm khôi phục hai lần là chuyện thường.
    return NextResponse.json({ ok: true, alreadyActive: true });
  }

  await db.book.update({ where: { id }, data: { deletedAt: null } });

  return NextResponse.json({ ok: true });
}
