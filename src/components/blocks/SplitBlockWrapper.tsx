"use client";

import { useEffect, useRef, useState } from "react";
import type { BlockDto } from "@/lib/types";
import { hitTestSegment, type SegmentHit } from "./segmentHitTest";

interface Props {
  block: BlockDto;
  /** Gọi khi thả chuột ở một vị trí hợp lệ */
  onMoveTo: (blockId: number, page: number, yPct: number) => void;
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
  children,
}: Props) {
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
      if (target) onMoveTo(block.id, target.page, target.yPct);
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
    <div className="bg-[#faf3e3] px-4 pb-1 pt-2">
      <div className="flex items-center gap-3 text-[11px] text-[var(--cp-text-muted)]">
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

        <span>Cắt trang {block.anchorPage} tại</span>
        <span className="tabular-nums">{Math.round(block.posYPct ?? 50)}%</span>

        {dragging && (
          <span className="text-[var(--cp-primary)]">
            Rê chuột tới chỗ mới rồi thả
          </span>
        )}
      </div>

      {/* Trong lúc kéo thì giấu nội dung ô đi. Ô bài tập rất cao, để nguyên
          thì phần trang bên dưới bị đẩy ra xa cả màn hình và không tài nào
          kéo xuống dưới được — đó là lý do trước đây chỉ kéo lên được. */}
      <div style={{ display: dragging ? "none" : undefined }}>{children}</div>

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
          {hit
            ? `Thả vào trang ${hit.page} · ${Math.round(hit.yPct)}%`
            : "Đưa chuột vào một trang"}
        </div>
      )}
    </div>
  );
}
