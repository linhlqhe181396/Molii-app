"use client";

import { useEffect, useRef, useState } from "react";
import type { PdfDocumentProxy } from "./pdfjs";

interface Props {
  doc: PdfDocumentProxy | null;
  pageNumber: number;
  /** Chiều rộng mong muốn tính bằng điểm ảnh. Trang tự co giãn theo. */
  width: number;
  /**
   * Chỉ hiện một lát cắt của trang, tính theo phần trăm chiều cao.
   * Dùng khi có ô bài tập chèn vào giữa trang: phần trên và phần dưới của
   * trang là hai lát cắt riêng, ô bài tập nằm kẹp giữa.
   */
  clipFromPct?: number;
  clipToPct?: number;
  /** Chỉ vẽ khi trang đã lọt vào tầm nhìn — tiết kiệm cho sách dày. */
  lazy?: boolean;
  className?: string;
}

/**
 * Vẽ một trang PDF ra thẻ canvas.
 *
 * Hai điểm cần lưu ý trong code này:
 *
 * 1. Vẽ theo tỉ lệ màn hình (devicePixelRatio). Màn hình Retina có mật độ
 *    điểm ảnh gấp đôi; nếu vẽ theo kích thước thường, chữ Hán sẽ mờ nhòe
 *    và học viên đọc rất mỏi mắt.
 *
 * 2. Hủy lần vẽ cũ trước khi vẽ lần mới. Kéo thay đổi kích thước cửa sổ sẽ
 *    kích hoạt vẽ lại liên tục; không hủy thì nhiều lần vẽ chồng lên nhau
 *    trên cùng một canvas và ảnh bị nhiễu.
 */
export default function PdfCanvas({
  doc,
  pageNumber,
  width,
  clipFromPct = 0,
  clipToPct = 100,
  lazy = true,
  className,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const renderTaskRef = useRef<{ cancel(): void } | null>(null);

  const [visible, setVisible] = useState(!lazy);
  const [ratio, setRatio] = useState<number | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!lazy || visible) return;
    const el = wrapRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "800px 0px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [lazy, visible]);

  useEffect(() => {
    if (!doc || !visible || width <= 0) return;

    let cancelled = false;

    (async () => {
      try {
        const page = await doc.getPage(pageNumber);
        if (cancelled) return;

        const base = page.getViewport({ scale: 1 });
        setRatio(base.height / base.width);

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: (width / base.width) * dpr });

        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;

        renderTaskRef.current?.cancel();
        const task = page.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = task;

        await task.promise;
      } catch (e) {
        const name = (e as { name?: string })?.name;
        if (!cancelled && name !== "RenderingCancelledException") {
          console.error(`[PdfCanvas] Lỗi khi vẽ trang ${pageNumber}:`, e);
          setError(true);
        }
      }
    })();

    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
      renderTaskRef.current = null;
    };
  }, [doc, pageNumber, width, visible]);

  // Chiều cao thật của cả trang. Trước khi biết tỉ lệ, tạm dùng khổ A4 để
  // giữ chỗ, tránh nội dung bên dưới nhảy lên nhảy xuống lúc trang đang vẽ.
  const fullHeight = ratio ? width * ratio : width * 1.414;

  const from = Math.max(0, Math.min(100, clipFromPct));
  const to = Math.max(from, Math.min(100, clipToPct));
  const isClipped = from > 0 || to < 100;

  const visibleHeight = ((to - from) / 100) * fullHeight;
  const offsetTop = (from / 100) * fullHeight;

  return (
    <div
      ref={wrapRef}
      className={className}
      // Đánh dấu để lát cắt bên ngoài đo được chiều cao thật của trang,
      // từ đó biết ô bài tập có thò ra ngoài mép trang hay không.
      data-canvas-box="1"
      style={{
        width,
        height: Math.round(visibleHeight),
        background: "#fff",
        overflow: "hidden",
        position: "relative",
      }}
    >
      {error ? (
        <div className="flex h-full items-center justify-center text-sm text-[var(--cp-danger)]">
          Không hiển thị được trang {pageNumber}
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          className="block"
          style={
            isClipped
              ? { position: "absolute", top: -Math.round(offsetTop), left: 0 }
              : undefined
          }
        />
      )}
    </div>
  );
}
