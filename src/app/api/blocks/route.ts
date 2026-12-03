import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiAdmin } from "@/lib/auth";
import { createBlock } from "@/lib/blocks";
import { db } from "@/lib/db";
import type { BlockType } from "@/lib/types";

const CreateSchema = z.object({
  tocEntryId: z.number().int(),
  blockType: z.number().int().min(1).max(10),
  placement: z.enum(["chen", "de"]),
  /** Chỉ dùng cho 'de' */
  posXPct: z.number().min(0).max(100).nullable().optional(),
  posYPx: z.number().int().min(0).max(50_000).nullable().optional(),
  widthPct: z.number().min(5).max(100).nullable().optional(),
});

/**
 * Thêm một ô bài tập vào một đầu mục.
 *
 * Ô CHÈN chỉ được tạo ra ở đây; việc đặt nó vào đúng chỗ trong trang là do
 * giao diện thêm một khối kind:"exercise" vào nội dung rồi lưu trang. Máy chủ
 * không tự chèn hộ — nếu tự chèn thì nó phải đoán chèn vào đâu, mà đoán sai
 * là admin phải đi tìm ô bài tập vừa tạo.
 */
export async function POST(request: NextRequest) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const parsed = CreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const { tocEntryId, blockType, placement, posXPct, posYPx, widthPct } =
    parsed.data;

  const entry = await db.tocEntry.findUnique({
    where: { id: tocEntryId },
    select: { bookId: true },
  });
  if (!entry) {
    return NextResponse.json({ error: "Không tìm thấy đầu mục" }, { status: 404 });
  }

  const id = await createBlock({
    bookId: entry.bookId,
    tocEntryId,
    blockType: blockType as BlockType,
    placement,
    posXPct,
    posYPx,
    widthPct,
  });

  return NextResponse.json({ ok: true, blockId: id });
}
