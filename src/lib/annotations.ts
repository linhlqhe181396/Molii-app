// Ghi chú và bôi đen của học viên trên giáo trình.
//
// NEO VÀO ĐẦU MỤC, không phải vào số trang: mỗi đầu mục là một trang riêng.
//
// TOẠ ĐỘ: ngang theo PHẦN TRĂM bề rộng trang, dọc theo ĐIỂM ẢNH từ mép trên.
// Dọc không dùng phần trăm được nữa vì trang dài ra được — admin soạn thêm
// một đoạn là mọi ghi chú tụt hết chỗ.
//
// BÔI ĐEN LÀ VẼ MỘT DẢI MÀU lên trang chứ không phải chọn chữ. Người dùng kéo
// tới đâu, dải màu tới đó.

import "server-only";

import { db } from "./db";

export type AnnotationKind = "note" | "highlight";

/** Vị trí của một chấm ghi chú. */
export interface NoteAnchor {
  xPct: number;
  yPx: number;
}

/** Vị trí và kích thước của một dải bôi đen. */
export interface HighlightAnchor {
  xPct: number;
  yPx: number;
  widthPct: number;
  heightPx: number;
}

export interface AnnotationDto {
  id: number;
  kind: AnnotationKind;
  tocEntryId: number;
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
    orderBy: { id: "asc" },
  });

  return rows.map((r) => ({
    id: r.id,
    kind: r.kind as AnnotationKind,
    tocEntryId: r.tocEntryId,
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
    if (typeof parsed?.xPct === "number" && typeof parsed?.yPx === "number") {
      return parsed;
    }
  } catch {
    // rơi xuống giá trị mặc định bên dưới
  }
  return { xPct: 2, yPx: 8 };
}
