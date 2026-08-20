import { NextRequest, NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/**
 * Trạng thái của trang giáo trình học viên đang mở.
 *
 * Học viên có thể ngồi trong một trang cả tiếng đồng hồ, trong lúc đó admin
 * vẫn sửa giáo trình. Trang đang mở là một tấm ảnh chụp lúc tải — không có
 * cách nào tự biết là nó đã cũ. Đường dẫn này để trang tự hỏi lại vài giây
 * một lần: "những thứ tôi đang hiển thị còn đúng không?"
 *
 * Trả về một CHUỖI DẤU VÂN TAY thay vì liệt kê từng thay đổi. Trang không cần
 * biết đổi cái gì — nó chỉ cần biết có đổi hay không để bảo người dùng tải
 * lại. So một chuỗi thì đơn giản và không bao giờ sót.
 */
export async function GET(request: NextRequest) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const sp = request.nextUrl.searchParams;
  const bookId = Number(sp.get("bookId"));
  const tocEntryId = Number(sp.get("toc"));

  if (!Number.isInteger(bookId) || !Number.isInteger(tocEntryId)) {
    return NextResponse.json({ error: "Tham số sai" }, { status: 400 });
  }

  const book = await db.book.findUnique({
    where: { id: bookId },
    select: { id: true, deletedAt: true },
  });

  // Không còn, hoặc đã xóa mềm — với học viên thì hai chuyện đó như nhau
  if (!book || book.deletedAt) {
    return NextResponse.json({ bookGone: true, entryGone: true, sig: "" });
  }

  const entry = await db.tocEntry.findFirst({
    where: { id: tocEntryId, bookId },
    select: { id: true },
  });

  if (!entry) {
    return NextResponse.json({ bookGone: false, entryGone: true, sig: "" });
  }

  const [blocks, cuts, pages] = await Promise.all([
    db.exerciseBlock.findMany({
      where: { tocEntryId },
      select: { id: true, updatedAt: true },
      orderBy: { id: "asc" },
    }),
    // Cắt thêm một dải là cả trang xô lệch, ô bài tập nhảy chỗ — cũng phải
    // tính vào dấu vân tay.
    db.pageCut.findMany({
      where: { bookId },
      select: { id: true },
      orderBy: { id: "asc" },
    }),
    // Đổi khoảng trang của đầu mục thì nội dung đang xem cũng khác đi
    db.tocEntryPage.findMany({
      where: { tocEntryId },
      select: { pageNumber: true },
      orderBy: { pageNumber: "asc" },
    }),
  ]);

  const sig = [
    blocks.map((b) => `${b.id}@${b.updatedAt.getTime()}`).join(","),
    cuts.map((c) => c.id).join(","),
    pages.map((p) => p.pageNumber).join(","),
  ].join("|");

  return NextResponse.json({ bookGone: false, entryGone: false, sig });
}
