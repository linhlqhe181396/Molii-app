import { NextRequest, NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { getBlocksForEntry } from "@/lib/blocks";

/**
 * Đọc các ô bài tập của một đầu mục.
 *
 * Đáp án CHỈ kèm theo khi người gọi là admin. Đây là chốt chặn duy nhất
 * giữa đáp án và trình duyệt của học viên, nên đừng sửa dòng includeAnswers
 * bên dưới nếu không thật sự hiểu hậu quả.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ entryId: string }> },
) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const { entryId } = await params;
  const id = Number(entryId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã đầu mục sai" }, { status: 400 });
  }

  const includeAnswers = user.role === "admin";
  const blocks = await getBlocksForEntry(id, includeAnswers);

  return NextResponse.json({ blocks });
}
