import { NextRequest, NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { clearDraft, saveDraft } from "@/lib/attempts";
import type { BlockAnswers } from "@/lib/types";

/** Tự động lưu bài đang làm dở (quy tắc số 20: 1 phút một lần). */
export async function PUT(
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

  await saveDraft(user.userId, id, answers as BlockAnswers);
  return NextResponse.json({ ok: true });
}

/** Xóa bài làm dở — học viên bấm Làm lại. */
export async function DELETE(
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

  await clearDraft(user.userId, id);
  return NextResponse.json({ ok: true });
}
