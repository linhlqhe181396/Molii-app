import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

const UpdateSchema = z.object({
  name: z.string().trim().min(1).max(100),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ classId: string }> },
) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const { classId } = await params;
  const id = Number(classId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã lớp sai" }, { status: 400 });
  }

  const parsed = UpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Tên lớp không hợp lệ" }, { status: 400 });
  }

  await db.class.update({ where: { id }, data: { name: parsed.data.name } });
  return NextResponse.json({ ok: true });
}

/**
 * Xóa lớp.
 *
 * Xóa lớp sẽ kéo theo toàn bộ bài đã giao và thống kê của lớp đó, nên chỉ
 * cho xóa khi lớp không còn học viên nào. Giáo viên phải chủ động gỡ hết
 * học viên ra trước — như vậy khó xóa nhầm hơn.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ classId: string }> },
) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const { classId } = await params;
  const id = Number(classId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã lớp sai" }, { status: 400 });
  }

  const count = await db.user.count({
    where: { classId: id, role: "student", deletedAt: null },
  });
  if (count > 0) {
    return NextResponse.json(
      {
        error: `Lớp còn ${count} học viên. Gỡ hết học viên khỏi lớp trước khi xóa.`,
      },
      { status: 409 },
    );
  }

  await db.class.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
