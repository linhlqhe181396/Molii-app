import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

const RangeSchema = z.object({
  pageNumber: z.number().int().min(1),
  fromPct: z.number().min(0).max(100),
  toPct: z.number().min(0).max(100),
});

/**
 * Nhận cả hai dạng: một dải lẻ, hoặc một danh sách dải.
 *
 * Danh sách là dạng chính, dùng khi vùng cắt trải qua nhiều trang: nửa dưới
 * trang đầu, trọn vẹn các trang giữa, nửa trên trang cuối. Cả nhóm phải được
 * ghi trong MỘT giao dịch, nếu không đứt gánh giữa chừng sẽ để lại một vết
 * cắt nham nhở mà admin không hiểu vì sao.
 */
const BodySchema = z.union([
  z.object({ ranges: z.array(RangeSchema).min(1).max(200) }),
  RangeSchema,
]);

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

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const raw = "ranges" in parsed.data ? parsed.data.ranges : [parsed.data];

  const ranges = raw
    .map((r) => ({
      pageNumber: r.pageNumber,
      fromPct: Math.min(r.fromPct, r.toPct),
      toPct: Math.max(r.fromPct, r.toPct),
    }))
    // Dải mỏng dưới nửa phần trăm thì bỏ qua, không phải lỗi: nó sinh ra ở
    // hai đầu của một vùng cắt trải qua nhiều trang, khi mép rơi đúng vào
    // ranh giới trang.
    .filter((r) => r.toPct - r.fromPct >= 0.5);

  if (ranges.length === 0) {
    return NextResponse.json(
      { error: "Vùng cắt quá mỏng. Kéo rộng ra một chút." },
      { status: 400 },
    );
  }

  // Cắt trúng ô bài tập nào thì xóa luôn ô đó.
  //
  // Giữ lại sẽ tệ hơn nhiều: ô bài tập neo theo một vị trí trên trang mà vị
  // trí đó không còn tồn tại, nên nó sẽ trôi về một chỗ tùy tiện và admin
  // không hiểu tại sao. Xóa hẳn thì rõ ràng, và số ô đã xóa được báo lại
  // ngay để admin biết mình vừa mất cái gì.
  const result = await db.$transaction(async (tx) => {
    const created = [];
    let deletedBlocks = 0;

    for (const r of ranges) {
      const cut = await tx.pageCut.create({
        data: {
          bookId: id,
          pageNumber: r.pageNumber,
          fromPct: r.fromPct,
          toPct: r.toPct,
        },
        select: { id: true, pageNumber: true, fromPct: true, toPct: true },
      });
      created.push(cut);

      const removed = await tx.exerciseBlock.deleteMany({
        where: {
          bookId: id,
          anchorPage: r.pageNumber,
          posYPct: { gte: r.fromPct, lte: r.toPct },
        },
      });
      deletedBlocks += removed.count;
    }

    return { created, deletedBlocks };
  });

  return NextResponse.json({
    ok: true,
    cuts: result.created,
    cutId: result.created[0]?.id,
    deletedBlocks: result.deletedBlocks,
  });
}
