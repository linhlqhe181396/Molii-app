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

  // Bọc lại để lỗi máy chủ không rơi ra ngoài dưới dạng trang HTML.
  //
  // Không bọc thì Next trả về một trang lỗi HTML, trình duyệt đọc nó bằng
  // JSON.parse và văng ra ngoại lệ, cuối cùng học viên nhận đúng một câu
  // "Mất kết nối" — sai hoàn toàn, mạng vẫn tốt, chỉ là máy chủ hỏng.
  try {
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
  } catch (e) {
    console.error("[POST /api/blocks/:id/grade] Chấm điểm thất bại:", e);
    return NextResponse.json(
      {
        error:
          "Máy chủ không chấm được bài: " +
          (e instanceof Error ? e.message : "lỗi không rõ") +
          ". Nếu vừa cập nhật mã nguồn, chạy lại: npx prisma db push",
      },
      { status: 500 },
    );
  }
}
