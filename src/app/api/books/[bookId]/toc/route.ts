import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { MAX_TOC_DEPTH, getEntryDepth } from "@/lib/toc";

const CreateSchema = z.object({
  title: z.string().trim().min(1).max(300),
  /** null = đầu mục cha; có giá trị = đầu mục con của đầu mục đó */
  parentId: z.number().int().nullable().optional(),
});

/** Thêm một đầu mục vào mục lục. */
export async function POST(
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

  const parsed = CreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Chưa nhập tên đầu mục" },
      { status: 400 },
    );
  }

  const { title, parentId = null } = parsed.data;

  // Mục lục có 3 tầng: đầu mục lớn → đầu mục con → đầu mục nhỏ.
  // Đầu mục mới sẽ nằm sâu hơn cha nó một tầng, nên cha chỉ được phép ở
  // tầng 1 hoặc 2.
  if (parentId !== null) {
    const parent = await db.tocEntry.findUnique({
      where: { id: parentId },
      select: { parentId: true, bookId: true },
    });
    if (!parent || parent.bookId !== id) {
      return NextResponse.json(
        { error: "Không tìm thấy đầu mục cha" },
        { status: 400 },
      );
    }

    const parentDepth = await getEntryDepth(parentId);
    if (parentDepth >= MAX_TOC_DEPTH) {
      return NextResponse.json(
        {
          error: `Mục lục chỉ có ${MAX_TOC_DEPTH} tầng (đầu mục lớn → đầu mục con → đầu mục nhỏ), không thêm tầng nữa được`,
        },
        { status: 400 },
      );
    }
  }

  // Xếp cuối cùng trong nhóm anh em của nó
  const last = await db.tocEntry.findFirst({
    where: { bookId: id, parentId },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });

  const entry = await db.tocEntry.create({
    data: {
      bookId: id,
      parentId,
      title,
      sortOrder: (last?.sortOrder ?? -1) + 1,
    },
  });

  return NextResponse.json({ ok: true, entryId: entry.id });
}
