// Ghi chú và bôi đen của học viên trên giáo trình.
//
// TOẠ ĐỘ: mọi thứ lưu theo PHẦN TRĂM của trang gốc, giống ô bài tập. Lưu
// theo điểm ảnh thì đổi cỡ cửa sổ một cái là lệch hết, còn phần trăm thì
// màn hình to nhỏ cỡ nào cũng nằm đúng chỗ.
//
// KHÔNG DỰA VÀO LỚP CHỮ CỦA PDF. Phần lớn giáo trình là ảnh scan, không có
// chữ để bắt vào. Vì vậy bôi đen ở đây là VẼ MỘT DẢI MÀU lên trang chứ
// không phải chọn chữ — người dùng kéo tới đâu, dải màu tới đó.

import "server-only";

import { db } from "./db";

export type AnnotationKind = "note" | "highlight";

/** Vị trí của một chấm ghi chú. */
export interface NoteAnchor {
  xPct: number;
  yPct: number;
}

/** Vị trí và kích thước của một dải bôi đen. */
export interface HighlightAnchor {
  xPct: number;
  yPct: number;
  widthPct: number;
  heightPct: number;
}

export interface AnnotationDto {
  id: number;
  kind: AnnotationKind;
  pageNumber: number;
  /** NoteAnchor hoặc HighlightAnchor tùy kind */
  anchor: NoteAnchor | HighlightAnchor;
  body: string | null;
  color: string | null;
  createdAt: string;
}

/** Đọc toàn bộ ghi chú và vệt bôi của một người trên một giáo trình. */
export async function getAnnotations(
  userId: number,
  bookId: number,
): Promise<AnnotationDto[]> {
  const rows = await db.annotation.findMany({
    where: { studentId: userId, bookId },
    orderBy: [{ pageNumber: "asc" }, { id: "asc" }],
  });

  return rows.map((r) => ({
    id: r.id,
    kind: r.kind as AnnotationKind,
    pageNumber: r.pageNumber,
    anchor: safeAnchor(r.anchorJson),
    body: r.body,
    color: r.color,
    createdAt: r.createdAt.toISOString(),
  }));
}

/**
 * Đọc toạ độ đã lưu.
 *
 * Hỏng dữ liệu thì trả về góc trên bên trái thay vì ném lỗi — mất đúng một
 * ghi chú còn hơn hỏng cả màn hình học.
 */
function safeAnchor(json: string): NoteAnchor | HighlightAnchor {
  try {
    const parsed = JSON.parse(json);
    if (typeof parsed?.xPct === "number" && typeof parsed?.yPct === "number") {
      return parsed;
    }
  } catch {
    // rơi xuống giá trị mặc định bên dưới
  }
  return { xPct: 2, yPct: 2 };
}
