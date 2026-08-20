"use client";

import { useEffect, useRef, useState } from "react";

export interface BlockSize {
  widthPct: number;
  /** null = cao bao nhiêu tùy nội dung */
  heightPx: number | null;
}

interface Props {
  size: BlockSize;
  minWidthPct?: number;
  minHeightPx?: number;
  /** Bề rộng thật (điểm ảnh) của khung được coi là 100% */
  containerWidth: () => number;
  /** Chiều cao thật của ô ngay lúc bắt đầu kéo */
  currentHeight: () => number;
  /**
   * Gọi liên tục trong lúc kéo, và một lần nữa khi thả tay.
   *
   * final = false nghĩa là mới chỉ kéo dở, chỉ cần vẽ lại. final = true là
   * lúc ghi xuống máy chủ.
   *
   * CỐ Ý KHÔNG giữ kích cỡ tạm bên trong tay nắm này. Trước đây tay nắm tự
   * giữ một bản "đang kéo dở" rồi xóa đi khi thả tay, và chỉ cần bản chính
   * chưa kịp cập nhật là ô nảy ngay về số cũ. Một nguồn dữ liệu duy nhất thì
   * không có gì để lệch.
   */
  onResize: (size: BlockSize, final: boolean) => void;
  /** Mép phải đổi bề rộng, mép dưới đổi chiều cao, góc đổi cả hai */
  variant: "edge" | "bottom" | "corner";
}

/**
 * Tay nắm để kéo giãn ô bài tập.
 *
 * Thay cho thanh trượt trong thanh công cụ. Thanh trượt buộc phải nhìn vào
 * một chỗ khác với chỗ đang thay đổi, còn kéo thẳng mép ô thì tay ở đâu mắt
 * ở đó.
 *
 * Bề rộng lưu theo PHẦN TRĂM khung trang, chiều cao lưu theo ĐIỂM ẢNH. Bề
 * rộng phải theo phần trăm để ô không lệch chỗ khi phóng to thu nhỏ trang;
 * còn chiều cao thì phần trăm của trang là con số vô nghĩa, vì cái quyết
 * định chiều cao là nội dung bên trong chứ không phải trang.
 *
 * Trong lúc kéo chỉ vẽ lại tại chỗ, thả tay mới ghi xuống máy chủ — nếu ghi
 * theo từng điểm ảnh chuột đi qua thì một cú kéo sinh ra hàng trăm lượt lưu.
 *
 * Bấm đúp vào tay nắm mép dưới hoặc góc để trả chiều cao về tự động.
 */
export default function ResizeGrip({
  size,
  minWidthPct = 25,
  minHeightPx = 80,
  containerWidth,
  currentHeight,
  onResize,
  variant,
}: Props) {
  const [dragging, setDragging] = useState(false);
  const startRef = useRef({ x: 0, y: 0, widthPct: 100, heightPx: 0, box: 1 });
  const latestRef = useRef<BlockSize>(size);

  const changesWidth = variant === "edge" || variant === "corner";
  const changesHeight = variant === "bottom" || variant === "corner";

  useEffect(() => {
    if (!dragging) return;

    function onMove(e: MouseEvent) {
      const s = startRef.current;

      const widthPct = changesWidth
        ? Math.max(
            minWidthPct,
            Math.min(
              100,
              Math.round(s.widthPct + ((e.clientX - s.x) / s.box) * 100),
            ),
          )
        : s.widthPct;

      const heightPx = changesHeight
        ? Math.max(minHeightPx, Math.round(s.heightPx + (e.clientY - s.y)))
        : latestRef.current.heightPx;

      latestRef.current = { widthPct, heightPx };
      onResize(latestRef.current, false);
    }

    function onUp() {
      setDragging(false);
      onResize(latestRef.current, true);
    }

    document.body.style.userSelect = "none";
    document.body.style.cursor =
      variant === "corner"
        ? "nwse-resize"
        : variant === "bottom"
          ? "ns-resize"
          : "ew-resize";
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);

    return () => {
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
  }, [
    dragging,
    changesWidth,
    changesHeight,
    minWidthPct,
    minHeightPx,
    onResize,
    variant,
  ]);

  function start(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    startRef.current = {
      x: e.clientX,
      y: e.clientY,
      widthPct: size.widthPct,
      // Chưa từng kéo chiều cao thì lấy chiều cao đang hiển thị làm mốc, để
      // ô không giật nảy lên ngay ở điểm ảnh đầu tiên của cú kéo.
      heightPx: size.heightPx ?? currentHeight(),
      box: Math.max(1, containerWidth()),
    };
    latestRef.current = { ...size };
    setDragging(true);
  }

  /** Bấm đúp: trả chiều cao về tự động theo nội dung. */
  function resetHeight(e: React.MouseEvent) {
    if (!changesHeight) return;
    e.preventDefault();
    e.stopPropagation();
    onResize({ widthPct: size.widthPct, heightPx: null }, true);
  }

  const visible = dragging
    ? "opacity-100"
    : "opacity-0 group-hover/box:opacity-100";

  if (variant === "corner") {
    return (
      <span
        onMouseDown={start}
        onDoubleClick={resetHeight}
        title="Kéo góc để đổi cả bề rộng lẫn chiều cao · bấm đúp để trả chiều cao về tự động"
        className={`absolute -bottom-1 -right-1 z-20 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border-2 border-white bg-[var(--cp-primary)] shadow transition-opacity ${visible}`}
      />
    );
  }

  if (variant === "bottom") {
    return (
      <span
        onMouseDown={start}
        onDoubleClick={resetHeight}
        title="Kéo mép dưới để đổi chiều cao · bấm đúp để trả về tự động"
        className={`absolute -bottom-1 left-0 right-0 z-20 flex h-2.5 cursor-ns-resize items-center justify-center transition-opacity ${visible}`}
      >
        <span className="h-1.5 w-10 rounded-full bg-[var(--cp-primary)] shadow" />
      </span>
    );
  }

  return (
    <span
      onMouseDown={start}
      title="Kéo mép phải để đổi bề rộng"
      className={`absolute -right-1 top-0 z-20 flex h-full w-2.5 cursor-ew-resize items-center justify-center transition-opacity ${visible}`}
    >
      <span className="h-10 w-1.5 rounded-full bg-[var(--cp-primary)] shadow" />
    </span>
  );
}
