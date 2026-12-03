// Dấu vân tay của một trang giáo trình.
//
// Dùng để trả lời đúng MỘT câu hỏi: "trang học viên đang nhìn còn khớp với
// trang trong cơ sở dữ liệu không?". Màn hình học viên là tấm ảnh chụp lúc
// tải; admin sửa giáo trình xong thì tấm ảnh đó cũ đi mà tự nó không biết.
//
// HAI QUY TẮC LÀM NÊN FILE NÀY — cả hai đều là bài học từ một lỗi có thật:
//
//  1. CHỈ MỘT HÀM TÍNH, DÙNG CHO CẢ HAI PHÍA. Lúc dựng trang cho học viên và
//     lúc trang hỏi lại vài giây một lần đều gọi hàm này. Trước đây mốc so
//     sánh lấy từ chính lần hỏi ĐẦU TIÊN của trang; khi học viên chuyển sang
//     bài khác mà không tải lại cả trang, mốc cũ của bài cũ vẫn nằm đó, nên
//     bài mới vừa mở đã bị coi là "đã đổi" — cửa sổ báo hiện lên liên tục dù
//     admin không đụng gì.
//
//  2. TÍNH THEO NỘI DUNG, KHÔNG THEO THỜI ĐIỂM SỬA. Cột updatedAt nhảy mỗi
//     lần ghi, kể cả lần ghi không đổi gì (admin mở ra rồi bấm lưu, hay kéo
//     một ô sang chỗ khác). Lấy updatedAt làm mốc thì những lần ghi vô hại
//     đó cũng đuổi học viên ra khỏi bài đang làm dở. So theo nội dung thì
//     "có đổi" đúng nghĩa là đề bài đã khác.
//
// Vì lý do 2, VỊ TRÍ và KÍCH THƯỚC của ô bài tập CỐ Ý không nằm trong dấu vân
// tay: admin kéo một ô sang chỗ khác không làm bài làm dở của học viên sai đi,
// bắt họ tải lại giữa chừng chỉ vì một cú kéo chuột là lợi bất cập hại. Cùng
// một tinh thần với wipeBlockResults trong src/lib/blockReset.ts.

import "server-only";

import { db } from "./db";

export interface PageState {
  bookGone: boolean;
  entryGone: boolean;
  sig: string;
}

/** Băm rất gọn một chuỗi — chỉ để so "có đổi hay không". */
export function hashOf(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return `${s.length}.${h.toString(36)}`;
}

/**
 * Đọc trạng thái hiện tại của một trang giáo trình.
 *
 * Trả về chuỗi rỗng khi giáo trình hoặc đầu mục không còn — lúc đó không có
 * gì để so nữa, hai cờ bên trên mới là thứ đáng đọc.
 */
export async function pageSignature(
  bookId: number,
  tocEntryId: number,
): Promise<PageState> {
  const book = await db.book.findUnique({
    where: { id: bookId },
    select: { id: true, deletedAt: true },
  });

  // Không còn, hoặc đã xóa mềm — với học viên thì hai chuyện đó như nhau
  if (!book || book.deletedAt) {
    return { bookGone: true, entryGone: true, sig: "" };
  }

  const entry = await db.tocEntry.findFirst({
    where: { id: tocEntryId, bookId },
    select: { contentJson: true, canvasHeight: true },
  });

  if (!entry) {
    return { bookGone: false, entryGone: true, sig: "" };
  }

  const blocks = await db.exerciseBlock.findMany({
    where: { tocEntryId },
    select: {
      id: true,
      blockType: true,
      heading: true,
      contentJson: true,
    },
    orderBy: { id: "asc" },
  });

  const sig = [
    // Nội dung trang: chữ, ảnh, bảng, thứ tự các khối, vệt màu
    hashOf(entry.contentJson ?? ""),
    String(entry.canvasHeight ?? 0),
    // Từng ô bài tập: còn hay mất, và đề bài có đổi không
    blocks
      .map(
        (b) =>
          `${b.id}:${b.blockType}:${hashOf(b.heading ?? "")}:${hashOf(b.contentJson)}`,
      )
      .join(","),
  ].join("|");

  return { bookGone: false, entryGone: false, sig };
}
