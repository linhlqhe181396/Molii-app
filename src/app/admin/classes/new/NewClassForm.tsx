"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function NewClassForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);

    try {
      const res = await fetch("/api/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? "Không tạo được lớp");
        return;
      }

      router.push(`/admin/classes/${data.classId}`);
      router.refresh();
    } catch {
      setError("Mất kết nối tới máy chủ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="cp-card px-6 py-6">
      <h1 className="mb-1 text-lg font-semibold">Thêm lớp học</h1>
      <p className="mb-5 text-sm text-[var(--cp-text-muted)]">
        Đặt tên dễ nhận ra khi giao bài, ví dụ &ldquo;HSK1 — tối thứ 3&rdquo;.
      </p>

      <label className="mb-1.5 block text-sm font-medium">Tên lớp</label>
      <input
        className="cp-input w-full"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="HSK1 — tối thứ 3"
        autoFocus
      />

      {error && (
        <div className="mt-3 rounded-md bg-[var(--cp-danger-soft)] px-3 py-2 text-sm text-[var(--cp-danger)]">
          {error}
        </div>
      )}

      <div className="mt-5 flex gap-2">
        <button
          type="submit"
          className="cp-btn cp-btn-primary"
          disabled={busy || !name.trim()}
        >
          {busy ? "Đang tạo…" : "Tạo lớp"}
        </button>
        <button
          type="button"
          className="cp-btn cp-btn-ghost"
          onClick={() => router.push("/admin")}
        >
          Hủy
        </button>
      </div>
    </form>
  );
}
