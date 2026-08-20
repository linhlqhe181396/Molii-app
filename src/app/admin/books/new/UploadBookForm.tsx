"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { loadPdfFromFile, renderPageToBlob } from "@/components/pdf/pdfjs";

interface Preview {
  file: File;
  pageCount: number;
  coverUrl: string;
  coverBlob: Blob | null;
  hasTextLayer: boolean;
}

export default function UploadBookForm() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  const [preview, setPreview] = useState<Preview | null>(null);
  const [reading, setReading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [lessonCount, setLessonCount] = useState("");
  const [publisher, setPublisher] = useState("");
  const [isbn, setIsbn] = useState("");
  const [publishedAt, setPublishedAt] = useState("");

  /**
   * Đọc file PDF ngay trên trình duyệt trước khi tải lên.
   *
   * Làm ở đây thay vì để máy chủ đọc, vì trình duyệt đã có sẵn thư viện
   * pdf.js rồi. Lấy được ba thứ: số trang, ảnh bìa từ trang đầu, và biết
   * file là chữ thật hay ảnh scan.
   */
  async function handleFile(file: File) {
    setError(null);
    setReading(true);
    setPreview(null);

    try {
      const doc = await loadPdfFromFile(file);
      const firstPage = await doc.getPage(1);

      const coverBlob = await renderPageToBlob(firstPage, 400);
      const coverUrl = coverBlob ? URL.createObjectURL(coverBlob) : "";

      // Kiểm tra file có lớp chữ thật không, bằng cách thử lấy chữ ở trang đầu.
      // Nếu không có, tính năng bôi đen sau này sẽ không dùng được.
      let hasTextLayer = false;
      try {
        const textContent = await (
          firstPage as unknown as {
            getTextContent(): Promise<{ items: unknown[] }>;
          }
        ).getTextContent();
        hasTextLayer = textContent.items.length > 3;
      } catch {
        hasTextLayer = false;
      }

      setPreview({
        file,
        pageCount: doc.numPages,
        coverUrl,
        coverBlob,
        hasTextLayer,
      });

      if (!title) {
        setTitle(file.name.replace(/\.pdf$/i, ""));
      }
    } catch (e) {
      console.error("[UploadBookForm] Không đọc được PDF:", e);
      // Hiện nguyên văn thông báo lỗi thay vì một câu chung chung — lỗi
      // thiếu file worker đã có sẵn hướng dẫn sửa trong thông báo của nó.
      setError(
        e instanceof Error
          ? e.message
          : "Không đọc được file này. Kiểm tra xem có đúng là file PDF không.",
      );
    } finally {
      setReading(false);
    }
  }

  /**
   * Gửi một khối dữ liệu thô lên máy chủ, có báo tiến độ.
   *
   * Dùng XMLHttpRequest thay vì fetch chỉ vì một lý do: fetch không báo được
   * tiến độ tải lên. Với file giáo trình cả trăm MB, không có thanh tiến độ
   * thì người dùng tưởng máy treo và bấm lại nhiều lần.
   */
  function sendRaw(
    url: string,
    body: Blob,
    onProgress?: (percent: number) => void,
  ): Promise<Record<string, unknown>> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();

      xhr.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      });

      xhr.addEventListener("load", () => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(xhr.responseText);
        } catch {
          reject(
            new Error(
              `Máy chủ trả về dữ liệu không đọc được (mã ${xhr.status}). Xem Terminal để biết chi tiết.`,
            ),
          );
          return;
        }
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else reject(new Error(String(data.error ?? "Tải lên thất bại")));
      });

      xhr.addEventListener("error", () =>
        reject(new Error("Mất kết nối trong lúc tải lên")),
      );
      xhr.addEventListener("abort", () =>
        reject(new Error("Đã hủy việc tải lên")),
      );

      xhr.open("POST", url);
      // Gửi đúng nội dung file, không bọc trong multipart — bộ phân tích
      // multipart của máy chủ hay hỏng với file lớn.
      xhr.setRequestHeader("Content-Type", "application/octet-stream");
      xhr.send(body);
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!preview || uploading) return;

    setError(null);
    setUploading(true);
    setProgress(0);

    try {
      // Bước 1 — file giáo trình. Đây là bước lâu nhất, thanh tiến độ chạy ở đây.
      const up = await sendRaw("/api/books/file", preview.file, setProgress);
      const folder = String(up.folder);
      const pdfPath = String(up.path);

      // Bước 2 — ảnh bìa, chỉ vài trăm KB
      let coverPath: string | null = null;
      if (preview.coverBlob) {
        try {
          const c = await sendRaw(
            `/api/books/file?kind=cover&folder=${encodeURIComponent(folder)}`,
            preview.coverBlob,
          );
          coverPath = String(c.path);
        } catch (err) {
          // Không có bìa thì vẫn tạo được giáo trình, đừng vì thế mà bỏ cả
          // file vừa tải lên xong.
          console.error("[UploadBookForm] Không lưu được ảnh bìa:", err);
        }
      }

      // Bước 3 — ghi thông tin sách.
      // Thông tin đi trên đường dẫn, yêu cầu không có phần thân. Vài trăm ký
      // tự thì đường dẫn thừa sức chứa, mà đổi lại bỏ được hẳn khâu gửi và
      // đọc phần thân — chính là chỗ đang hỏng.
      const q = new URLSearchParams({
        folder,
        pdfPath,
        title: title.trim(),
        pageCount: String(preview.pageCount),
      });
      if (coverPath) q.set("coverPath", coverPath);
      if (lessonCount.trim()) q.set("lessonCount", lessonCount.trim());
      if (publisher.trim()) q.set("publisher", publisher.trim());
      if (isbn.trim()) q.set("isbn", isbn.trim());
      if (publishedAt) q.set("publishedAt", publishedAt);

      const res = await fetch(`/api/books?${q.toString()}`, { method: "POST" });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.bookId) {
        setError(data.error ?? "Không lưu được giáo trình");
        return;
      }

      router.push(`/admin/books/${data.bookId}/edit`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tải lên thất bại");
    } finally {
      setUploading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      {/* ───────── Chọn file ───────── */}
      {!preview && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file) handleFile(file);
          }}
          onClick={() => inputRef.current?.click()}
          className="cp-card flex cursor-pointer flex-col items-center justify-center gap-2 border-dashed py-20 text-center transition hover:border-[var(--cp-primary)]"
        >
          <span className="text-3xl text-[var(--cp-text-muted)]">＋</span>
          <span className="text-sm font-medium">
            {reading ? "Đang đọc file…" : "Chọn file PDF từ máy tính"}
          </span>
          <span className="text-xs text-[var(--cp-text-muted)]">
            Hoặc kéo thả file vào đây. Chỉ nhận PDF.
          </span>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
            }}
          />
        </div>
      )}

      {/* ───────── Thông tin sách ───────── */}
      {preview && (
        <div className="cp-card p-6">
          <div className="flex gap-6">
            <div className="w-[180px] shrink-0">
              {preview.coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={preview.coverUrl}
                  alt="Ảnh bìa"
                  className="w-full rounded-lg border border-[var(--cp-border)]"
                />
              ) : (
                <div className="flex aspect-[3/4] items-center justify-center rounded-lg bg-[#f6ecd6] text-3xl text-[#c9b791]">
                  中
                </div>
              )}
              <p className="mt-2 text-center text-xs text-[var(--cp-text-muted)]">
                Ảnh bìa lấy từ trang đầu
              </p>
            </div>

            <div className="min-w-0 flex-1">
              <div className="mb-4 flex items-center gap-3 text-sm">
                <span className="truncate font-medium">
                  {preview.file.name}
                </span>
                <span className="shrink-0 text-[var(--cp-text-muted)]">
                  {preview.pageCount} trang ·{" "}
                  {(preview.file.size / 1024 / 1024).toFixed(1)} MB
                </span>
                <button
                  type="button"
                  className="shrink-0 text-[var(--cp-primary)] hover:underline"
                  onClick={() => setPreview(null)}
                  disabled={uploading}
                >
                  Đổi file
                </button>
              </div>

              {!preview.hasTextLayer && (
                <div className="mb-4 rounded-lg border border-[var(--cp-warn)] bg-[var(--cp-warn-soft)] px-3 py-2 text-xs leading-relaxed text-[var(--cp-warn)]">
                  File này là <b>ảnh scan</b>, không có lớp chữ thật. Vẫn dùng
                  bình thường được, nhưng tính năng bôi đen chữ sau này sẽ
                  không dùng được với giáo trình này.
                </div>
              )}

              <Field label="Tên giáo trình" required>
                <input
                  className="cp-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  disabled={uploading}
                />
              </Field>

              <div className="grid grid-cols-2 gap-4">
                <Field label="Số bài">
                  <input
                    className="cp-input"
                    type="number"
                    min={0}
                    value={lessonCount}
                    onChange={(e) => setLessonCount(e.target.value)}
                    disabled={uploading}
                  />
                </Field>
                <Field label="Nhà xuất bản">
                  <input
                    className="cp-input"
                    value={publisher}
                    onChange={(e) => setPublisher(e.target.value)}
                    disabled={uploading}
                  />
                </Field>
                <Field label="ISBN">
                  <input
                    className="cp-input"
                    value={isbn}
                    onChange={(e) => setIsbn(e.target.value)}
                    disabled={uploading}
                  />
                </Field>
                <Field label="Thời gian xuất bản">
                  <input
                    className="cp-input"
                    type="date"
                    value={publishedAt}
                    onChange={(e) => setPublishedAt(e.target.value)}
                    disabled={uploading}
                  />
                </Field>
              </div>
            </div>
          </div>

          {error && (
            <div className="mt-4 rounded-lg border border-[var(--cp-danger)] bg-[var(--cp-danger-soft)] px-3 py-2 text-sm text-[var(--cp-danger)]">
              {error}
            </div>
          )}

          {uploading && (
            <div className="mt-5">
              <div className="mb-1.5 flex justify-between text-xs text-[var(--cp-text-muted)]">
                <span>Đang tải lên… đừng đóng trang này</span>
                <span>{progress}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-[#f0e3c6]">
                <div
                  className="h-full bg-[var(--cp-primary)] transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <div className="mt-6 flex justify-end gap-2">
            <button
              type="submit"
              className="cp-btn cp-btn-primary"
              disabled={uploading || !title}
            >
              {uploading ? "Đang tải lên…" : "Tải lên và tạo mục lục"}
            </button>
          </div>
        </div>
      )}

      {error && !preview && (
        <div className="mt-4 rounded-lg border border-[var(--cp-danger)] bg-[var(--cp-danger-soft)] px-3 py-2 text-sm text-[var(--cp-danger)]">
          {error}
        </div>
      )}
    </form>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-4">
      <label className="mb-1.5 block text-sm font-medium">
        {label}
        {required && <span className="ml-0.5 text-[var(--cp-danger)]">*</span>}
      </label>
      {children}
    </div>
  );
}
