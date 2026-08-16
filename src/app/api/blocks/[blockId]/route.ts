import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { stringifyJson } from "@/lib/json";

const UpdateSchema = z.object({
  heading: z.string().max(300).nullable().optional(),
  /** Đề bài — cấu trúc tùy loại, kiểm tra chi tiết ở tầng giao diện */
  content: z.unknown().optional(),
  /** Đáp án — không bao giờ gửi ngược về trình duyệt của học viên */
  answerKey: z.unknown().optional(),
  posXPct: z.number().min(0).max(100).nullable().optional(),
  posYPct: z.number().min(0).max(100).nullable().optional(),
  widthPct: z.number().min(5).max(100).nullable().optional(),
  flowOrder: z.number().int().nullable().optional(),
  /** Kéo ô bài tập sang trang khác trong cùng đầu mục */
  anchorPage: z.number().int().min(1).optional(),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ blockId: string }> },
) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const { blockId } = await params;
  const id = Number(blockId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã ô bài tập sai" }, { status: 400 });
  }

  const parsed = UpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const {
    heading,
    content,
    answerKey,
    posXPct,
    posYPct,
    widthPct,
    flowOrder,
    anchorPage,
  } = parsed.data;

  // Kéo sang trang khác thì trang đích phải thuộc cùng đầu mục, nếu không
  // ô bài tập sẽ neo vào trang mà học viên không nhìn thấy.
  if (anchorPage !== undefined) {
    const block = await db.exerciseBlock.findUnique({
      where: { id },
      select: { tocEntryId: true },
    });
    if (!block) {
      return NextResponse.json(
        { error: "Không tìm thấy ô bài tập" },
        { status: 404 },
      );
    }
    const page = await db.tocEntryPage.findFirst({
      where: { tocEntryId: block.tocEntryId, pageNumber: anchorPage },
      select: { id: true },
    });
    if (!page) {
      return NextResponse.json(
        { error: `Trang ${anchorPage} không thuộc đầu mục này` },
        { status: 400 },
      );
    }
  }

  await db.exerciseBlock.update({
    where: { id },
    data: {
      ...(heading !== undefined ? { heading } : {}),
      ...(content !== undefined ? { contentJson: stringifyJson(content) } : {}),
      ...(answerKey !== undefined
        ? { answerKeyJson: answerKey === null ? null : stringifyJson(answerKey) }
        : {}),
      ...(posXPct !== undefined ? { posXPct } : {}),
      ...(posYPct !== undefined ? { posYPct } : {}),
      ...(widthPct !== undefined ? { widthPct } : {}),
      ...(flowOrder !== undefined ? { flowOrder } : {}),
      ...(anchorPage !== undefined ? { anchorPage } : {}),
    },
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ blockId: string }> },
) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const { blockId } = await params;
  const id = Number(blockId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã ô bài tập sai" }, { status: 400 });
  }

  // Ô bài tập đã từng được giao thì bản sao đóng băng vẫn nằm trong bài giao,
  // nên xóa ở đây không làm hỏng thống kê cũ (quy tắc số 21).
  await db.exerciseBlock.delete({ where: { id } });

  return NextResponse.json({ ok: true });
}
