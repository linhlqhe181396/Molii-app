"use client";

import { useRef, useState } from "react";
import { fileUrlFromId } from "./assetUrl";

interface Props {
  bookId: number;
  kind: "image" | "audio";
  assetId: number | null | undefined;
  onChange: (assetId: number | null) => void;
  /** Nhãn hiển thị khi chưa có file */
  placeholder?: string;
  className?: string;
}

/**
 * Ô kéo thả để gắn một file ảnh hoặc âm thanh vào ô bài tập.
 *
 * File được tải lên ngay khi chọn, không chờ tới lúc bấm Lưu. Lý do: nếu để
 * dồn tới lúc lưu thì admin soạn xong cả trang mới biết file quá nặng hoặc
 * sai định dạng, phải làm lại từ đầu.
 */
export default function AssetPicker({
  bookId,
  kind,
  assetId,
  onChange,
  placeholder,
  className,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    setUploading(true);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("kind", kind);

      const res = await fetch(`/api/books/${bookId}/assets`, {
        method: "POST",
        body: form,
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? "Tải lên thất bại");
        return;
      }
      onChange(data.assetId);
    } catch {
      setError("Mất kết nối khi tải lên");
    } finally {
      setUploading(false);
    }
  }

  const accept =
    kind === "image"
      ? "image/png,image/jpeg,image/webp,image/gif"
      : "audio/mpeg,audio/mp4,audio/wav,audio/ogg,.mp3,.m4a,.wav,.ogg";

  const hasFile = assetId != null;

  return (
    <div className={className}>
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const file = e.dataTransfer.files?.[0];
          if (file) upload(file);
        }}
        onClick={() => !hasFile && inputRef.current?.click()}
        className={[
          "rounded-lg border border-dashed text-center transition",
          hasFile
            ? "border-[var(--cp-border)] bg-white p-2"
            : "cursor-pointer border-[var(--cp-border)] bg-[#fdfaf2] px-3 py-4 hover:border-[var(--cp-primary)]",
        ].join(" ")}
      >
        {uploading ? (
          <span className="text-xs text-[var(--cp-text-muted)]">
            Đang tải lên…
          </span>
        ) : hasFile ? (
          <div className="flex flex-col gap-1.5">
            {kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={fileUrlFromId(assetId!)}
                alt=""
                // Khung vuông giống hệt bên màn hình học viên, để admin dựng
                // xong nhìn thấy đúng cái học viên sẽ thấy.
                className="aspect-square w-full rounded bg-[#faf7ef] object-contain"
              />
            ) : (
              <audio
                controls
                src={fileUrlFromId(assetId!)}
                className="w-full"
                style={{ height: 34 }}
              />
            )}
            <div className="flex justify-center gap-3 text-[11px]">
              <button
                type="button"
                className="text-[var(--cp-primary)] hover:underline"
                onClick={() => inputRef.current?.click()}
              >
                Đổi file
              </button>
              <button
                type="button"
                className="text-[var(--cp-danger)] hover:underline"
                onClick={() => onChange(null)}
              >
                Bỏ
              </button>
            </div>
          </div>
        ) : (
          <span className="text-xs text-[var(--cp-text-muted)]">
            {placeholder ??
              (kind === "image"
                ? "Kéo thả ảnh vào đây"
                : "Kéo thả file âm thanh vào đây")}
          </span>
        )}
      </div>

      {error && (
        <p className="mt-1 text-[11px] text-[var(--cp-danger)]">{error}</p>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) upload(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}
