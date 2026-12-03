"use client";

import { useEffect, useState } from "react";

/** Hỏi lại máy chủ mấy giây một lần. */
const POLL_MS = 8_000;

export type StaleKind = "bookGone" | "changed";

interface WatchResponse {
  bookGone: boolean;
  entryGone: boolean;
  sig: string;
}

/**
 * Canh chừng giáo trình đang mở, và chặn màn hình lại khi nó đã đổi.
 *
 * Vấn đề có thật: học viên mở một bài và ngồi đó cả tiếng. Trong lúc ấy admin
 * xóa giáo trình, hoặc sửa lại đúng ô bài tập họ đang làm. Trang trên màn
 * hình học viên là tấm ảnh chụp lúc tải, nó không tự biết mình đã cũ — học
 * viên cứ làm tiếp rồi bấm chấm điểm vào một đề bài không còn tồn tại.
 *
 * Cách xử lý: cứ vài giây hỏi máy chủ một chuỗi dấu vân tay của trang, so với
 * dấu vân tay của CHÍNH TRANG ĐANG HIỂN THỊ. Khác nhau là chặn màn hình lại.
 *
 * MỐC SO SÁNH ĐẾN TỪ MÁY CHỦ, KHÔNG TỰ ĐOÁN LẤY. Bản trước lấy luôn kết quả
 * lần hỏi đầu tiên làm mốc, và đó là chỗ hỏng: học viên chuyển sang bài khác
 * thì trang không tải lại toàn bộ, mốc cũ của bài cũ vẫn nằm nguyên trong bộ
 * nhớ, nên bài mới vừa mở đã bị kết luận là "đã đổi". Bây giờ mốc là thuộc
 * tính baseline do máy chủ tính lúc dựng trang, đổi bài thì mốc đổi theo.
 *
 * HAI TÌNH HUỐNG, HAI LỐI THOÁT KHÁC NHAU:
 *
 *   • Giáo trình bị xóa → không còn gì để học. Chỉ có nút về trang chủ.
 *   • Ô bài tập bị sửa hoặc xóa → nội dung mới vẫn còn, chỉ cần tải lại.
 *     Bài làm dở ở NHỮNG Ô KHÁC không mất: chúng đã được tự động lưu dưới
 *     máy chủ và sẽ hiện lại nguyên vẹn sau khi tải. Chỉ ô bị sửa là mất,
 *     và đó là điều bắt buộc — đề bài của nó không còn như cũ.
 *
 * Chặn bằng một lớp phủ chứ không tự động tải lại: tự tải lại giữa lúc học
 * viên đang gõ dở là cướp mất công của họ mà không hỏi một câu.
 */
export default function StaleNotice({
  bookId,
  tocEntryId,
  baseline,
}: {
  bookId: number;
  tocEntryId: number;
  /** Dấu vân tay của trang lúc máy chủ dựng ra nó — xem pageSignature.ts */
  baseline: string;
}) {
  const [stale, setStale] = useState<StaleKind | null>(null);

  useEffect(() => {
    let cancelled = false;

    // Đổi bài (hoặc đổi giáo trình) là bắt đầu lại từ đầu: mốc mới, và gỡ
    // luôn cửa sổ báo cũ nếu còn treo trên màn hình.
    setStale(null);

    async function check() {
      try {
        const res = await fetch(
          `/api/study/watch?bookId=${bookId}&toc=${tocEntryId}`,
          { cache: "no-store" },
        );
        if (!res.ok || cancelled) return;

        const data = (await res.json()) as WatchResponse;
        if (cancelled) return;

        if (data.bookGone) {
          setStale("bookGone");
          return;
        }

        if (data.entryGone) {
          setStale("changed");
          return;
        }

        if (data.sig !== baseline) {
          // In ra để còn tra được khi có người báo "tự nhiên hiện cửa sổ".
          // Hai chuỗi này nói ngay là trang đổi thật hay lỗi so sánh.
          console.warn(
            `[bài học] nội dung đã đổi\n  lúc mở : ${baseline}\n  bây giờ: ${data.sig}`,
          );
          setStale("changed");
        }
      } catch {
        // Mất mạng thì im lặng, lần sau hỏi lại. Không dựng cảnh báo lên chỉ
        // vì một lần gọi hỏng — mạng chập chờn là chuyện thường.
      }
    }

    check();
    const timer = setInterval(check, POLL_MS);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [bookId, tocEntryId, baseline]);

  if (!stale) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 px-4">
      <div className="cp-card w-full max-w-[460px] px-6 py-6 text-center shadow-xl">
        <div className="mb-3 text-4xl text-[#c9b791]">中</div>

        {stale === "bookGone" ? (
          <>
            <h2 className="mb-2 text-lg font-semibold">
              Giáo trình này vừa bị gỡ
            </h2>
            <p className="mb-5 text-sm leading-relaxed text-[var(--cp-text-muted)]">
              Giáo viên vừa xóa giáo trình bạn đang học, nên không học tiếp
              được nữa. Bài bạn đã làm xong vẫn được ghi nhận.
            </p>
            <a href="/home" className="cp-btn cp-btn-primary">
              Về trang chủ
            </a>
          </>
        ) : (
          <>
            <h2 className="mb-2 text-lg font-semibold">
              Giáo viên vừa sửa nội dung bài này
            </h2>
            <p className="mb-5 text-sm leading-relaxed text-[var(--cp-text-muted)]">
              Tải lại trang để làm tiếp với nội dung mới. Bài bạn đang làm dở ở
              những ô <b>không bị sửa</b> vẫn còn nguyên. Riêng ô đã bị sửa thì
              phải làm lại từ đầu — đề bài của nó đã khác.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="cp-btn cp-btn-primary"
            >
              Tải lại trang
            </button>
          </>
        )}
      </div>
    </div>
  );
}
