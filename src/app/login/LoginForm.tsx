"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;

    setError(null);
    setBusy(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? "Tài khoản hoặc mật khẩu không đúng");
        setBusy(false);
        return;
      }

      // Nếu người dùng bị đá về trang login khi đang định vào một trang
      // cụ thể, quay lại đúng trang đó sau khi đăng nhập.
      const next = searchParams.get("next");
      router.replace(next && next.startsWith("/") ? next : data.redirectTo);
      router.refresh();
    } catch {
      setError("Không kết nối được máy chủ. Kiểm tra lại đường truyền.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="cp-card p-6">
      <h2 className="mb-5 text-center text-[0.95rem] font-medium text-[var(--cp-text-muted)]">
        Đăng nhập
      </h2>

      <div className="mb-4">
        <label
          htmlFor="username"
          className="mb-1.5 block text-sm font-medium text-[var(--cp-text)]"
        >
          Tài khoản
        </label>
        <input
          id="username"
          name="username"
          className="cp-input"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          autoFocus
          required
          disabled={busy}
        />
      </div>

      <div className="mb-5">
        <label
          htmlFor="password"
          className="mb-1.5 block text-sm font-medium text-[var(--cp-text)]"
        >
          Mật khẩu
        </label>
        <input
          id="password"
          name="password"
          type="password"
          className="cp-input"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
          disabled={busy}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-[var(--cp-danger)] bg-[var(--cp-danger-soft)] px-3 py-2 text-sm text-[var(--cp-danger)]"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        className="cp-btn cp-btn-primary w-full"
        disabled={busy || !username || !password}
      >
        {busy ? "Đang kiểm tra…" : "Đăng nhập"}
      </button>

      <p className="mt-5 text-center text-xs leading-relaxed text-[var(--cp-text-muted)]">
        Quên mật khẩu hoặc chưa có tài khoản?
        <br />
        Liên hệ giáo viên để được cấp lại.
      </p>
    </form>
  );
}
