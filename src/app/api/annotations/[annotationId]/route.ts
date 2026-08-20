import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiUser } from "@/lib/auth";
import { db } from "@/lib/db";

const UpdateSchema = z.object({
  body: z.string().max(4000).nullable().optional(),
  color: z.string().max(20).nullable().optional(),
});

/** Sửa nội dung ghi chú hoặc đổi màu vệt bôi. Tự lưu, không có nút Lưu. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ annotationId: string }> },
) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const { annotationId } = await params;
  const id = Number(annotationId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã ghi chú sai" }, { status: 400 });
  }

  const parsed = UpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  // Ràng buộc studentId ngay trong câu lệnh: không ai sửa được ghi chú của
  // người khác dù có đoán đúng mã.
  const result = await db.annotation.updateMany({
    where: { id, studentId: user.userId },
    data: parsed.data,
  });

  if (result.count === 0) {
    return NextResponse.json(
      { error: "Không tìm thấy ghi chú" },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true });
}

/** Xóa một ghi chú hoặc một vệt bôi. */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ annotationId: string }> },
) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const { annotationId } = await params;
  const id = Number(annotationId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã ghi chú sai" }, { status: 400 });
  }

  await db.annotation.deleteMany({ where: { id, studentId: user.userId } });
  return NextResponse.json({ ok: true });
}
