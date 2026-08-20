"use client";

export interface SegmentHit {
  page: number;
  /** Vị trí theo chiều dọc, tính theo phần trăm của cả trang gốc */
  yPct: number;
  xPct: number;
  /** Khoảng của lát cắt trên trang gốc — dùng để chặn vị trí cho đúng tầm */
  segFrom: number;
  segTo: number;
}

function readSegment(
  el: HTMLElement,
  clientX: number,
  clientY: number,
): SegmentHit {
  const rect = el.getBoundingClientRect();

  const from = Number(el.dataset.segFrom ?? 0);
  const to = Number(el.dataset.segTo ?? 100);
  const page = Number(el.dataset.segPage ?? 0);

  // Chiều cao dùng để quy đổi là chiều cao của KHUNG TRANG, không phải của
  // cả lát cắt — lát cắt có thể đã được nới thêm khoảng trống phía dưới để
  // chứa ô bài tập thò ra, phần nới thêm đó không thuộc trang gốc.
  const box = el.querySelector<HTMLElement>("[data-canvas-box]");
  const pageHeight = box?.offsetHeight || rect.height;

  const local = Math.max(0, Math.min(1, (clientY - rect.top) / pageHeight));

  return {
    page,
    yPct: from + local * (to - from),
    xPct: Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)),
    segFrom: from,
    segTo: to,
  };
}

/**
 * Tìm xem con trỏ chuột đang nằm trên lát cắt nào của trang nào.
 *
 * Dùng khi kéo một ô bài tập sang chỗ khác. Phải dò bằng toạ độ màn hình vì
 * các lát cắt nằm rải rác trong cây giao diện, không có cách nào biết trước
 * lát nào đang ở đâu.
 *
 * Dò theo BA vòng, nới dần điều kiện. Trước đây chỉ có vòng đầu, nên thả ra
 * ngoài mép trang một chút, thả trúng một ô bài tập chèn, hay thả vào khoảng
 * trắng nới thêm ở cuối trang đều không tìm được lát nào — và cú thả bị bỏ
 * qua trong im lặng. Người dùng thấy đúng hai triệu chứng: ô không nhúc
 * nhích, hoặc ô nhảy về chỗ cũ.
 */
export function hitTestSegment(
  clientX: number,
  clientY: number,
): SegmentHit | null {
  const segments = Array.from(
    document.querySelectorAll<HTMLElement>('[data-seg="1"]'),
  );
  if (segments.length === 0) return null;

  // Vòng 1 — con trỏ nằm gọn trong khung một lát cắt
  for (const el of segments) {
    const rect = el.getBoundingClientRect();
    if (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    ) {
      return readSegment(el, clientX, clientY);
    }
  }

  // Vòng 2 — đúng tầm cao nhưng lệch ra ngoài mép trái/phải
  for (const el of segments) {
    const rect = el.getBoundingClientRect();
    if (clientY >= rect.top && clientY <= rect.bottom) {
      return readSegment(el, clientX, clientY);
    }
  }

  // Vòng 3 — lát gần nhất theo chiều dọc. Luôn trả về một kết quả, để cú thả
  // không bao giờ rơi vào hư không.
  let best = segments[0];
  let bestDistance = Infinity;

  for (const el of segments) {
    const rect = el.getBoundingClientRect();
    const distance =
      clientY < rect.top ? rect.top - clientY : clientY - rect.bottom;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = el;
    }
  }

  return readSegment(best, clientX, clientY);
}
