"use client";

import { useEffect, useRef, useState } from "react";
import type { BlockDto } from "@/lib/types";
import { hitTestSegment } from "./segmentHitTest";
import ResizeGrip, { type BlockSize } from "./ResizeGrip";

interface Props {
  block: BlockDto;
  /** Lát cắt của trang mà ô này đang nằm trong */
  segFrom: number;
  /**
   * Vị trí theo chiều dọc đã được nắn ra khỏi vùng đã cắt.
   *
   * Không đọc thẳng block.posYPct nữa: sau khi cắt trang, giá trị lưu trong
   * cơ sở dữ liệu có thể rơi đúng vào khoảng đã bị giấu đi, và ô bài tập sẽ
   * nằm ở một chỗ không ai nhìn thấy.
   */
  yPct: number;
  segTo: number;
  /** Thả chuột ở vị trí hợp lệ — có thể là trang khác */
  onMoved: (
    blockId: number,
    page: number,
    posXPct: number,
    posYPct: number,
  ) => void;
  onResized: (blockId: number, size: BlockSize, final: boolean) => void;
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
  yPct,
  segTo,
  onMoved,
  onResized,
  children,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const grabRef = useRef({ dx: 0, dy: 0, w: 0, h: 0 });
  const [drag, setDrag] = useState<{ left: number; top: number } | null>(null);
  const [blocked, setBlocked] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ left: number; top: number } | null>(null);

  const segHeight = Math.max(0.01, segTo - segFrom);
  const size: BlockSize = {
    widthPct: block.widthPct ?? 60,
    heightPx: block.heightPx ?? null,
  };
  const widthPct = size.widthPct;

  // Cạnh trái xa nhất mà ô vẫn nằm trọn trong trang
  const maxLeftPct = Math.max(0, 100 - widthPct);
  const leftPct = Math.min(block.posXPct ?? 10, maxLeftPct);

  useEffect(() => {
    if (!drag) return;

    const el = ref.current;
    if (!el) return;

    /**
     * Những ô bài tập khác trên TRANG ĐANG NHẮM TỚI.
     *
     * Phải tính lại theo từng lần di chuyển chứ không chốt một lần lúc bắt
     * đầu kéo: kéo sang trang khác thì "trang đang nhắm tới" đổi theo, mà
     * dùng danh sách của trang cũ sẽ chặn nhầm những chỗ hoàn toàn trống.
     */
    function othersOnPage(page: number): HTMLElement[] {
      return Array.from(
        document.querySelectorAll<HTMLElement>("[data-overlay-block]"),
      ).filter(
        (n) =>
          n !== el &&
          n.closest("[data-page]")?.getAttribute("data-page") === String(page),
      );
    }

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

      const hit = hitTestSegment(next.left + 4, next.top + 4);
      setBlocked(
        hit
          ? othersOnPage(hit.page).some((o) =>
              overlaps(candidate, o.getBoundingClientRect()),
            )
          : false,
      );
    }

    function onUp() {
      const pos = dragRef.current;
      setDrag(null);
      setBlocked(false);
      if (!pos) return;

      // Dò theo góc trên bên trái của ô, lệch vào trong vài điểm ảnh cho
      // chắc. Không tìm được thì thử tiếp bằng tâm của ô — kéo ra sát mép
      // dưới cùng của dải giáo trình hay gặp trường hợp này.
      const hit =
        hitTestSegment(pos.left + 4, pos.top + 4) ??
        hitTestSegment(
          pos.left + grabRef.current.w / 2,
          pos.top + grabRef.current.h / 2,
        );
      if (!hit) return;

      const candidate = {
        left: pos.left,
        top: pos.top,
        right: pos.left + grabRef.current.w,
        bottom: pos.top + grabRef.current.h,
      };

      // Chỗ thả chồng lên ô khác TRÊN CÙNG TRANG thì bỏ qua, giữ nguyên vị
      // trí cũ. Trước đây so với mọi ô của mọi trang, nên một ô nằm ở trang
      // khác mà tình cờ cùng vị trí trên màn hình cũng chặn mất cú thả.
      const clashes = Array.from(
        document.querySelectorAll<HTMLElement>("[data-overlay-block]"),
      )
        .filter(
          (n) =>
            n !== el &&
            n.closest("[data-page]")?.getAttribute("data-page") ===
              String(hit.page),
        )
        .some((o) => overlaps(candidate, o.getBoundingClientRect()));
      if (clashes) return;

      // Chặn mép phải: cạnh trái cộng chiều rộng không được vượt quá 100%.
      // Nếu không, phần thò ra ngoài trang bị cắt mất — mép trái thì đã tự
      // chặn ở 0 nên không gặp lỗi này.
      const maxX = Math.max(0, 100 - widthPct);

      // Giữ vị trí NẰM TRONG ĐÚNG LÁT vừa thả vào.
      //
      // Trước đây chặn cứng ở 99%. Sau khi có tính năng cắt trang thì con số
      // đó sai hẳn: trang bị cắt từ 30% trở xuống thì 99% nằm trong vùng đã
      // giấu đi, ô bài tập nhảy đi đâu mất. Lát cắt tự biết tầm của mình,
      // nên hỏi nó.
      const y = Math.max(
        hit.segFrom,
        Math.min(hit.segTo - 0.01, hit.yPct),
      );

      onMoved(
        block.id,
        hit.page,
        Math.max(0, Math.min(maxX, hit.xPct)),
        y,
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

  const topInSegment = ((yPct - segFrom) / segHeight) * 100;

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

  const gripProps = {
    size,
    // Khung chứa chính là lớp phủ của lát cắt, rộng đúng bằng trang
    containerWidth: () => ref.current?.parentElement?.clientWidth ?? 1,
    currentHeight: () => bodyRef.current?.offsetHeight ?? 200,
    onResize: (next: BlockSize, final: boolean) =>
      onResized(block.id, next, final),
  };

  return (
    <div ref={ref} data-overlay-block="1" className="group/box" style={style}>
      {/* Kéo mép hoặc góc để đổi cỡ. Ẩn khi không rê chuột vào ô cho đỡ rối. */}
      {!drag && (
        <>
          <ResizeGrip {...gripProps} variant="edge" />
          <ResizeGrip {...gripProps} variant="bottom" />
          <ResizeGrip {...gripProps} variant="corner" />
        </>
      )}

      {/* MỐC CĂN: mép trên của khung này chính là vị trí đã lưu. Học viên
          thấy nội dung bắt đầu đúng từ đây.

          Thanh công cụ vì thế phải nằm NGOÀI khung, treo lên phía trên. Trước
          đây nó nằm trong khung và đẩy nội dung xuống chừng 26 điểm ảnh, nên
          admin căn thẳng hàng trên màn hình của mình thì học viên lại thấy
          lệch xuống đúng bằng chiều cao thanh đó. */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-0 right-0 top-0 z-20 border-t border-dashed border-[var(--cp-primary)] opacity-0 group-hover/box:opacity-70"
      />

      <div className="absolute -top-[26px] left-0 right-0 flex items-center gap-2 rounded-t-lg bg-[var(--cp-primary)] px-2 py-1 text-[11px] text-white">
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

        <span
          className="ml-auto tabular-nums opacity-80"
          title="Kéo mép phải, mép dưới hoặc góc để đổi cỡ"
        >
          {widthPct}%
          {size.heightPx != null && ` · ${size.heightPx}px`}
        </span>
      </div>

      {/* Kéo chiều cao thì nội dung dài hơn sẽ cuộn trong ô, không bị cắt
          mất. Chưa kéo lần nào thì ô tự cao theo nội dung như cũ. */}
      <div
        ref={bodyRef}
        className={size.heightPx != null ? "cp-scroll overflow-y-auto" : ""}
        style={{ height: size.heightPx ?? undefined }}
      >
        {children}
      </div>
    </div>
  );
}
