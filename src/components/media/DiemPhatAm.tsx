"use client";

import { useCallback, useState } from "react";

/**
 * Chấm phát âm cho một mục "Nghe và nhắc lại".
 *
 * Giữ toàn bộ trạng thái của MỘT mục: đang chấm, điểm, lỗi. Trả ra hai thứ
 * cho thẻ dùng: hàm cham() để đưa cho nút ghi âm, và huy() để vẽ ở góc trên.
 *
 * Vì sao tách thành hook chứ không viết thẳng vào thẻ: mỗi thẻ trong lưới là
 * một mục riêng, có điểm riêng. Để chung một chỗ thì ghi âm ở mục 3 sẽ làm
 * điểm ở mục 1 nhấp nháy theo.
 */
export function useChamPhatAm(
  chu: string | undefined,
  maAmThanhMau: number | null | undefined,
) {
  const [diem, setDiem] = useState<number | null>(null);
  const [dangCham, setDangCham] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);

  const cham = useCallback(
    async (banGhi: Blob) => {
      if (!maAmThanhMau) {
        // Chấm bằng cách SO VỚI giọng mẫu, nên không có mẫu là không chấm
        // được. Thà nói thẳng còn hơn hiện một con số không dựa vào đâu.
        setLoi("Mục này chưa có file nghe mẫu nên không chấm được.");
        return;
      }

      setDangCham(true);
      setLoi(null);
      setDiem(null);

      try {
        const res = await fetch(
          `/api/cham-phat-am?chu=${encodeURIComponent(chu ?? "")}` +
            `&asset=${maAmThanhMau}`,
          {
            method: "POST",
            body: banGhi,
            headers: { "Content-Type": "application/octet-stream" },
          },
        );
        const data = await res.json().catch(() => null);

        if (!res.ok || !data) {
          setLoi(data?.error ?? "Không chấm được, thử lại.");
        } else if (data.diem == null) {
          setLoi(data.error ?? "Chưa nghe rõ, đọc lại.");
        } else {
          setDiem(data.diem);
        }
      } catch {
        setLoi("Mất kết nối tới máy chủ.");
      } finally {
        setDangCham(false);
      }
    },
    [chu, maAmThanhMau],
  );

  return { diem, dangCham, loi, cham };
}

/** Vòng tròn điểm ở góc trên bên phải của thẻ. */
export function HuyDiem({
  diem,
  dangCham,
  loi,
}: {
  diem: number | null;
  dangCham: boolean;
  loi: string | null;
}) {
  if (dangCham) {
    return (
      <span
        title="Đang chấm…"
        className="flex h-9 w-9 shrink-0 animate-pulse items-center justify-center rounded-full border-2 border-dashed border-[var(--cp-border-strong)] text-[11px] text-[var(--cp-text-muted)]"
      >
        …
      </span>
    );
  }

  if (loi) {
    return (
      <span
        title={loi}
        className="flex h-9 w-9 shrink-0 cursor-help items-center justify-center rounded-full border-2 border-[var(--cp-warn)] text-sm text-[var(--cp-warn)]"
      >
        !
      </span>
    );
  }

  if (diem == null) return null;

  // Ba mức màu thay vì thang màu liên tục: điểm 78 và 81 không khác nhau đủ
  // để đáng hiện hai màu khác nhau, mà nhìn vào lại tưởng là khác nhiều.
  const mau =
    diem >= 80
      ? "border-[#3f8f5f] text-[#3f8f5f]"
      : diem >= 60
        ? "border-[var(--cp-warn)] text-[var(--cp-warn)]"
        : "border-[var(--cp-danger)] text-[var(--cp-danger)]";

  return (
    <span
      title={
        diem >= 80
          ? "Tốt"
          : diem >= 60
            ? "Tạm được, đọc lại thử xem"
            : "Cần luyện lại"
      }
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold tabular-nums ${mau}`}
    >
      {diem}
    </span>
  );
}
