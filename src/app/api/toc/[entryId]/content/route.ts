import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageContentSchema, sanitizePage } from "@/lib/pageContent";

export const runtime = "nodejs";

const Schema = z.object({
  content: PageContentSchema,
  canvasHeight: z.number().int().min(300).max(50_000),
});

/**
 * Lưu nội dung soạn của một đầu mục.
 *
 * HTML gõ vào được LÀM SẠCH TẠI ĐÂY, ở máy chủ, chứ không tin bộ lọc phía
 * trình duyệt. Bộ lọc phía trình duyệt chỉ để người soạn thấy ngay kết quả;
 * ai cũng gửi thẳng dữ liệu lên đường dẫn này được, nên chốt chặn thật phải
 * nằm ở đây.
 */
export async function PUT(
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

  const parsed = Schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    // Nói rõ khối nào sai và sai chỗ nào. Một câu "nội dung không hợp lệ"
    // trơ trọi thì admin chỉ biết là hỏng, không biết hỏng ở đâu mà sửa.
    const detail = parsed.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join(" · ");
    console.error(`[lưu trang ${id}] dữ liệu không hợp lệ — ${detail}`);
    return NextResponse.json(
      { error: `Nội dung trang không hợp lệ — ${detail}` },
      { status: 400 },
    );
  }

  const entry = await db.tocEntry.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!entry) {
    return NextResponse.json({ error: "Không tìm thấy đầu mục" }, { status: 404 });
  }

  const clean = sanitizePage(parsed.data.content);

  await db.tocEntry.update({
    where: { id },
    data: {
      contentJson: JSON.stringify(clean),
      canvasHeight: parsed.data.canvasHeight,
    },
  });

  return NextResponse.json({ ok: true });
}
