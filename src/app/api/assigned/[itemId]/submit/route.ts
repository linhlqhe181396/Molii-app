import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { submitAssignedAttempt } from "@/lib/assignedAttempts";
import { getApiUser } from "@/lib/auth";

export const runtime = "nodejs";

const Schema = z.object({ answers: z.array(z.unknown()) });

/**
 * Chấm điểm một lượt được giao và đóng lượt lại.
 *
 * Đáp án lấy từ BẢN ĐÓNG BĂNG trong cơ sở dữ liệu, không bao giờ nhận từ
 * trình duyệt. Trình duyệt chỉ gửi lên bài làm.
 */
export async function POST(
  request: NextRequest,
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

  const parsed = Schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  try {
    const out = await submitAssignedAttempt(
      user.userId,
      id,
      parsed.data.answers as never,
    );

    if (!out.ok) {
      return NextResponse.json({ error: out.error }, { status: 409 });
    }

    return NextResponse.json({ result: out.result, state: out.state });
  } catch (e) {
    console.error("[POST /api/assigned/:id/submit] chấm bài thất bại:", e);
    return NextResponse.json(
      {
        error:
          (e instanceof Error ? e.message : "Lỗi không rõ") +
          " — nếu vừa cập nhật mã nguồn, chạy lại: npx prisma db push && npx prisma generate",
      },
      { status: 500 },
    );
  }
}
