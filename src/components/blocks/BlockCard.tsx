"use client";

import { useEffect, useState } from "react";
import { BLOCK_TYPE_NAMES, type BlockAnswerKey, type BlockContent, type BlockDto } from "@/lib/types";
import { BlockEditorBody } from "./editors";

interface Props {
  bookId: number;
  block: BlockDto;
  /** Nháy sáng khi vừa được nhảy tới từ danh sách bên phải */
  highlighted?: boolean;
  onDeleted: (blockId: number) => void;
  onSaved: (block: BlockDto) => void;
}

/**
 * Thẻ bọc ngoài một ô bài tập trong màn hình soạn giáo trình.
 *
 * Lưu bằng nút bấm chứ không tự lưu theo từng phím gõ. Tự lưu nghe thì tiện
 * nhưng ở đây nguy hiểm: admin đang sửa dở đáp án mà mạng chập chờn thì có
 * thể lưu nhầm trạng thái nửa vời. Nút Lưu rõ ràng, và dấu chấm cam nhắc
 * rằng còn thay đổi chưa lưu.
 */
export default function BlockCard({
  bookId,
  block,
  highlighted,
  onDeleted,
  onSaved,
}: Props) {
  const [content, setContent] = useState<BlockContent>(block.content);
  const [answerKey, setAnswerKey] = useState<BlockAnswerKey>(
    block.answerKey ?? null,
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Ô bài tập được nạp lại từ máy chủ (ví dụ sau khi đổi đầu mục) thì
  // đồng bộ lại trạng thái đang sửa.
  useEffect(() => {
    setContent(block.content);
    setAnswerKey(block.answerKey ?? null);
    setDirty(false);
  }, [block.id, block.content, block.answerKey]);

  // Nhắc trước khi đóng tab nếu còn thay đổi chưa lưu
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/blocks/${block.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, answerKey }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Không lưu được");
        return;
      }
      setDirty(false);
      onSaved({ ...block, content, answerKey });
    } catch {
      setError("Mất kết nối khi lưu");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (
      !window.confirm(
        `Xóa ô bài tập "${BLOCK_TYPE_NAMES[block.blockType]}"?\n\n` +
          "Những bài đã giao cho học viên trước đây vẫn giữ nguyên đề cũ, " +
          "thống kê không bị ảnh hưởng.",
      )
    ) {
      return;
    }
    const res = await fetch(`/api/blocks/${block.id}`, { method: "DELETE" });
    if (res.ok) onDeleted(block.id);
  }

  return (
    <div
      // Danh sách ô bài tập ở cột phải dùng mã này để cuộn tới đúng ô
      id={`block-${block.id}`}
      className={[
        "cp-card my-4 bg-[#fffdf7] transition",
        highlighted
          ? "border-[var(--cp-warn)] ring-4 ring-[var(--cp-warn-soft)]"
          : "border-[var(--cp-primary)]",
      ].join(" ")}
    >
      {/* Đầu thẻ */}
      <div className="flex items-center gap-2 border-b border-[var(--cp-border)] px-3 py-2">
        <span className="flex h-5 w-5 items-center justify-center rounded bg-[var(--cp-primary)] text-[11px] font-semibold text-white">
          {block.blockType}
        </span>
        <span className="text-sm font-medium">
          {BLOCK_TYPE_NAMES[block.blockType]}
        </span>
        <span className="rounded bg-[#f6ecd6] px-1.5 py-0.5 text-[11px] text-[var(--cp-text-muted)]">
          {block.placement === "chen" ? "chèn" : "đè"} · trang {block.anchorPage}
        </span>

        {dirty && (
          <span
            className="h-1.5 w-1.5 rounded-full bg-[var(--cp-warn)]"
            title="Còn thay đổi chưa lưu"
          />
        )}

        <span className="flex-1" />

        <button
          type="button"
          className="text-xs text-[var(--cp-text-muted)] hover:underline"
          onClick={() => setCollapsed((v) => !v)}
        >
          {collapsed ? "Mở ra" : "Thu gọn"}
        </button>
        <button
          type="button"
          className="cp-btn cp-btn-primary !px-2.5 !py-1 text-xs"
          onClick={save}
          disabled={saving || !dirty}
        >
          {saving ? "Đang lưu…" : dirty ? "Lưu" : "Đã lưu"}
        </button>
        <button
          type="button"
          className="text-xs text-[var(--cp-danger)] hover:underline"
          onClick={remove}
        >
          Xóa
        </button>
      </div>

      {!collapsed && (
        <div className="p-3">
          {error && (
            <div className="mb-3 rounded-lg border border-[var(--cp-danger)] bg-[var(--cp-danger-soft)] px-3 py-2 text-sm text-[var(--cp-danger)]">
              {error}
            </div>
          )}

          <BlockEditorBody
            blockType={block.blockType}
            bookId={bookId}
            content={content}
            answerKey={answerKey}
            onChange={(c, k) => {
              setContent(c);
              setAnswerKey(k);
              setDirty(true);
            }}
          />
        </div>
      )}
    </div>
  );
}
