import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { clearPageRange, setPageRange } from "@/lib/toc";

const UpdateSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  /** Gửi null cho cả hai để bỏ hết trang khỏi đầu mục này */
  pageFrom: z.number().int().min(1).nullable().optional(),
  pageTo: z.number().int().min(1).nullable().optional(),
});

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
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const entry = await db.tocEntry.findUnique({
    where: { id },
    include: { book: { select: { id: true, pageCount: true } } },
  });
  if (!entry) {
    return NextResponse.json(
      { error: "Không tìm thấy đầu mục" },
      { status: 404 },
    );
  }

  const { title, pageFrom, pageTo } = parsed.data;

  if (title !== undefined) {
    await db.tocEntry.update({ where: { id }, data: { title } });
  }

  // Bỏ hết trang
  if (pageFrom === null && pageTo === null) {
    await clearPageRange(id);
    return NextResponse.json({ ok: true });
  }

  if (typeof pageFrom === "number" && typeof pageTo === "number") {
    if (pageFrom > entry.book.pageCount || pageTo > entry.book.pageCount) {
      return NextResponse.json(
        { error: `Giáo trình chỉ có ${entry.book.pageCount} trang` },
        { status: 400 },
      );
    }

    const result = await setPageRange(id, entry.book.id, pageFrom, pageTo);

    if (!result.ok) {
      // Nêu rõ trang nào vướng đầu mục nào, để admin sửa được ngay mà không
      // phải tự mò xem mình đã gán trang đó cho cái gì.
      const list = result.conflicts
        .slice(0, 5)
        .map((c) => `trang ${c.pageNumber} (thuộc "${c.entryTitle}")`)
        .join(", ");
      const more =
        result.conflicts.length > 5
          ? ` và ${result.conflicts.length - 5} trang nữa`
          : "";
      return NextResponse.json(
        { error: `Khoảng trang bị trùng: ${list}${more}` },
        { status: 409 },
      );
    }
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
