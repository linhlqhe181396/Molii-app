"use client";

import { useEffect, useRef, useState } from "react";
import type { BlockDto } from "@/lib/types";
import { hitTestSegment } from "./segmentHitTest";

interface Props {
  block: BlockDto;
  /** Lát cắt của trang mà ô này đang nằm trong */
  segFrom: number;
  segTo: number;
  /** Thả chuột ở vị trí hợp lệ — có thể là trang khác */
  onMoved: (
    blockId: number,
    page: number,
    posXPct: number,
    posYPct: number,
  ) => void;
  onResized: (blockId: number, widthPct: number) => void;
  children: React.ReactNode;
}

/** Hai hình chữ nhật có chạm nhau không. Chừa 2px để không dính sát mép. */
function overlaps(
  a: { left: number; top: number; right: number; bottom: number },
  b: DOMRect,
): boolean {
  return !(
    a.right <= b.left + 2 ||
    a.left >= b.right - 2 ||
    a.bottom <= b.top + 2 ||
    a.top >= b.bottom - 2
  );
}

/**
 * Bọc một ô bài tập kiểu "đè", cho phép kéo để di chuyển.
 *
 * Trong lúc kéo, ô bài tập tách khỏi trang và bay theo con trỏ (định vị theo
 * màn hình). Nhờ vậy kéo được sang trang khác, qua cả ranh giới giữa hai
 * trang — cách cũ định vị theo lát cắt nên tới mép trang là kẹt lại.
 *
 * Khi thả, hệ thống dò xem con trỏ đang ở trang nào, độ cao bao nhiêu, rồi
 * mới lưu. Nếu chỗ thả chồng lên ô bài tập khác thì không nhận, ô quay về
 * chỗ cũ.
 */
export default function OverlayBlock({
  block,
  segFrom,
  segTo,
  onMoved,
  onResized,
  children,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const grabRef = useRef({ dx: 0, dy: 0, w: 0, h: 0 });
  const [drag, setDrag] = useState<{ left: number; top: number } | null>(null);
  const [blocked, setBlocked] = useState(false);
  const dragRef = useRef<{ left: number; top: number } | null>(null);

  const segHeight = Math.max(0.01, segTo - segFrom);
  const widthPct = block.widthPct ?? 60;

  // Cạnh trái xa nhất mà ô vẫn nằm trọn trong trang
  const maxLeftPct = Math.max(0, 100 - widthPct);
  const leftPct = Math.min(block.posXPct ?? 10, maxLeftPct);

  useEffect(() => {
    if (!drag) return;

    const el = ref.current;
    if (!el) return;

    const pageEl = el.closest("[data-page]");
    const others = Array.from(
      document.querySelectorAll<HTMLElement>("[data-overlay-block]"),
    ).filter((n) => n !== el && n.closest("[data-page]") === pageEl);

    function onMove(e: MouseEvent) {
      const next = {
        left: e.clientX - grabRef.current.dx,
        top: e.clientY - grabRef.current.dy,
      };
      dragRef.current = next;
      setDrag(next);

      const candidate = {
        left: next.left,
        top: next.top,
        right: next.left + grabRef.current.w,
        bottom: next.top + grabRef.current.h,
      };
      setBlocked(
        others.some((o) => overlaps(candidate, o.getBoundingClientRect())),
      );
    }

    function onUp() {
      const pos = dragRef.current;
      setDrag(null);
      setBlocked(false);
      if (!pos) return;

      const candidate = {
        left: pos.left,
        top: pos.top,
        right: pos.left + grabRef.current.w,
        bottom: pos.top + grabRef.current.h,
      };

      // Chỗ thả chồng lên ô khác thì bỏ qua, giữ nguyên vị trí cũ
      const clashes = Array.from(
        document.querySelectorAll<HTMLElement>("[data-overlay-block]"),
      )
        .filter((n) => n !== el)
        .some((o) => overlaps(candidate, o.getBoundingClientRect()));
      if (clashes) return;

      // Dò theo góc trên bên trái của ô, lệch vào trong vài điểm ảnh cho chắc
      const hit = hitTestSegment(pos.left + 4, pos.top + 4);
      if (!hit) return;

      // Chặn mép phải: cạnh trái cộng chiều rộng không được vượt quá 100%.
      // Nếu không, phần thò ra ngoài trang bị cắt mất — mép trái thì đã tự
      // chặn ở 0 nên không gặp lỗi này.
      const maxX = Math.max(0, 100 - widthPct);

      onMoved(
        block.id,
        hit.page,
        Math.max(0, Math.min(maxX, hit.xPct)),
        // Không cho chạm đúng 100 — mốc đó không thuộc lát cắt nào và ô sẽ
        // biến mất khỏi màn hình.
        Math.max(0, Math.min(99, hit.yPct)),
      );
    }

    document.body.style.userSelect = "none";
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    return () => {
      document.body.style.userSelect = "";
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
  }, [drag !== null, block.id, widthPct, onMoved]); // eslint-disable-line react-hooks/exhaustive-deps

  const topInSegment = (((block.posYPct ?? 10) - segFrom) / segHeight) * 100;

  const style: React.CSSProperties = drag
    ? {
        position: "fixed",
        left: drag.left,
        top: drag.top,
        width: grabRef.current.w,
        zIndex: 60,
        boxShadow: "0 12px 34px rgba(0,0,0,.28)",
        opacity: blocked ? 0.55 : 1,
        outline: blocked ? "2px solid var(--cp-danger)" : undefined,
      }
    : {
        position: "absolute",
        left: `${leftPct}%`,
        top: `${topInSegment}%`,
        width: `${widthPct}%`,
        zIndex: 10,
        boxShadow: "0 2px 10px rgba(0,0,0,.12)",
      };

  return (
    <div ref={ref} data-overlay-block="1" style={style}>
      <div className="flex items-center gap-2 rounded-t-lg bg-[var(--cp-primary)] px-2 py-1 text-[11px] text-white">
        <span
          onMouseDown={(e) => {
            e.preventDefault();
            const el = ref.current;
            if (!el) return;
            const r = el.getBoundingClientRect();
            grabRef.current = {
              dx: e.clientX - r.left,
              dy: e.clientY - r.top,
              w: r.width,
              h: r.height,
            };
            const start = { left: r.left, top: r.top };
            dragRef.current = start;
            setDrag(start);
          }}
          className="cursor-move select-none"
          title="Kéo để di chuyển, thả được sang trang khác"
        >
          ✥ Kéo để đặt vị trí
        </span>

        {blocked && (
          <span className="rounded bg-white/20 px-1.5">Chỗ này đã có ô khác</span>
        )}

        <span className="ml-auto flex items-center gap-1">
          <span className="opacity-80">Rộng</span>
          <input
            type="range"
            min={20}
            max={100}
            step={5}
            value={widthPct}
            onChange={(e) => onResized(block.id, Number(e.target.value))}
            title="Nới rộng quá thì ô tự dịch sang trái để không lòi ra ngoài trang" 
            className="w-20"
          />
          <span className="w-8 tabular-nums">{widthPct}%</span>
        </span>
      </div>

      {children}
    </div>
  );
}
