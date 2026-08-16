"use client";

export interface SegmentHit {
  page: number;
  /** Vị trí theo chiều dọc, tính theo phần trăm của cả trang gốc */
  yPct: number;
  xPct: number;
}

/**
 * Tìm xem con trỏ chuột đang nằm trên lát cắt nào của trang nào.
 *
 * Dùng khi kéo một ô bài tập sang chỗ khác. Phải dò bằng toạ độ màn hình vì
 * các lát cắt nằm rải rác trong cây giao diện, không có cách nào biết trước
 * lát nào đang ở đâu.
 *
 * Chiều cao dùng để quy đổi là chiều cao của KHUNG TRANG, không phải của cả
 * lát cắt — lát cắt có thể đã được nới thêm khoảng trống phía dưới để chứa ô
 * bài tập thò ra, phần nới thêm đó không thuộc trang gốc.
 */
export function hitTestSegment(
  clientX: number,
  clientY: number,
): SegmentHit | null {
  const segments = document.querySelectorAll<HTMLElement>('[data-seg="1"]');

  for (const el of Array.from(segments)) {
    const rect = el.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      continue;
    }

    const from = Number(el.dataset.segFrom ?? 0);
    const to = Number(el.dataset.segTo ?? 100);
    const page = Number(el.dataset.segPage ?? 0);

    const box = el.querySelector<HTMLElement>("[data-canvas-box]");
    const pageHeight = box?.offsetHeight || rect.height;

    const local = Math.max(0, Math.min(1, (clientY - rect.top) / pageHeight));

    return {
      page,
      yPct: from + local * (to - from),
      xPct: Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)),
    };
  }

  return null;
}
