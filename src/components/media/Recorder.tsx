"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Ghi âm và nghe lại ngay trên trình duyệt.
 *
 * Bản ghi KHÔNG được tải lên máy chủ. Học viên chỉ nghe lại được trong lúc
 * còn ở trên trang; rời trang là mất. Đây là quyết định đã chốt trong bản
 * đặc tả (quy tắc số 26) — giáo viên không nghe lại phát âm của học viên.
 *
 * Phần AI chấm phát âm chưa làm. Khi làm, chỗ nối là hàm onRecorded bên
 * dưới: gửi tạm bản ghi lên dịch vụ chấm rồi xóa ngay sau khi có kết quả.
 */
interface Props {
  /**
   * Bản gọn: nút tròn và chữ nằm chung một hàng, không xuống dòng.
   *
   * Dùng ở dạng "Nghe và nhắc lại" — mỗi thẻ chỉ rộng chừng 170 điểm ảnh nên
   * từng chục điểm ảnh chiều cao đều đáng kể.
   */
  compact?: boolean;
}

export default function Recorder({ compact }: Props = {}) {
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const urlRef = useRef<string | null>(null);

  const [recording, setRecording] = useState(false);
  const [playbackUrl, setPlaybackUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Thu hồi bộ nhớ của bản ghi cũ, nếu không mỗi lần ghi lại sẽ giữ thêm
  // một bản trong bộ nhớ cho tới khi đóng tab.
  useEffect(() => {
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      mediaRef.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function start() {
    setError(null);

    // Trình duyệt CHỈ cho dùng micro trên trang https, hoặc trên localhost.
    // Học viên mở bằng địa chỉ IP trong mạng nội bộ (http://192.168…) thì
    // navigator.mediaDevices không tồn tại — không phải chuyện xin quyền,
    // mà là trình duyệt không đưa ra chức năng đó ngay từ đầu. Nói thẳng ra
    // như vậy, chứ báo "kiểm tra quyền truy cập" là bắt người ta đi tìm một
    // ô cài đặt không hề tồn tại.
    if (typeof navigator === "undefined" || !navigator.mediaDevices) {
      setError(
        "Trình duyệt chỉ cho ghi âm khi trang chạy bằng https (hoặc mở ngay " +
          "trên máy chủ). Đang mở bằng địa chỉ IP thường nên không ghi âm " +
          "được — xem mục ghi âm trong hướng dẫn chạy trong mạng.",
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        const url = URL.createObjectURL(blob);
        urlRef.current = url;
        setPlaybackUrl(url);
        stream.getTracks().forEach((t) => t.stop());
      };

      recorder.start();
      mediaRef.current = recorder;
      setRecording(true);
    } catch {
      setError("Không dùng được micro. Kiểm tra quyền truy cập của trình duyệt.");
    }
  }

  function stop() {
    mediaRef.current?.stop();
    setRecording(false);
  }

  return (
    <div className={compact ? "min-w-0 flex-1" : undefined}>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={recording ? stop : start}
          title={recording ? "Dừng ghi" : "Ghi âm"}
          className={[
            "flex shrink-0 items-center justify-center rounded-full text-white transition",
            compact ? "h-7 w-7" : "h-8 w-8",
            recording
              ? "animate-pulse bg-[var(--cp-danger)]"
              : "bg-[var(--cp-text-muted)] hover:bg-[var(--cp-text)]",
          ].join(" ")}
        >
          {recording ? (
            <span className="text-[10px] leading-none">■</span>
          ) : (
            <span className="text-xs leading-none">●</span>
          )}
        </button>

        {playbackUrl ? (
          <audio
            controls
            src={playbackUrl}
            className={compact ? "h-7 min-w-0 flex-1" : "h-8 min-w-0 flex-1"}
          />
        ) : (
          <span className="text-[11px] text-[var(--cp-text-muted)]">
            {recording ? "Đang ghi…" : compact ? "Ghi âm" : "Chưa ghi âm"}
          </span>
        )}
      </div>

      {error && (
        <p className="mt-1 text-[11px] text-[var(--cp-danger)]">{error}</p>
      )}
    </div>
  );
}
