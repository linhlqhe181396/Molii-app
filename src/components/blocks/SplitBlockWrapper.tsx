"use client";

import { useEffect, useRef, useState } from "react";
import type { BlockDto } from "@/lib/types";
import { hitTestSegment, type SegmentHit } from "./segmentHitTest";
import ResizeGrip, { type BlockSize } from "./ResizeGrip";

interface Props {
  block: BlockDto;
  /** Gọi khi thả chuột ở một vị trí hợp lệ */
  onMoveTo: (blockId: number, page: number, yPct: number) => void;
  /** Đổi kích cỡ ô. Dùng chung dữ liệu với ô kiểu đè. */
  onResized: (blockId: number, size: BlockSize, final: boolean) => void;
  children: React.ReactNode;
}

/**
 * Bọc một ô bài tập kiểu "chèn", cho phép kéo sang vị trí cắt khác.
 *
 * Ô kiểu chèn nằm trong dòng chảy nội dung nên không kéo trực tiếp được như
 * ô kiểu đè. Thay vào đó: cầm thanh tay nắm, rê chuột tới chỗ mới, một nhãn
 * nhỏ bám theo con trỏ cho biết sẽ thả vào trang nào và ở độ cao nào. Thả
 * chuột là ô nhảy tới đó.
 *
 * Kéo được sang cả trang khác trong cùng đầu mục.
 */
export default function SplitBlockWrapper({
  block,
  onMoveTo,
  onResized,
  children,
}: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  // Ô chèn mặc định chiếm trọn bề ngang trang
  const size: BlockSize = {
    widthPct: block.widthPct ?? 100,
    heightPx: block.heightPx ?? null,
  };
  const widthPct = size.widthPct;
  const [dragging, setDragging] = useState(false);
  const [hit, setHit] = useState<SegmentHit | null>(null);
  const cursorRef = useRef({ x: 0, y: 0 });
  const [, forceRender] = useState(0);

  useEffect(() => {
    if (!dragging) return;

    function onMove(e: MouseEvent) {
      cursorRef.current = { x: e.clientX, y: e.clientY };
      setHit(hitTestSegment(e.clientX, e.clientY));
      forceRender((n) => n + 1);
    }

    function onUp() {
      setDragging(false);
      const target = hitTestSegment(cursorRef.current.x, cursorRef.current.y);
      if (target) {
        // Ép vị trí nằm trong đúng lát vừa thả vào. Rơi trúng mép của một
        // vết cắt thì chỗ đó đã bị giấu đi, ô sẽ không hiện ra ở nơi mình
        // vừa thả.
        const y = Math.max(
          target.segFrom,
          Math.min(target.segTo - 0.01, target.yPct),
        );
        onMoveTo(block.id, target.page, y);
      }
      setHit(null);
    }

    document.body.style.userSelect = "none";
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    return () => {
      document.body.style.userSelect = "";
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
  }, [dragging, block.id, onMoveTo]);

  return (
    // Cùng lề, cùng nền với bên màn hình học viên (px-4 py-2, nền trắng), để
    // ô bài tập chiếm đúng bấy nhiêu chỗ trong dải cuộn ở cả hai bên. Thanh
    // công cụ treo lên phía trên, KHÔNG nằm trong dòng chảy — nếu để nó chiếm
    // chỗ thì mọi thứ phía dưới bị đẩy xuống ở màn hình soạn mà không đẩy ở
    // màn hình học, và admin căn kiểu gì cũng lệch.
    <div className="relative bg-white px-4 py-2">
      <div className="absolute -top-1 left-4 right-4 z-20 flex items-center gap-3 rounded-md bg-[#faf3e3] px-2 py-0.5 text-[11px] text-[var(--cp-text-muted)] shadow-sm">
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            cursorRef.current = { x: e.clientX, y: e.clientY };
            setDragging(true);
          }}
          className={[
            "cursor-move select-none rounded px-1.5 py-0.5 transition",
            dragging
              ? "bg-[var(--cp-primary)] text-white"
              : "hover:bg-[#f0e3c6]",
          ].join(" ")}
          title="Kéo để đổi vị trí cắt, kéo được sang trang khác"
        >
          ✥ Kéo để đổi chỗ
        </button>

        {dragging && (
          <span className="text-[var(--cp-primary)]">
            Rê chuột tới chỗ mới rồi thả
          </span>
        )}

        <span
          className="ml-auto shrink-0 tabular-nums"
          title="Kéo mép phải, mép dưới hoặc góc của ô để đổi cỡ"
        >
          {widthPct}%
          {size.heightPx != null && ` · ${size.heightPx}px`}
        </span>
      </div>

      {/* Trong lúc kéo thì giấu nội dung ô đi. Ô bài tập rất cao, để nguyên
          thì phần trang bên dưới bị đẩy ra xa cả màn hình và không tài nào
          kéo xuống dưới được — đó là lý do trước đây chỉ kéo lên được. */}
      {/* Ảnh bên trong rộng 100% của ô nên co giãn theo, không cần chỉnh
          riêng từng cái. */}
      <div
        ref={boxRef}
        className="group/box relative"
        style={{
          display: dragging ? "none" : undefined,
          width: `${widthPct}%`,
        }}
      >
        {/* Kéo chiều cao thì nội dung dài hơn sẽ cuộn trong ô, không bị cắt
            mất. Chưa kéo lần nào thì ô tự cao theo nội dung như cũ. */}
        <div
          ref={bodyRef}
          className={size.heightPx != null ? "cp-scroll overflow-y-auto" : ""}
          style={{ height: size.heightPx ?? undefined }}
        >
          {children}
        </div>

        {(["edge", "bottom", "corner"] as const).map((variant) => (
          <ResizeGrip
            key={variant}
            variant={variant}
            size={size}
            minWidthPct={30}
            containerWidth={() => boxRef.current?.parentElement?.clientWidth ?? 1}
            currentHeight={() => bodyRef.current?.offsetHeight ?? 200}
            onResize={(next, final) => onResized(block.id, next, final)}
          />
        ))}
      </div>

      {dragging && (
        <div className="rounded-lg border-2 border-dashed border-[var(--cp-primary)] py-3 text-center text-xs text-[var(--cp-primary)]">
          Đang di chuyển ô bài tập…
        </div>
      )}

      {/* Nhãn bám theo con trỏ trong lúc kéo */}
      {dragging && (
        <div
          className="pointer-events-none fixed z-50 rounded-md bg-[var(--cp-text)] px-2 py-1 text-[11px] text-white shadow-lg"
          style={{
            left: cursorRef.current.x + 14,
            top: cursorRef.current.y + 14,
          }}
        >
          {hit ? "Thả vào đây" : "Đưa chuột vào giáo trình"}
        </div>
      )}
    </div>
  );
}
