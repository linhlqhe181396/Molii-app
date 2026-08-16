import { NextRequest, NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { getBlockState } from "@/lib/attempts";

/**
 * Trạng thái của một ô bài tập với học viên đang đăng nhập:
 * bài làm dở, số lần đã làm, điểm cao nhất.
 *
 * Không bao giờ trả về đáp án.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ blockId: string }> },
) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const { blockId } = await params;
  const id = Number(blockId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã ô bài tập sai" }, { status: 400 });
  }

  const state = await getBlockState(user.userId, id);
  return NextResponse.json(state);
}
