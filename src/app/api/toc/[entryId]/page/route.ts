import { NextRequest, NextResponse } from "next/server";
import { getApiAdmin } from "@/lib/auth";
import { getBlocksForEntry } from "@/lib/blocks";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/**
 * Mọi thứ cần để mở một đầu mục trong màn hình soạn: nội dung trang, chiều
 * cao trang, và các ô bài tập của nó.
 *
 * Gộp làm một lượt gọi thay vì ba, vì cả ba đều cần cùng lúc và thiếu một
 * trong ba thì màn hình vẽ ra sai.
 */
export async function GET(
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

  const entry = await db.tocEntry.findUnique({
    where: { id },
    select: { id: true, title: true, contentJson: true, canvasHeight: true },
  });
  if (!entry) {
    return NextResponse.json({ error: "Không tìm thấy đầu mục" }, { status: 404 });
  }

  // true: người xem là admin nên ĐƯỢC kèm đáp án. Không bao giờ đặt true ở
  // đường dẫn nào học viên gọi tới được.
  const blocks = await getBlocksForEntry(id, true);

  return NextResponse.json({
    title: entry.title,
    contentJson: entry.contentJson,
    canvasHeight: entry.canvasHeight,
    blocks,
  });
}
