import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

const UpdateSchema = z.object({
  title: z.string().trim().min(1).max(300),
});

/** Đổi tên đầu mục. Nội dung trang lưu ở đường dẫn /content riêng. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ entryId: string }> },
) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const { entryId } = await params;
  const id = Number(entryId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã đầu mục sai" }, { status: 400 });
  }

  const parsed = UpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Tên đầu mục không hợp lệ" }, { status: 400 });
  }

  const updated = await db.tocEntry.updateMany({
    where: { id },
    data: { title: parsed.data.title },
  });

  if (updated.count === 0) {
    return NextResponse.json({ error: "Không tìm thấy đầu mục" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}

/** Xóa đầu mục. Đầu mục cha bị xóa thì các đầu mục con cũng mất theo. */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ entryId: string }> },
) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const { entryId } = await params;
  const id = Number(entryId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã đầu mục sai" }, { status: 400 });
  }

  const blockCount = await db.exerciseBlock.count({
    where: { tocEntryId: id },
  });
  if (blockCount > 0) {
    return NextResponse.json(
      {
        error: `Đầu mục này đang chứa ${blockCount} ô bài tập. Xóa các ô bài tập trước đã.`,
      },
      { status: 409 },
    );
  }

  await db.tocEntry.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
