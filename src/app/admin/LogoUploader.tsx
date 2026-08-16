"use client";

import { useRef, useState } from "react";

/**
 * Đổi logo hệ thống.
 *
 * Sau khi tải lên phải nạp lại cả trang chứ không chỉ đổi ảnh ở đây — logo
 * xuất hiện ở thanh trên cùng của mọi màn hình, và trình duyệt đang giữ bản
 * cũ trong bộ nhớ đệm.
 */
export default function LogoUploader() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function upload(file: File) {
    setError(null);
    setBusy(true);
    try {
      const form = new FormData();
      form.set("file", file);

      const res = await fetch("/api/branding/logo", {
        method: "POST",
        body: form,
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error ?? "Tải lên thất bại");
        return;
      }
      window.location.reload();
    } catch {
      setError("Mất kết nối khi tải lên");
    } finally {
      setBusy(false);
    }
  }

  async function removeLogo() {
    if (!window.confirm("Bỏ logo và quay về chữ 中 mặc định?")) return;
    setBusy(true);
    await fetch("/api/branding/logo", { method: "DELETE" });
    window.location.reload();
  }

  return (
    <div className="cp-card flex items-center gap-5 px-5 py-4">
      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-[var(--cp-border)] bg-[#fdfaf2]">
        {failed ? (
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--cp-primary)] text-lg font-semibold text-white">
            中
          </span>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src="/api/branding/logo"
            alt="Logo hiện tại"
            onError={() => setFailed(true)}
            className="h-12 w-12 rounded-lg object-contain"
          />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">Logo hệ thống</div>
        <p className="mt-0.5 text-xs leading-relaxed text-[var(--cp-text-muted)]">
          Hiện ở thanh trên cùng và trang đăng nhập. Nhận PNG, JPG, WEBP hoặc
          SVG, tối đa 2MB. Ảnh vuông cho kết quả đẹp nhất.
        </p>
        {error && (
          <p className="mt-1 text-xs text-[var(--cp-danger)]">{error}</p>
        )}
      </div>

      <div className="flex shrink-0 gap-2">
        {!failed && (
          <button
            type="button"
            className="cp-btn cp-btn-ghost text-sm"
            onClick={removeLogo}
            disabled={busy}
          >
            Bỏ logo
          </button>
        )}
        <button
          type="button"
          className="cp-btn cp-btn-primary text-sm"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
        >
          {busy ? "Đang tải…" : failed ? "Tải logo lên" : "Đổi logo"}
        </button>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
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
