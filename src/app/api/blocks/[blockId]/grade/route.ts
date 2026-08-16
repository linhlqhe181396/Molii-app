import { NextRequest, NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { clearDraft, gradeFreeAttempt } from "@/lib/attempts";
import type { BlockAnswers } from "@/lib/types";

/**
 * Chấm điểm một ô bài tập.
 *
 * Toàn bộ việc chấm chạy ở đây, trên máy chủ (quy tắc số 23). Trình duyệt
 * chỉ gửi lên bài làm; đáp án lấy từ cơ sở dữ liệu và không bao giờ rời khỏi
 * máy chủ trong lúc học viên đang làm bài.
 */
export async function POST(
  request: NextRequest,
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

  const body = await request.json().catch(() => null);
  const answers = (body as { answers?: BlockAnswers } | null)?.answers;
  if (!Array.isArray(answers)) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const outcome = await gradeFreeAttempt(
    user.userId,
    id,
    answers as BlockAnswers,
  );
  if (!outcome) {
    return NextResponse.json(
      { error: "Không tìm thấy ô bài tập" },
      { status: 404 },
    );
  }

  // Đã chấm rồi thì bản nháp không còn ý nghĩa
  await clearDraft(user.userId, id);

  return NextResponse.json(outcome);
}
