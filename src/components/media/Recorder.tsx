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
export default function Recorder() {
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
    <div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={recording ? stop : start}
          title={recording ? "Dừng ghi" : "Ghi âm"}
          className={[
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white transition",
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
          <audio controls src={playbackUrl} className="h-8 min-w-0 flex-1" />
        ) : (
          <span className="text-[11px] text-[var(--cp-text-muted)]">
            {recording ? "Đang ghi…" : "Chưa ghi âm"}
          </span>
        )}
      </div>

      {error && (
        <p className="mt-1 text-[11px] text-[var(--cp-danger)]">{error}</p>
      )}
    </div>
  );
}
