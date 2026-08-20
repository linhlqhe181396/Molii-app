import { NextRequest, NextResponse } from "next/server";
import {
  getAssignedState,
  startAssignedAttempt,
} from "@/lib/assignedAttempts";
import { getApiUser } from "@/lib/auth";

export const runtime = "nodejs";

/** Đọc trạng thái một dòng bài được giao, KHÔNG mở lượt mới. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> },
) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const { itemId } = await params;
  const id = Number(itemId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã bài sai" }, { status: 400 });
  }

  const state = await getAssignedState(user.userId, id);
  if (!state) {
    return NextResponse.json({ error: "Không tìm thấy bài" }, { status: 404 });
  }

  return NextResponse.json(state);
}

/**
 * Bắt đầu (hoặc nối tiếp) một lượt làm.
 *
 * Gọi khi học viên mở ô bài tập từ danh sách được giao. Đang có lượt dở thì
 * trả về đúng lượt đó — đồng hồ chạy tiếp, không được cấp thêm giờ.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> },
) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const { itemId } = await params;
  const id = Number(itemId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã bài sai" }, { status: 400 });
  }

  const started = await startAssignedAttempt(user.userId, id);

  if (!started.ok) {
    // Vẫn gửi kèm trạng thái: giao diện cần biết vì sao không mở được
    // (hết lượt, quá hạn) để hiện đúng thông báo thay vì một câu chung chung.
    return NextResponse.json(
      { error: started.error, state: started.state },
      { status: 409 },
    );
  }

  return NextResponse.json(started.state);
}
