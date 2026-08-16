import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiAdmin } from "@/lib/auth";
import { createBlock, nextFlowOrder } from "@/lib/blocks";
import { db } from "@/lib/db";
import type { BlockType } from "@/lib/types";

const CreateSchema = z.object({
  tocEntryId: z.number().int(),
  blockType: z.number().int().min(1).max(10),
  placement: z.enum(["chen", "de"]),
  anchorPage: z.number().int().min(1),
  /** Chỉ dùng cho placement = 'de', tính theo phần trăm chiều rộng/cao trang */
  posXPct: z.number().min(0).max(100).nullable().optional(),
  posYPct: z.number().min(0).max(100).nullable().optional(),
  widthPct: z.number().min(5).max(100).nullable().optional(),
});

/** Thêm một ô bài tập vào giáo trình. */
export async function POST(request: NextRequest) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const parsed = CreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const { tocEntryId, blockType, placement, anchorPage } = parsed.data;

  const entry = await db.tocEntry.findUnique({
    where: { id: tocEntryId },
    select: {
      bookId: true,
      pages: { where: { pageNumber: anchorPage }, select: { id: true } },
    },
  });

  if (!entry) {
    return NextResponse.json(
      { error: "Không tìm thấy đầu mục" },
      { status: 404 },
    );
  }

  // Ô bài tập phải neo vào một trang THUỘC đầu mục đó. Nếu không kiểm tra,
  // ô bài tập sẽ neo vào trang mà học viên không bao giờ nhìn thấy.
  if (entry.pages.length === 0) {
    return NextResponse.json(
      { error: `Trang ${anchorPage} không thuộc đầu mục này` },
      { status: 400 },
    );
  }

  const blockId = await createBlock({
    bookId: entry.bookId,
    tocEntryId,
    blockType: blockType as BlockType,
    placement,
    anchorPage,
    flowOrder:
      placement === "chen" ? await nextFlowOrder(tocEntryId, anchorPage) : null,
    // Với kiểu "chèn", posYPct là VỊ TRÍ CẮT trang — chỗ trang bị tách làm
    // đôi. Với kiểu "đè", đó là vị trí góc trên bên trái của ô bài tập.
    // Hai kiểu dùng chung một cột vì bản chất đều là "chiều cao trên trang".
    posXPct: placement === "de" ? (parsed.data.posXPct ?? 10) : null,
    posYPct: parsed.data.posYPct ?? (placement === "de" ? 10 : 50),
    widthPct: placement === "de" ? (parsed.data.widthPct ?? 60) : null,
  });

  return NextResponse.json({ ok: true, blockId });
}
