import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiAdmin } from "@/lib/auth";
import { createAssignment } from "@/lib/assignments";

const GroupSchema = z.object({
  blockIds: z.array(z.number().int()).min(1),
  /** null = không giới hạn. Tối đa 10 tiếng cho một lượt làm. */
  timeLimitSeconds: z.number().int().min(10).max(36000).nullable(),
  maxAttempts: z.number().int().min(1).max(999).nullable(),
});

const CreateSchema = z.object({
  classId: z.number().int(),
  bookId: z.number().int(),
  title: z.string().trim().min(1).max(200),
  /** Chuỗi ngày giờ dạng ISO, hoặc null nếu không đặt hạn */
  deadline: z.string().nullable(),
  studentIds: z.array(z.number().int()).min(1),
  groups: z.array(GroupSchema).min(1),
});

/** Giao bài cho học viên. Đề bài được đóng băng ngay lúc này. */
export async function POST(request: NextRequest) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const parsed = CreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dữ liệu không hợp lệ. Kiểm tra lại tên đợt giao và các nhóm bài." },
      { status: 400 },
    );
  }

  const deadline = parsed.data.deadline ? new Date(parsed.data.deadline) : null;
  if (deadline && Number.isNaN(deadline.getTime())) {
    return NextResponse.json({ error: "Hạn nộp không hợp lệ" }, { status: 400 });
  }

  const result = await createAssignment({
    classId: parsed.data.classId,
    bookId: parsed.data.bookId,
    title: parsed.data.title,
    deadline,
    studentIds: parsed.data.studentIds,
    groups: parsed.data.groups,
    createdById: admin.userId,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ ok: true, assignmentId: result.assignmentId });
}
