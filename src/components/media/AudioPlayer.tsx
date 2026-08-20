"use client";

import { useEffect, useRef, useState } from "react";

interface Props {
  src: string;
  /** Nhỏ gọn hơn, dùng khi nằm trong ô bài tập */
  compact?: boolean;
  className?: string;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Trình phát âm thanh có chỉnh tốc độ và âm lượng.
 *
 * Tự viết thay vì dùng thẻ audio mặc định của trình duyệt vì hai lý do: mỗi
 * trình duyệt hiển thị một kiểu khác nhau, và quan trọng hơn là chỉnh tốc độ
 * phát — thứ học viên luyện nghe cần dùng liên tục — thường bị giấu trong
 * menu chuột phải, nhiều người không biết là có.
 */
export default function AudioPlayer({ src, compact, className }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [volume, setVolume] = useState(1);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;

    const onTime = () => setCurrent(el.currentTime);
    const onMeta = () => {
      setDuration(el.duration);
      setReady(true);
    };
    const onEnd = () => setPlaying(false);

    el.addEventListener("timeupdate", onTime);
    el.addEventListener("loadedmetadata", onMeta);
    el.addEventListener("ended", onEnd);
    return () => {
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("loadedmetadata", onMeta);
      el.removeEventListener("ended", onEnd);
    };
  }, [src]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  function toggle() {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.play();
      setPlaying(true);
    } else {
      el.pause();
      setPlaying(false);
    }
  }

  function seek(value: number) {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = value;
    setCurrent(value);
  }

  function jump(delta: number) {
    const el = audioRef.current;
    if (!el) return;
    seek(Math.max(0, Math.min(duration || 0, el.currentTime + delta)));
  }

  const progress = duration > 0 ? (current / duration) * 100 : 0;

  return (
    <div
      className={[
        "rounded-xl border border-[var(--cp-border)] bg-white",
        compact ? "px-2.5 py-2" : "px-3 py-2.5",
        className ?? "",
      ].join(" ")}
    >
      <audio ref={audioRef} src={src} preload="metadata" />

      {/* HÀNG TRÊN — nút phát, thanh chạy, thời gian.
          Trước đây nhồi cả tốc độ và âm lượng vào cùng một hàng. Ô bài tập
          hẹp lại là chúng tràn ra và đè lên số giây. Tách hai hàng thì hẹp
          cỡ nào cũng không chồng nhau. */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={toggle}
          disabled={!ready}
          title={playing ? "Tạm dừng" : "Phát"}
          className={[
            "flex shrink-0 items-center justify-center rounded-full text-white transition disabled:opacity-40",
            compact ? "h-8 w-8" : "h-9 w-9",
            "bg-[var(--cp-primary)] hover:bg-[var(--cp-primary-hover)]",
          ].join(" ")}
        >
          {playing ? (
            <span className="text-sm leading-none">❚❚</span>
          ) : (
            <span className="ml-0.5 text-sm leading-none">▶</span>
          )}
        </button>

        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={current}
          onChange={(e) => seek(Number(e.target.value))}
          className="cp-range min-w-0 flex-1"
          style={
            {
              "--cp-progress": `${progress}%`,
            } as React.CSSProperties
          }
        />

        <span className="shrink-0 text-[11px] tabular-nums text-[var(--cp-text-muted)]">
          {formatTime(current)} / {formatTime(duration)}
        </span>
      </div>

      {/* HÀNG DƯỚI — tua nhanh, tốc độ, âm lượng. Tự xuống dòng khi hẹp. */}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => jump(-5)}
            title="Lùi 5 giây"
            className="rounded-md px-1.5 py-0.5 text-xs text-[var(--cp-text-muted)] hover:bg-[#faf3e3]"
          >
            ↺5
          </button>
          <button
            type="button"
            onClick={() => jump(5)}
            title="Tiến 5 giây"
            className="rounded-md px-1.5 py-0.5 text-xs text-[var(--cp-text-muted)] hover:bg-[#faf3e3]"
          >
            5↻
          </button>
        </div>

        <select
          value={speed}
          onChange={(e) => setSpeed(Number(e.target.value))}
          title="Tốc độ phát"
          className="shrink-0 rounded-md border border-[var(--cp-border)] bg-white px-1.5 py-0.5 text-xs"
        >
          {SPEEDS.map((sp) => (
            <option key={sp} value={sp}>
              {sp}×
            </option>
          ))}
        </select>

        <div
          className="flex min-w-[86px] flex-1 items-center gap-1"
          title="Âm lượng"
        >
          <button
            type="button"
            onClick={() => setVolume((v) => (v === 0 ? 1 : 0))}
            title={volume === 0 ? "Bật tiếng" : "Tắt tiếng"}
            className="shrink-0 text-xs"
          >
            {volume === 0 ? "🔇" : "🔊"}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="min-w-0 max-w-[110px] flex-1"
          />
        </div>
      </div>
    </div>
  );
}
