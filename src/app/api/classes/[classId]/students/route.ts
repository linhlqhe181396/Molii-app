import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiAdmin } from "@/lib/auth";
import {
  addStudentToClass,
  moveStudentsToClass,
  removeStudentsFromClass,
} from "@/lib/classes";
import { db } from "@/lib/db";

const AddSchema = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().max(200).default(""),
});

/** Thêm học viên vào lớp. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ classId: string }> },
) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const { classId } = await params;
  const id = Number(classId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã lớp sai" }, { status: 400 });
  }

  const parsed = AddSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const result = await addStudentToClass(
    id,
    parsed.data.username,
    parsed.data.password,
    admin.userId,
  );

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ ok: true, created: result.created });
}

const ActionSchema = z.object({
  action: z.enum(["remove", "move"]),
  studentIds: z.array(z.number().int()).min(1),
  /** Chỉ dùng khi action = 'move' */
  targetClassName: z.string().trim().max(100).optional(),
});

/** Gỡ khỏi lớp hoặc chuyển lớp. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ classId: string }> },
) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const { classId } = await params;
  const id = Number(classId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã lớp sai" }, { status: 400 });
  }

  const parsed = ActionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  if (parsed.data.action === "remove") {
    await removeStudentsFromClass(parsed.data.studentIds);
    return NextResponse.json({ ok: true });
  }

  const targetName = parsed.data.targetClassName?.trim();
  if (!targetName) {
    return NextResponse.json({ error: "Chưa nhập tên lớp mới" }, { status: 400 });
  }

  const target = await db.class.findUnique({ where: { name: targetName } });
  if (!target) {
    return NextResponse.json(
      { error: `Không tìm thấy lớp "${targetName}"` },
      { status: 404 },
    );
  }
  if (target.id === id) {
    return NextResponse.json(
      { error: "Học viên đang ở chính lớp này rồi" },
      { status: 400 },
    );
  }

  await moveStudentsToClass(parsed.data.studentIds, target.id);
  return NextResponse.json({ ok: true });
}
