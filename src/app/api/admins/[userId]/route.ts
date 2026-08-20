import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiManager, hashPassword } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

const PasswordSchema = z.object({
  password: z.string().min(4).max(200),
});

/** Đặt mật khẩu mới cho một quản trị viên. Chỉ quản lý. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  const manager = await getApiManager();
  if (!manager) {
    return NextResponse.json(
      { error: "Chỉ tài khoản quản lý mới đổi được mật khẩu người khác" },
      { status: 403 },
    );
  }

  const { userId } = await params;
  const id = Number(userId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã tài khoản sai" }, { status: 400 });
  }

  const parsed = PasswordSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Mật khẩu phải từ 4 ký tự" },
      { status: 400 },
    );
  }

  const target = await db.user.findUnique({ where: { id } });
  if (!target || target.role !== "admin" || target.deletedAt) {
    return NextResponse.json(
      { error: "Không tìm thấy quản trị viên này" },
      { status: 404 },
    );
  }

  await db.user.update({
    where: { id },
    data: {
      passwordHash: await hashPassword(parsed.data.password),
      passwordPlain: parsed.data.password,
    },
  });

  return NextResponse.json({ ok: true });
}

/**
 * Xóa một quản trị viên.
 *
 * XÓA MỀM, không xóa hẳn. Lý do nằm ở chỗ các đợt giao bài trỏ ngược về
 * người tạo: xóa hẳn bản ghi người dùng là kéo đổ theo cả bài đã giao lẫn
 * điểm học viên đã làm.
 *
 * Hệ quả đúng như đã thống nhất:
 *   • Giáo trình và ô bài tập người đó soạn — GIỮ NGUYÊN, không đụng tới.
 *   • Bài đã giao — VẪN NẰM trong danh sách học viên, vẫn làm và chấm được.
 *   • Thống kê của các đợt giao đó — KHÓA LẠI, không ai mở xem được nữa,
 *     kể cả quản lý. Việc khóa suy ra từ chính cột deletedAt này chứ không
 *     ghi thêm cờ ở đâu, nên hai thứ không bao giờ lệch nhau.
 *
 * Tên tài khoản vẫn bị giữ chỗ, không tạo lại trùng tên được — bản ghi cũ
 * còn nằm đó.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  const manager = await getApiManager();
  if (!manager) {
    return NextResponse.json(
      { error: "Chỉ tài khoản quản lý mới xóa được quản trị viên" },
      { status: 403 },
    );
  }

  const { userId } = await params;
  const id = Number(userId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã tài khoản sai" }, { status: 400 });
  }

  if (id === manager.userId) {
    return NextResponse.json(
      { error: "Không tự xóa tài khoản của chính mình được" },
      { status: 400 },
    );
  }

  const target = await db.user.findUnique({
    where: { id },
    select: { id: true, role: true, deletedAt: true },
  });

  if (!target || target.deletedAt) {
    return NextResponse.json(
      { error: "Không tìm thấy tài khoản này" },
      { status: 404 },
    );
  }

  if (target.role !== "admin") {
    return NextResponse.json(
      { error: "Đường dẫn này chỉ dùng để xóa quản trị viên" },
      { status: 400 },
    );
  }

  const lockedCount = await db.assignment.count({ where: { createdById: id } });

  await db.user.update({
    where: { id },
    data: { deletedAt: new Date(), isActive: false },
  });

  return NextResponse.json({ ok: true, lockedAssignments: lockedCount });
}
