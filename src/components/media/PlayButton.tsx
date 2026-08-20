"use client";

import { useEffect, useRef, useState } from "react";

interface Props {
  src: string;
  className?: string;
}

/**
 * Nút phát âm thanh gọn nhất có thể: bấm để nghe, bấm nữa để dừng.
 *
 * Dùng cho dạng "Nghe và nhắc lại". Dạng đó xếp nhiều thẻ cạnh nhau, mỗi thẻ
 * một đoạn âm thanh ngắn vài giây, nên trình phát đầy đủ với thanh chạy, tua
 * ±5 giây, chọn tốc độ và âm lượng chiếm chỗ hơn cả nội dung thẻ mà chẳng ai
 * dùng tới. Các dạng khác giữ nguyên trình phát đầy đủ — ở đó đoạn âm thanh
 * dài, tua đi tua lại là chuyện thường xuyên.
 */
export default function PlayButton({ src, className }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;

    const onEnd = () => setPlaying(false);
    el.addEventListener("ended", onEnd);
    el.addEventListener("pause", onEnd);
    return () => {
      el.removeEventListener("ended", onEnd);
      el.removeEventListener("pause", onEnd);
    };
  }, [src]);

  function toggle() {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.currentTime = 0;
      el.play();
      setPlaying(true);
    } else {
      el.pause();
      setPlaying(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      title={playing ? "Dừng" : "Nghe"}
      className={[
        "flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium transition",
        playing
          ? "bg-[var(--cp-primary)] text-white"
          : "bg-[var(--cp-primary-soft)] text-[var(--cp-primary)] hover:bg-[var(--cp-primary)] hover:text-white",
        className ?? "",
      ].join(" ")}
    >
      <audio ref={audioRef} src={src} preload="metadata" />
      <span className="leading-none">{playing ? "❚❚" : "▶"}</span>
      {playing ? "Đang phát" : "Nghe"}
    </button>
  );
}
