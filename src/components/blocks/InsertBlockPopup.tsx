"use client";

import { useEffect, useRef, useState } from "react";
import { BLOCK_TYPE_NAMES, type BlockType, type Placement } from "@/lib/types";

interface Props {
  /** Vị trí bấm, tính theo phần trăm của lát cắt đang hiển thị */
  atXPct: number;
  atYPct: number;
  onPick: (blockType: BlockType, placement: Placement) => void;
  onClose: () => void;
}

const MEDIA_TYPES: BlockType[] = [9, 10];
const EXERCISE_TYPES: BlockType[] = [1, 2, 3, 4, 5, 6, 7, 8];

/**
 * Bảng chọn hiện ra ngay tại chỗ admin bấm trên trang.
 *
 * Bấm ở nửa dưới trang thì bảng mở NGƯỢC LÊN TRÊN. Nếu luôn mở xuống dưới,
 * bấm ở cuối trang sẽ đẩy bảng ra ngoài vùng nhìn thấy và người dùng tưởng
 * không có gì xảy ra.
 */
export default function InsertBlockPopup({
  atXPct,
  atYPct,
  onPick,
  onClose,
}: Props) {
  const [placement, setPlacement] = useState<Placement>("chen");
  const ref = useRef<HTMLDivElement>(null);

  const openUpward = atYPct > 50;

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  // Kéo bảng vào tầm nhìn sau khi hiện ra, phòng khi nó vẫn nằm ngoài màn hình
  useEffect(() => {
    const t = setTimeout(() => {
      ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, 30);
    return () => clearTimeout(t);
  }, []);

  return (
    <>
      {/* Vạch chỉ chỗ sẽ cắt / chỗ sẽ đặt */}
      <div
        className="pointer-events-none absolute left-0 right-0 z-20 border-t-2 border-dashed border-[var(--cp-primary)]"
        style={{ top: `${atYPct}%` }}
      />

      <div
        ref={ref}
        className="cp-card absolute z-30 w-[400px] p-3 shadow-xl"
        style={{
          ...(openUpward
            ? { bottom: `${100 - atYPct}%`, marginBottom: 6 }
            : { top: `${atYPct}%`, marginTop: 6 }),
          left: `min(${atXPct}%, calc(100% - 410px))`,
        }}
      >
        <div className="mb-3">
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--cp-text-muted)]">
            Cách đặt
          </div>
          <div className="flex gap-2">
            <PlacementOption
              active={placement === "chen"}
              title="Chèn"
              desc="Cắt đôi trang tại đây, đẩy phần dưới xuống"
              onClick={() => setPlacement("chen")}
            />
            <PlacementOption
              active={placement === "de"}
              title="Đè"
              desc="Nằm đè lên trang tại đúng điểm này"
              onClick={() => setPlacement("de")}
            />
          </div>
        </div>

        <div className="cp-scroll max-h-[280px] overflow-y-auto">
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--cp-text-muted)]">
            Nội dung
          </div>
          <div className="mb-3 flex flex-col gap-0.5">
            {MEDIA_TYPES.map((t) => (
              <TypeButton
                key={t}
                type={t}
                accent
                onClick={() => onPick(t, placement)}
              />
            ))}
          </div>

          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--cp-text-muted)]">
            Ô bài tập
          </div>
          <div className="flex flex-col gap-0.5">
            {EXERCISE_TYPES.map((t) => (
              <TypeButton key={t} type={t} onClick={() => onPick(t, placement)} />
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-2 w-full rounded-md py-1.5 text-xs text-[var(--cp-text-muted)] hover:bg-[#faf3e3]"
        >
          Hủy
        </button>
      </div>
    </>
  );
}

function TypeButton({
  type,
  accent,
  onClick,
}: {
  type: BlockType;
  accent?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition hover:bg-[var(--cp-primary-soft)]"
    >
      <span
        className={[
          "flex h-5 w-5 shrink-0 items-center justify-center rounded text-[11px] font-semibold",
          accent
            ? "bg-[var(--cp-success)] text-white"
            : "bg-[#f6ecd6] text-[var(--cp-text-muted)]",
        ].join(" ")}
      >
        {type}
      </span>
      {BLOCK_TYPE_NAMES[type]}
    </button>
  );
}

function PlacementOption({
  active,
  title,
  desc,
  onClick,
}: {
  active: boolean;
  title: string;
  desc: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "flex-1 rounded-lg border px-2.5 py-2 text-left transition",
        active
          ? "border-[var(--cp-primary)] bg-[var(--cp-primary-soft)]"
          : "border-[var(--cp-border)] hover:border-[var(--cp-primary)]",
      ].join(" ")}
    >
      <div className="text-sm font-medium">{title}</div>
      <div className="text-[11px] leading-tight text-[var(--cp-text-muted)]">
        {desc}
      </div>
    </button>
  );
}
