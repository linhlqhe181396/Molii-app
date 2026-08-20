import { NextRequest, NextResponse } from "next/server";
import { getApiAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * Xóa một đợt đã giao.
 *
 * Xóa thật, kéo theo cả lượt làm và thống kê của đợt đó. Đây là chức năng
 * "Xóa bài" ở màn hình thống kê — giáo viên chủ động dọn những đợt giao
 * nhầm hoặc không còn cần theo dõi.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ assignmentId: string }> },
) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const { assignmentId } = await params;
  const id = Number(assignmentId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã bài giao sai" }, { status: 400 });
  }

  await db.assignment.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
