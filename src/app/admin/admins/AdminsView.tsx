"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export interface AdminRow {
  id: number;
  username: string;
  createdAt: string;
}

export default function AdminsView({
  admins,
  currentUsername,
}: {
  admins: AdminRow[];
  currentUsername: string;
}) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch("/api/admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error ?? "Không tạo được tài khoản");
        return;
      }

      setNotice(`Đã tạo tài khoản quản trị "${username.trim()}"`);
      setUsername("");
      setPassword("");
      router.refresh();
    } catch {
      setError("Mất kết nối tới máy chủ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Quản trị viên</h1>
        <p className="mt-0.5 text-sm text-[var(--cp-text-muted)]">
          Mọi quản trị viên đều có quyền như nhau: thấy và sửa được tất cả giáo
          trình, tất cả lớp.
        </p>
      </div>

      <section className="cp-card overflow-hidden">
        <ul>
          {admins.map((a) => (
            <li
              key={a.id}
              className="flex items-center gap-3 border-b border-[var(--cp-border)] px-5 py-2.5 text-sm last:border-b-0"
            >
              <span className="font-medium">{a.username}</span>
              {a.username === currentUsername && (
                <span className="rounded-full bg-[var(--cp-primary-soft)] px-2 py-0.5 text-xs text-[var(--cp-primary)]">
                  đang đăng nhập
                </span>
              )}
              <span className="ml-auto text-xs text-[var(--cp-text-muted)]">
                tạo {new Date(a.createdAt).toLocaleDateString("vi-VN")}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <form onSubmit={submit} className="cp-card px-6 py-5">
        <h2 className="mb-4 text-[0.95rem] font-semibold">
          Thêm quản trị viên
        </h2>

        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[180px] flex-1">
            <label className="mb-1.5 block text-sm font-medium">
              Tên tài khoản
            </label>
            <input
              className="cp-input w-full"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="giaovien02"
            />
          </div>

          <div className="min-w-[180px] flex-1">
            <label className="mb-1.5 block text-sm font-medium">Mật khẩu</label>
            <input
              className="cp-input w-full"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="từ 4 ký tự"
            />
          </div>

          <button
            type="submit"
            className="cp-btn cp-btn-primary"
            disabled={busy || !username.trim() || password.length < 4}
          >
            Thêm
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-md bg-[var(--cp-danger-soft)] px-3 py-2 text-sm text-[var(--cp-danger)]">
            {error}
          </div>
        )}
        {notice && (
          <div className="mt-3 rounded-md bg-[var(--cp-success-soft)] px-3 py-2 text-sm text-[var(--cp-success)]">
            {notice}
          </div>
        )}
      </form>
    </div>
  );
}
