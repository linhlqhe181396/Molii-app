import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiAdmin, getApiManager, hashPassword } from "@/lib/auth";
import { db } from "@/lib/db";

const CreateSchema = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(4).max(200),
});

/**
 * Danh sách quản trị viên kèm mật khẩu.
 *
 * CHỈ QUẢN LÝ. Mật khẩu đọc được là thứ nhạy cảm nhất trong cả hệ thống, nên
 * đường dẫn này không bao giờ được nới cho quản trị viên — nếu không thì bất
 * kỳ quản trị viên nào cũng đọc được mật khẩu của đồng nghiệp.
 *
 * Tài khoản tạo từ trước khi có cột passwordPlain sẽ không có mật khẩu đọc
 * được. Không phải lỗi: bản băm cũ không giải ngược ra được, chỉ đặt mật khẩu
 * mới thì mới có bản đọc được.
 */
export async function GET() {
  const manager = await getApiManager();
  if (!manager) {
    return NextResponse.json(
      { error: "Chỉ tài khoản quản lý mới xem được danh sách này" },
      { status: 403 },
    );
  }

  const admins = await db.user.findMany({
    where: { role: "admin", deletedAt: null },
    orderBy: { username: "asc" },
    select: {
      id: true,
      username: true,
      passwordPlain: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ admins });
}

/** Tạo tài khoản quản trị mới. Quản trị viên và quản lý đều tạo được. */
export async function POST(request: NextRequest) {
  const staff = await getApiAdmin();
  if (!staff) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const parsed = CreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Tên tài khoản hoặc mật khẩu không hợp lệ (mật khẩu từ 4 ký tự)" },
      { status: 400 },
    );
  }

  const existing = await db.user.findUnique({
    where: { username: parsed.data.username },
  });
  if (existing) {
    // Kể cả tài khoản đã bị xóa mềm cũng vẫn giữ chỗ tên đó, vì nó còn gắn
    // với các đợt giao bài cũ. Nói rõ ra để người dùng biết chọn tên khác.
    return NextResponse.json(
      {
        error: existing.deletedAt
          ? `Tên "${parsed.data.username}" từng được dùng cho một tài khoản đã xóa. Chọn tên khác.`
          : `Đã có tài khoản tên "${parsed.data.username}"`,
      },
      { status: 409 },
    );
  }

  await db.user.create({
    data: {
      username: parsed.data.username,
      passwordHash: await hashPassword(parsed.data.password),
      // Lưu thêm bản đọc được để quản lý tra lại khi có người quên mật khẩu
      passwordPlain: parsed.data.password,
      role: "admin",
      displayName: parsed.data.username,
      createdById: staff.userId,
    },
  });

  return NextResponse.json({ ok: true });
}
