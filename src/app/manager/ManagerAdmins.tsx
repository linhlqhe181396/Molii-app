"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export interface ManagedAdmin {
  id: number;
  username: string;
  /** null = tài khoản tạo từ trước khi hệ thống lưu bản mật khẩu đọc được */
  password: string | null;
  createdAt: string;
}

/**
 * Danh sách quản trị viên của màn hình quản lý.
 *
 * Mật khẩu MẶC ĐỊNH LÀ ẨN, phải bấm mới hiện. Không phải để bảo mật — dữ liệu
 * đã nằm sẵn trong trang rồi — mà vì màn hình này hay được mở trong lúc có
 * người đứng cạnh, và một danh sách mật khẩu bày ra giữa màn hình là chuyện
 * không cần thiết.
 */
export default function ManagerAdmins({ admins }: { admins: ManagedAdmin[] }) {
  const router = useRouter();

  const [showAll, setShowAll] = useState(false);
  const [shown, setShown] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [resetting, setResetting] = useState<ManagedAdmin | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [deleting, setDeleting] = useState<ManagedAdmin | null>(null);

  function toggle(id: number) {
    setShown((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /** Gọi API và bóc lỗi. Đọc chữ trước rồi mới bóc JSON — máy chủ lỗi nặng
   *  trả về một trang HTML, bóc thẳng JSON là văng ra "mất kết nối" sai. */
  async function call(url: string, init: RequestInit): Promise<boolean> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(url, init);
      const text = await res.text();
      let data: { error?: string } = {};
      try {
        data = JSON.parse(text);
      } catch {
        /* không phải JSON */
      }
      if (!res.ok) {
        setError(data.error ?? text.slice(0, 200) ?? "Thao tác thất bại");
        return false;
      }
      return true;
    } catch {
      setError("Mất kết nối tới máy chủ");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const ok = await call("/api/admins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: newUsername.trim(),
        password: newPassword,
      }),
    });
    if (!ok) return;
    setNotice(`Đã tạo quản trị viên "${newUsername.trim()}"`);
    setNewUsername("");
    setNewPassword("");
    router.refresh();
  }

  async function doReset() {
    if (!resetting) return;
    const ok = await call(`/api/admins/${resetting.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: resetPassword }),
    });
    if (!ok) return;
    setNotice(
      `Đã đặt mật khẩu mới cho "${resetting.username}": ${resetPassword}`,
    );
    setResetting(null);
    setResetPassword("");
    router.refresh();
  }

  async function doDelete() {
    if (!deleting) return;
    const ok = await call(`/api/admins/${deleting.id}`, { method: "DELETE" });
    if (!ok) return;
    setNotice(
      `Đã xóa "${deleting.username}". Bài họ đã giao vẫn chạy, nhưng thống kê của những đợt đó đã đóng lại.`,
    );
    setDeleting(null);
    router.refresh();
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="text-[0.95rem] font-semibold">
          Quản trị viên ({admins.length})
        </h2>

        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="ml-auto text-xs text-[var(--cp-text-muted)] underline-offset-2 hover:text-[var(--cp-primary)] hover:underline"
        >
          {showAll ? "Ẩn hết mật khẩu" : "Hiện hết mật khẩu"}
        </button>
      </div>

      {error && (
        <div className="mb-3 rounded-md bg-[var(--cp-danger-soft)] px-3 py-2 text-sm text-[var(--cp-danger)]">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-3 rounded-md bg-[var(--cp-success-soft)] px-3 py-2 text-sm text-[var(--cp-success)]">
          {notice}
        </div>
      )}

      <div className="cp-card overflow-hidden">
        {admins.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-[var(--cp-text-muted)]">
            Chưa có quản trị viên nào.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--cp-border)]">
            {admins.map((a) => {
              const visible = showAll || shown.has(a.id);
              return (
                <li
                  key={a.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 text-sm"
                >
                  <span className="min-w-[120px] font-medium">
                    {a.username}
                  </span>

                  <span className="min-w-[150px] font-mono text-xs">
                    {a.password == null ? (
                      <span className="font-sans text-[var(--cp-text-muted)]">
                        không xem lại được
                      </span>
                    ) : visible ? (
                      a.password
                    ) : (
                      "•".repeat(Math.min(12, a.password.length))
                    )}
                  </span>

                  {a.password != null && (
                    <button
                      type="button"
                      onClick={() => toggle(a.id)}
                      className="text-xs text-[var(--cp-text-muted)] underline-offset-2 hover:text-[var(--cp-primary)] hover:underline"
                    >
                      {visible ? "ẩn" : "hiện"}
                    </button>
                  )}

                  <span className="ml-auto text-xs text-[var(--cp-text-muted)]">
                    tạo {new Date(a.createdAt).toLocaleDateString("vi-VN")}
                  </span>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setResetting(a);
                      setResetPassword("");
                    }}
                    className="text-xs text-[var(--cp-text-muted)] underline-offset-2 hover:text-[var(--cp-primary)] hover:underline"
                  >
                    Đổi mật khẩu
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setDeleting(a)}
                    className="text-xs text-[var(--cp-text-muted)] underline-offset-2 hover:text-[var(--cp-danger)] hover:underline"
                  >
                    Xóa
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {admins.some((a) => a.password == null) && (
        <p className="mt-2 text-xs leading-relaxed text-[var(--cp-text-muted)]">
          Những tài khoản ghi &ldquo;không xem lại được&rdquo; là tài khoản tạo
          từ trước khi hệ thống lưu bản mật khẩu đọc được. Mật khẩu cũ đã băm
          một chiều, không có cách nào lấy lại — bấm{" "}
          <b>Đổi mật khẩu</b> để đặt cái mới, từ đó trở đi xem lại được.
        </p>
      )}

      {/* ───────── Thêm quản trị viên ───────── */}
      <form onSubmit={create} className="cp-card mt-4 px-5 py-4">
        <h3 className="mb-3 text-sm font-semibold">Thêm quản trị viên</h3>

        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[160px] flex-1">
            <label className="mb-1.5 block text-xs font-medium">
              Tên tài khoản
            </label>
            <input
              className="cp-input w-full"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="giaovien02"
            />
          </div>

          <div className="min-w-[160px] flex-1">
            <label className="mb-1.5 block text-xs font-medium">Mật khẩu</label>
            <input
              className="cp-input w-full"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="từ 4 ký tự"
            />
          </div>

          <button
            type="submit"
            className="cp-btn cp-btn-primary"
            disabled={busy || !newUsername.trim() || newPassword.length < 4}
          >
            Thêm
          </button>
        </div>
      </form>

      {/* ───────── Hộp thoại đổi mật khẩu ───────── */}
      {resetting && (
        <Modal
          title={`Đặt mật khẩu mới cho "${resetting.username}"`}
          onClose={() => setResetting(null)}
        >
          <p className="mb-3 text-sm text-[var(--cp-text-muted)]">
            Mật khẩu cũ mất hiệu lực ngay. Nhớ báo lại cho người đó.
          </p>
          <input
            className="cp-input w-full"
            value={resetPassword}
            onChange={(e) => setResetPassword(e.target.value)}
            placeholder="từ 4 ký tự"
            autoFocus
          />
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              className="cp-btn cp-btn-primary"
              disabled={busy || resetPassword.length < 4}
              onClick={doReset}
            >
              Đặt mật khẩu
            </button>
            <button
              type="button"
              className="cp-btn cp-btn-ghost"
              disabled={busy}
              onClick={() => setResetting(null)}
            >
              Hủy
            </button>
          </div>
        </Modal>
      )}

      {/* ───────── Hộp thoại xóa ───────── */}
      {deleting && (
        <Modal
          title={`Xóa quản trị viên "${deleting.username}"?`}
          onClose={() => setDeleting(null)}
        >
          <div className="space-y-3 text-sm">
            <p>Sau khi xóa:</p>
            <ul className="ml-4 list-disc space-y-1 text-[var(--cp-text-muted)]">
              <li>Người đó không đăng nhập được nữa</li>
              <li>
                Giáo trình, mục lục và ô bài tập họ soạn{" "}
                <b>vẫn còn nguyên</b>
              </li>
              <li>
                Bài họ đã giao <b>vẫn nằm trong danh sách học viên</b>, vẫn làm
                và chấm điểm bình thường
              </li>
              <li>
                Nhưng <b>thống kê của những đợt giao đó bị khóa</b> — không ai
                mở xem được nữa, kể cả bạn
              </li>
            </ul>
            <p className="rounded-md border border-[var(--cp-border-strong)] bg-[var(--cp-warn-soft)] px-3 py-2 text-[var(--cp-text)]">
              Tên tài khoản này vẫn bị giữ chỗ, không tạo lại trùng tên được.
            </p>
          </div>

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              className="cp-btn cp-btn-danger"
              disabled={busy}
              onClick={doDelete}
            >
              {busy ? "Đang xóa…" : "Xóa quản trị viên"}
            </button>
            <button
              type="button"
              className="cp-btn cp-btn-ghost"
              disabled={busy}
              onClick={() => setDeleting(null)}
            >
              Hủy
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-4"
      onClick={onClose}
    >
      <div
        className="cp-card w-full max-w-[480px] px-6 py-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="mb-3 text-base font-semibold">{title}</h3>
        {children}
      </div>
    </div>
  );
}
