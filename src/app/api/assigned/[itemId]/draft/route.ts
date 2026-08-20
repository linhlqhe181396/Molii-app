import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { saveAssignedDraft } from "@/lib/assignedAttempts";
import { getApiUser } from "@/lib/auth";

export const runtime = "nodejs";

const Schema = z.object({ answers: z.array(z.unknown()) });

/**
 * Tự động lưu bài đang làm của lượt được giao (quy tắc số 20).
 *
 * Đây cũng chính là dữ liệu dùng để chấm khi học viên mất mạng giữa chừng,
 * nên không được bỏ qua lỗi ở đây một cách im lặng.
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> },
) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const { itemId } = await params;
  const id = Number(itemId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã bài sai" }, { status: 400 });
  }

  const parsed = Schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const ok = await saveAssignedDraft(
    user.userId,
    id,
    parsed.data.answers as never,
  );

  if (!ok) {
    return NextResponse.json(
      { error: "Lượt làm này đã kết thúc" },
      { status: 409 },
    );
  }

  return NextResponse.json({ ok: true });
}
