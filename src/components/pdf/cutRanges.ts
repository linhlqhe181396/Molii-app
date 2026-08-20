"use client";

/** Một dải bị cắt bỏ khỏi trang, tính theo phần trăm chiều cao trang gốc. */
export interface CutRange {
  fromPct: number;
  toPct: number;
}

/** Gộp các dải cắt chồng lên nhau thành những dải rời rạc, đã sắp xếp. */
export function mergeCuts(cuts: CutRange[]): { from: number; to: number }[] {
  const clean = cuts
    .map((c) => ({
      from: Math.max(0, Math.min(100, Math.min(c.fromPct, c.toPct))),
      to: Math.max(0, Math.min(100, Math.max(c.fromPct, c.toPct))),
    }))
    .filter((c) => c.to - c.from > 0.01)
    .sort((a, b) => a.from - b.from);

  const merged: { from: number; to: number }[] = [];
  for (const c of clean) {
    const last = merged[merged.length - 1];
    if (last && c.from <= last.to) last.to = Math.max(last.to, c.to);
    else merged.push({ ...c });
  }
  return merged;
}

/**
 * Phần còn lại của một trang sau khi trừ đi những dải đã cắt.
 *
 * Các dải cắt được gộp trước khi trừ, vì hai dải chồng nhau mà trừ riêng lẻ
 * sẽ sinh ra những mẩu âm hoặc rỗng ở giữa.
 */
export function visibleBands(cuts: CutRange[]): { from: number; to: number }[] {
  const merged = mergeCuts(cuts);

  const bands: { from: number; to: number }[] = [];
  let cursor = 0;
  for (const c of merged) {
    if (c.from > cursor) bands.push({ from: cursor, to: c.from });
    cursor = Math.max(cursor, c.to);
  }
  if (cursor < 100) bands.push({ from: cursor, to: 100 });

  return bands;
}

/**
 * Kéo một vị trí về phần trang còn nhìn thấy được.
 *
 * VÌ SAO CẦN: ô bài tập kiểu "đè" neo theo phần trăm của TRANG GỐC, còn màn
 * hình chỉ vẽ những dải chưa bị cắt. Thả ô đúng vào đường ghép giữa hai dải
 * thì vị trí lưu lại rơi vào khoảng đã cắt — không lát nào nhận nó, và ô
 * biến mất không dấu vết.
 *
 * Cách xử lý: đẩy xuống đầu dải kế tiếp. Không còn dải nào phía dưới thì lùi
 * lên cuối dải phía trên. Ô luôn hiện ra ở chỗ gần nhất mà mắt vẫn thấy.
 */
export function snapOutOfCuts(yPct: number, cuts: CutRange[]): number {
  const merged = mergeCuts(cuts);
  if (merged.length === 0) return yPct;

  for (const c of merged) {
    if (yPct < c.from) break;
    if (yPct <= c.to) {
      // Nằm trong dải đã cắt — tìm chỗ nhìn thấy được gần nhất
      const bands = visibleBands(cuts);
      const below = bands.find((b) => b.from >= c.to);
      if (below) return below.from;

      const above = [...bands].reverse().find((b) => b.to <= c.from);
      // Lùi vào trong một chút để không lại rơi đúng vào mép
      if (above) return Math.max(above.from, above.to - 0.01);

      return yPct;
    }
  }

  return yPct;
}
