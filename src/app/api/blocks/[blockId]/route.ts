import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiAdmin } from "@/lib/auth";
import { wipeBlockResults } from "@/lib/blockReset";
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
  /** null = trả về chế độ tự co theo nội dung */
  heightPx: z.number().int().min(60).max(4000).nullable().optional(),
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
    heightPx,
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

  // Sửa NỘI DUNG hay ĐÁP ÁN thì mọi kết quả cũ của ô này phải bị xóa ngay:
  // điểm số chỉ có nghĩa khi gắn với đúng đề bài sinh ra nó.
  //
  // So sánh chuỗi JSON đã chuẩn hóa chứ không cứ thấy trường content là xóa —
  // giao diện gửi lên cả cụm mỗi lần lưu, nên phần lớn lần lưu thực ra không
  // đổi gì. Xóa điểm học viên vì một lần bấm Lưu vô hại là quá đắt.
  const before = await db.exerciseBlock.findUnique({
    where: { id },
    select: { contentJson: true, answerKeyJson: true },
  });
  if (!before) {
    return NextResponse.json(
      { error: "Không tìm thấy ô bài tập" },
      { status: 404 },
    );
  }

  const nextContent =
    content !== undefined ? stringifyJson(content) : before.contentJson;
  const nextAnswerKey =
    answerKey !== undefined
      ? answerKey === null
        ? null
        : stringifyJson(answerKey)
      : before.answerKeyJson;

  const contentChanged =
    nextContent !== before.contentJson ||
    nextAnswerKey !== before.answerKeyJson;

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
      ...(heightPx !== undefined ? { heightPx } : {}),
      ...(flowOrder !== undefined ? { flowOrder } : {}),
      ...(anchorPage !== undefined ? { anchorPage } : {}),
    },
  });

  if (contentChanged) {
    const wiped = await wipeBlockResults(id);
    console.log(
      `[ô bài tập ${id}] đổi đề bài — đã xóa ${wiped.attemptBlocks} kết quả, ` +
        `${wiped.drafts} bài làm dở, đặt lại ${wiped.assignedItems} dòng bài giao`,
    );
  }

  return NextResponse.json({ ok: true, contentChanged });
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

  // Xóa sạch kết quả TRƯỚC khi xóa ô. Làm ngược lại thì ràng buộc
  // "đặt về null khi ô bị xóa" đã kịp cắt đứt liên kết, và những dòng kết quả
  // đó nằm lại vĩnh viễn không còn cách nào tìm ra.
  const wiped = await wipeBlockResults(id);
  console.log(
    `[ô bài tập ${id}] xóa ô — đã xóa ${wiped.attemptBlocks} kết quả, ` +
      `${wiped.drafts} bài làm dở, đặt lại ${wiped.assignedItems} dòng bài giao`,
  );

  // Bản sao đề bài ĐÃ ĐÓNG BĂNG trong các đợt giao vẫn nằm nguyên, nên bài đã
  // giao không biến mất khỏi danh sách học viên — chỉ mất điểm cũ và mất
  // đường nhảy tới vị trí trong sách.
  await db.exerciseBlock.delete({ where: { id } });

  return NextResponse.json({ ok: true });
}
