"use client";

import { useEffect, useRef, useState } from "react";
import {
  HIGHLIGHT_COLORS,
  type AnnotationDto,
} from "./annotations";

export type ToolMode = "none" | "note" | "highlight";

interface Props {
  mode: ToolMode;
  onModeChange: (mode: ToolMode) => void;
  color: string;
  onColorChange: (color: string) => void;
  annotations: AnnotationDto[];
  /** Ghi chú vừa được tạo — mở sẵn ô nhập cho nó */
  focusNoteId: number | null;
  onFocusHandled: () => void;
  onJumpTo: (id: number) => void;
  onChangeBody: (id: number, body: string) => void;
  onDelete: (id: number) => void;
}

export default function AnnotationPanel({
  mode,
  onModeChange,
  color,
  onColorChange,
  annotations,
  focusNoteId,
  onFocusHandled,
  onJumpTo,
  onChangeBody,
  onDelete,
}: Props) {
  const notes = annotations.filter((a) => a.kind === "note");

  // Cố ý KHÔNG liệt kê vệt bôi ở đây. Mỗi dòng đều ghi đúng hai chữ "Vệt
  // bôi" nên danh sách không nói lên điều gì, mà bôi vài chục vệt là nó đẩy
  // hết ghi chú ra khỏi màn hình. Muốn xóa thì rê chuột lên chính vệt bôi
  // trên trang, nút × hiện ra ngay tại đó.

  return (
    <div className="space-y-4">
      <div>
        <h2 className="mb-2 text-sm font-semibold">Công cụ</h2>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => onModeChange(mode === "note" ? "none" : "note")}
            className={
              mode === "note"
                ? "cp-btn cp-btn-primary w-full text-sm"
                : "cp-btn cp-btn-ghost w-full text-sm"
            }
          >
            {mode === "note" ? "Đang đặt ghi chú…" : "Ghi chú"}
          </button>

          <button
            type="button"
            onClick={() =>
              onModeChange(mode === "highlight" ? "none" : "highlight")
            }
            className={
              mode === "highlight"
                ? "cp-btn cp-btn-primary w-full text-sm"
                : "cp-btn cp-btn-ghost w-full text-sm"
            }
          >
            {mode === "highlight" ? "Đang bôi…" : "Bôi đen"}
          </button>
        </div>

        {mode === "highlight" && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {HIGHLIGHT_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                title={c.label}
                onClick={() => onColorChange(c.value)}
                style={{ background: c.value }}
                className={[
                  "h-6 w-6 rounded-full border-2 transition",
                  color === c.value
                    ? "border-[var(--cp-text)] scale-110"
                    : "border-white",
                ].join(" ")}
              />
            ))}
          </div>
        )}

        {mode !== "none" && (
          <p className="mt-2 rounded-lg bg-[var(--cp-primary-soft)] px-3 py-2 text-xs leading-relaxed text-[var(--cp-primary)]">
            {mode === "note"
              ? "Bấm vào một chỗ trên giáo trình để đặt chấm đỏ, rồi viết ghi chú ở dưới. Esc để thoát."
              : "Kéo ngang trên giáo trình để bôi một dải màu. Esc để thoát."}
          </p>
        )}
      </div>

      {/* ───────── Ghi chú ───────── */}
      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--cp-text-muted)]">
          Ghi chú ({notes.length})
        </h3>

        {notes.length === 0 ? (
          <p className="text-xs leading-relaxed text-[var(--cp-text-muted)]">
            Chưa có ghi chú nào. Bấm <b>Ghi chú</b> rồi chọn một chỗ trên
            giáo trình.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {notes.map((n, i) => (
              <NoteCard
                key={n.id}
                index={i + 1}
                note={n}
                autoFocus={focusNoteId === n.id}
                onFocusHandled={onFocusHandled}
                onJump={() => onJumpTo(n.id)}
                onChangeBody={(body) => onChangeBody(n.id, body)}
                onDelete={() => onDelete(n.id)}
              />
            ))}
          </ul>
        )}
      </div>

    </div>
  );
}

/**
 * Một thẻ ghi chú.
 *
 * Nội dung tự lưu sau khi ngừng gõ 600 mili giây. Không có nút Lưu: học viên
 * đang học chứ không đang điền biểu mẫu, bắt bấm Lưu là kiểu gì cũng có lúc
 * quên và mất chữ.
 */
function NoteCard({
  index,
  note,
  autoFocus,
  onFocusHandled,
  onJump,
  onChangeBody,
  onDelete,
}: {
  index: number;
  note: AnnotationDto;
  autoFocus: boolean;
  onFocusHandled: () => void;
  onJump: () => void;
  onChangeBody: (body: string) => void;
  onDelete: () => void;
}) {
  const [text, setText] = useState(note.body ?? "");
  const [saved, setSaved] = useState(true);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (autoFocus) {
      areaRef.current?.focus();
      onFocusHandled();
    }
  }, [autoFocus, onFocusHandled]);

  // Ghi chú sửa ở nơi khác (hoặc vừa tải lại) thì đồng bộ vào ô nhập
  useEffect(() => {
    setText(note.body ?? "");
  }, [note.body]);

  function change(value: string) {
    setText(value);
    setSaved(false);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      onChangeBody(value);
      setSaved(true);
    }, 600);
  }

  return (
    <li className="rounded-lg border border-[var(--cp-border)] bg-white p-2">
      <div className="mb-1 flex items-center gap-2 text-[11px]">
        <button
          type="button"
          onClick={onJump}
          title="Nhảy tới chấm đỏ của ghi chú này"
          className="flex items-center gap-1.5 text-[var(--cp-text-muted)] hover:text-[var(--cp-primary)]"
        >
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[var(--cp-danger)] text-[9px] font-semibold text-white">
            {index}
          </span>
          Xem vị trí
        </button>

        <span className="ml-auto text-[10px] text-[var(--cp-text-muted)]">
          {saved ? "đã lưu" : "đang lưu…"}
        </span>

        <button
          type="button"
          onClick={onDelete}
          title="Xóa ghi chú này"
          className="text-[var(--cp-text-muted)] hover:text-[var(--cp-danger)]"
        >
          ×
        </button>
      </div>

      <textarea
        ref={areaRef}
        value={text}
        onChange={(e) => change(e.target.value)}
        rows={3}
        placeholder="Viết ghi chú…"
        className="cp-input w-full resize-y text-xs"
      />
    </li>
  );
}
