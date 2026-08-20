"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

interface Props {
  bookId: number;
  bookTitle: string;
  /** Số đợt đã giao bài từ giáo trình này — quyết định xóa kiểu nào */
  assignmentCount: number;
  /** Chỉ tài khoản quản lý mới thấy nút xóa */
  canDelete: boolean;
}

export default function BookActions({
  bookId,
  bookTitle,
  assignmentCount,
  canDelete,
}: Props) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Đã từng giao bài thì phải giữ lại dữ liệu cho thống kê cũ
  const keepsData = assignmentCount > 0;

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError(null);

    try {
      const res = await fetch(`/api/books/${bookId}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error ?? "Không xóa được giáo trình");
        return;
      }

      router.push("/admin");
      router.refresh();
    } catch {
      setError("Mất kết nối tới máy chủ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="mt-5 flex flex-wrap gap-2">
        <Link
          href={`/admin/books/${bookId}/edit`}
          className="cp-btn cp-btn-primary"
        >
          Sửa giáo trình
        </Link>

        {canDelete && (
          <button
            type="button"
            className="cp-btn cp-btn-ghost"
            onClick={() => setConfirming(true)}
          >
            Xóa giáo trình
          </button>
        )}
      </div>

      {error && (
        <div className="mt-3 rounded-md bg-[var(--cp-danger-soft)] px-3 py-2 text-sm text-[var(--cp-danger)]">
          {error}
        </div>
      )}

      {confirming && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-4"
          onClick={() => !busy && setConfirming(false)}
        >
          <div
            className="cp-card w-full max-w-[460px] px-6 py-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="mb-3 text-base font-semibold">
              Xóa giáo trình &ldquo;{bookTitle}&rdquo;?
            </h3>

            {keepsData ? (
              <div className="mb-5 space-y-3 text-sm">
                <p>
                  Giáo trình này đã được giao bài{" "}
                  <strong>{assignmentCount} lần</strong>, nên dữ liệu vẫn được
                  giữ lại.
                </p>
                <ul className="ml-4 list-disc space-y-1 text-[var(--cp-text-muted)]">
                  <li>Học viên không còn nhìn thấy giáo trình này nữa</li>
                  <li>Bài đã giao và điểm số cũ vẫn nguyên vẹn</li>
                  <li>File PDF vẫn nằm trên ổ đĩa</li>
                </ul>
              </div>
            ) : (
              <div className="mb-5 space-y-3 text-sm">
                <p>
                  Giáo trình này <strong>chưa từng được giao bài</strong>, nên
                  không có thống kê nào cần giữ. Nó sẽ bị xóa hẳn:
                </p>
                <ul className="ml-4 list-disc space-y-1 text-[var(--cp-text-muted)]">
                  <li>Toàn bộ mục lục và ô bài tập đã soạn</li>
                  <li>File PDF, ảnh bìa, ảnh và âm thanh đính kèm</li>
                </ul>
                <p className="rounded-md border border-[var(--cp-border-strong)] bg-[var(--cp-warn-soft)] px-3 py-2 text-[var(--cp-text)]">
                  Việc này <strong>không hoàn tác được</strong>. File PDF gốc
                  trên máy bạn thì không hề bị đụng tới.
                </p>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                className={keepsData ? "cp-btn cp-btn-primary" : "cp-btn cp-btn-danger"}
                disabled={busy}
                onClick={remove}
              >
                {busy ? "Đang xóa…" : "Xóa giáo trình"}
              </button>
              <button
                type="button"
                className="cp-btn cp-btn-ghost"
                disabled={busy}
                onClick={() => setConfirming(false)}
              >
                Hủy
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
