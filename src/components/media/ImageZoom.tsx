"use client";

import { useEffect, useState } from "react";

interface Props {
  src: string;
  alt?: string;
  className?: string;
  /**
   * Tỉ lệ khung ảnh. Mặc định 1 là khung vuông.
   *
   * Mọi ảnh đều được đặt vào cùng một khung, bất kể ảnh gốc ngang hay dọc,
   * to hay nhỏ. Nhờ vậy các ô bài tập xếp cạnh nhau không cái cao cái thấp
   * so le, và một tấm ảnh dựng đứng không đẩy hết nội dung phía dưới ra
   * khỏi màn hình.
   */
  aspect?: number;
}

/**
 * Ảnh bấm vào để phóng to.
 *
 * Ảnh trong giáo trình thường là hội thoại hoặc hình minh họa có chữ Hán nhỏ.
 * Đặt vừa khung thì không đọc nổi, đặt to thì chiếm hết trang. Bấm để mở
 * toàn màn hình là cách gọn nhất.
 */
export default function ImageZoom({
  src,
  alt,
  className,
  aspect = 1,
}: Props) {
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    if (!open) return;

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "+" || e.key === "=") setScale((s) => Math.min(4, s + 0.25));
      if (e.key === "-") setScale((s) => Math.max(0.5, s - 0.25));
    }

    // Khóa cuộn nền, nếu không trang phía sau vẫn trôi khi lăn chuột
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setScale(1);
          setOpen(true);
        }}
        title="Bấm để phóng to"
        style={{ aspectRatio: String(aspect) }}
        className={[
          "group relative block w-full overflow-hidden rounded-lg border border-[var(--cp-border)] bg-[#faf7ef] transition hover:border-[var(--cp-primary)]",
          className ?? "",
        ].join(" ")}
      >
        {/* object-contain: ảnh thu nhỏ cho vừa khung theo chiều nào chật
            hơn, KHÔNG kéo giãn. Chiều còn lại chừa nền hai bên. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt ?? ""}
          className="absolute inset-0 h-full w-full object-contain"
        />
        <span className="pointer-events-none absolute right-1.5 top-1.5 rounded-md bg-black/55 px-1.5 py-0.5 text-[11px] text-white opacity-0 transition group-hover:opacity-100">
          Phóng to
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[100] flex flex-col bg-black/85"
          onClick={() => setOpen(false)}
        >
          <div
            className="flex shrink-0 items-center gap-2 px-4 py-2.5 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-sm opacity-80">{alt}</span>
            <span className="flex-1" />

            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.5, s - 0.25))}
              className="rounded-md px-2.5 py-1 text-lg leading-none hover:bg-white/15"
              title="Thu nhỏ"
            >
              −
            </button>
            <span className="w-14 text-center text-sm tabular-nums">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(4, s + 0.25))}
              className="rounded-md px-2.5 py-1 text-lg leading-none hover:bg-white/15"
              title="Phóng to"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => setScale(1)}
              className="rounded-md px-2.5 py-1 text-xs hover:bg-white/15"
            >
              Vừa khung
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="ml-2 rounded-md px-2.5 py-1 text-lg leading-none hover:bg-white/15"
              title="Đóng (Esc)"
            >
              ×
            </button>
          </div>

          <div className="cp-scroll flex-1 overflow-auto p-4">
            <div className="flex min-h-full items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={alt ?? ""}
                onClick={(e) => e.stopPropagation()}
                style={{ transform: `scale(${scale})`, transformOrigin: "center" }}
                className="max-h-[85vh] max-w-full cursor-default transition-transform"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
