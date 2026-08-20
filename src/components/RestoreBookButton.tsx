"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * Nút khôi phục giáo trình bị xóa nhầm.
 *
 * Đặt ngay trên màn hình báo "giáo trình đã bị xóa" chứ không giấu trong một
 * trang thùng rác riêng: lúc người dùng cần nó nhất chính là lúc họ vừa đâm
 * vào cái màn hình này.
 */
export default function RestoreBookButton({ bookId }: { bookId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function restore() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/books/${bookId}/restore`, {
        method: "POST",
      });
      // Đọc chữ trước rồi mới bóc JSON: máy chủ lỗi nặng sẽ trả về một trang
      // HTML, bóc thẳng JSON là văng ra "mất kết nối" sai sự thật.
      const text = await res.text();
      let data: { error?: string } = {};
      try {
        data = JSON.parse(text);
      } catch {
        /* không phải JSON — giữ nguyên text để hiện ra */
      }

      if (!res.ok) {
        setError(data.error ?? text.slice(0, 200) ?? "Khôi phục không thành công");
        setBusy(false);
        return;
      }

      router.refresh();
      router.push(`/admin/books/${bookId}`);
    } catch {
      setError("Không gọi được máy chủ. Kiểm tra xem máy chủ còn chạy không.");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={restore}
        disabled={busy}
        className="cp-btn cp-btn-primary disabled:opacity-60"
      >
        {busy ? "Đang khôi phục…" : "Khôi phục giáo trình này"}
      </button>

      {error && (
        <p className="max-w-[420px] text-xs text-[var(--cp-danger)]">{error}</p>
      )}
    </div>
  );
}
