"use client";

/**
 * Kiểu dữ liệu ghi chú dùng ở phía trình duyệt.
 *
 * Khai báo riêng ở đây thay vì lấy từ src/lib/annotations.ts, vì file đó có
 * "server-only" — nạp vào trình duyệt là lỗi biên dịch ngay.
 */

export type AnnotationKind = "note" | "highlight";

export interface AnnotationAnchor {
  /** Ngang: phần trăm bề rộng trang */
  xPct: number;
  /** Dọc: điểm ảnh tính từ mép trên trang */
  yPx: number;
  /** Chỉ có ở vệt bôi */
  widthPct?: number;
  heightPx?: number;
}

export interface AnnotationDto {
  id: number;
  kind: AnnotationKind;
  tocEntryId: number;
  anchor: AnnotationAnchor;
  body: string | null;
  color: string | null;
  createdAt: string;
}

/** Bảng màu bôi. Đủ dùng, và ít lựa chọn thì chọn nhanh hơn. */
export const HIGHLIGHT_COLORS = [
  { value: "#ffe680", label: "Vàng" },
  { value: "#b9f0c2", label: "Xanh lá" },
  { value: "#bcdcff", label: "Xanh dương" },
  { value: "#ffc9d8", label: "Hồng" },
  { value: "#e2ccff", label: "Tím" },
];

/** Độ dày mặc định của một nét bôi, tính bằng điểm ảnh. */
export const HIGHLIGHT_THICKNESS_PX = 22;

/** Bôi ngắn hơn mức này thì coi như bấm nhầm, không lưu. */
export const MIN_HIGHLIGHT_WIDTH_PCT = 1.5;
