import { NextRequest, NextResponse } from "next/server";
import { getApiAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

/** Bỏ một vết cắt — phần đã giấu hiện lại ngay. */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ bookId: string; cutId: string }> },
) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const { bookId, cutId } = await params;
  const bid = Number(bookId);
  const id = Number(cutId);
  if (!Number.isInteger(bid) || !Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã không hợp lệ" }, { status: 400 });
  }

  // Ràng buộc thêm bookId để không xóa nhầm vết cắt của giáo trình khác
  await db.pageCut.deleteMany({ where: { id, bookId: bid } });

  return NextResponse.json({ ok: true });
}
