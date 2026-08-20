"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { BLOCK_TYPE_NAMES, type BlockType } from "@/lib/types";

export interface StudentRow {
  id: number;
  username: string;
  displayName: string | null;
  createdAt: string;
}

export interface AssignmentRow {
  id: number;
  title: string;
  bookTitle: string;
  assignedAt: string;
  deadline: string | null;
  totalStudents: number;
  /** null = thống kê đã bị khóa vì người giao bài đã bị xóa */
  doneStudents: number | null;
  createdByName: string;
  statsLocked: boolean;
  blockCount: number;
  /** Dạng của từng ô trong đợt giao, theo thứ tự */
  blockTypes: number[];
  hasTimeLimit: boolean;
  hasAttemptLimit: boolean;
}

interface Props {
  classId: number;
  className: string;
  students: StudentRow[];
  /** Tên các lớp khác — dùng cho ô chọn lớp đích khi chuyển lớp */
  otherClassNames: string[];
  assignments: AssignmentRow[];
  /** Tài khoản đang đăng nhập có phải quản lý không — quyết định hiện nút xóa */
  canDelete: boolean;
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ClassView({
  classId,
  className,
  students,
  otherClassNames,
  assignments,
  canDelete,
}: Props) {
  const router = useRouter();

  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Hộp thoại đang mở: thêm học viên / chuyển lớp / xác nhận gỡ
  const [dialog, setDialog] = useState<"add" | "move" | "remove" | null>(null);

  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [moveTarget, setMoveTarget] = useState(otherClassNames[0] ?? "");

  const selectedIds = useMemo(() => [...checked], [checked]);
  const allChecked = students.length > 0 && checked.size === students.length;

  function toggle(id: number) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setChecked(allChecked ? new Set() : new Set(students.map((s) => s.id)));
  }

  async function call(url: string, init: RequestInit): Promise<boolean> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(url, {
        headers: { "Content-Type": "application/json" },
        ...init,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Thao tác không thành công");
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

  async function addStudent() {
    const ok = await call(`/api/classes/${classId}/students`, {
      method: "POST",
      body: JSON.stringify({ username: newUsername, password: newPassword }),
    });
    if (!ok) return;
    setNotice(`Đã thêm "${newUsername.trim()}" vào lớp`);
    setNewUsername("");
    setNewPassword("");
    setDialog(null);
    router.refresh();
  }

  async function removeSelected() {
    const ok = await call(`/api/classes/${classId}/students`, {
      method: "PATCH",
      body: JSON.stringify({ action: "remove", studentIds: selectedIds }),
    });
    if (!ok) return;
    setNotice(`Đã gỡ ${selectedIds.length} học viên khỏi lớp`);
    setChecked(new Set());
    setDialog(null);
    router.refresh();
  }

  async function moveSelected() {
    const ok = await call(`/api/classes/${classId}/students`, {
      method: "PATCH",
      body: JSON.stringify({
        action: "move",
        studentIds: selectedIds,
        targetClassName: moveTarget,
      }),
    });
    if (!ok) return;
    setNotice(`Đã chuyển ${selectedIds.length} học viên sang lớp "${moveTarget}"`);
    setChecked(new Set());
    setDialog(null);
    router.refresh();
  }

  async function deleteAssignment(id: number, title: string) {
    if (!confirm(`Xóa đợt giao "${title}"?\n\nToàn bộ bài làm và thống kê của đợt này sẽ mất.`)) {
      return;
    }
    const ok = await call(`/api/assignments/${id}`, { method: "DELETE" });
    if (!ok) return;
    setNotice("Đã xóa đợt giao");
    router.refresh();
  }

  async function deleteClass() {
    if (!confirm(`Xóa lớp "${className}"?`)) return;
    const ok = await call(`/api/classes/${classId}`, { method: "DELETE" });
    if (!ok) return;
    router.push("/admin");
    router.refresh();
  }

  // Không tích ai = giao cho cả lớp
  const assignHref =
    selectedIds.length > 0
      ? `/admin/classes/${classId}/assign?students=${selectedIds.join(",")}`
      : `/admin/classes/${classId}/assign`;

  return (
    <div className="space-y-8">
      {/* ───────── Tiêu đề ───────── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{className}</h1>
          <p className="mt-0.5 text-sm text-[var(--cp-text-muted)]">
            {students.length} học viên · {assignments.length} đợt đã giao
          </p>
        </div>
        {canDelete && students.length === 0 && (
          <button
            type="button"
            onClick={deleteClass}
            disabled={busy}
            className="cp-btn cp-btn-ghost text-sm"
          >
            Xóa lớp
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-md bg-[var(--cp-danger-soft)] px-4 py-2.5 text-sm text-[var(--cp-danger)]">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-md bg-[var(--cp-success-soft)] px-4 py-2.5 text-sm text-[var(--cp-success)]">
          {notice}
        </div>
      )}

      {/* ───────── Học viên ───────── */}
      <section className="cp-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--cp-border)] px-5 py-3">
          <h2 className="text-[0.95rem] font-semibold">Học viên</h2>
          <button
            type="button"
            className="cp-btn cp-btn-ghost text-sm"
            onClick={() => setDialog("add")}
          >
            + Thêm học viên
          </button>
        </div>

        {students.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-[var(--cp-text-muted)]">
            Lớp chưa có học viên nào.
          </div>
        ) : (
          <>
            <label className="flex cursor-pointer items-center gap-2.5 border-b border-[var(--cp-border)] px-5 py-2.5 text-sm text-[var(--cp-text-muted)]">
              <input
                type="checkbox"
                checked={allChecked}
                onChange={toggleAll}
                className="h-4 w-4 accent-[var(--cp-primary)]"
              />
              Chọn hết
              {checked.size > 0 && (
                <span className="ml-1 text-[var(--cp-primary)]">
                  (đang chọn {checked.size})
                </span>
              )}
            </label>

            <ul>
              {students.map((s) => (
                <li
                  key={s.id}
                  className="border-b border-[var(--cp-border)] last:border-b-0"
                >
                  <label className="flex cursor-pointer items-center gap-3 px-5 py-2.5 text-sm hover:bg-[var(--cp-primary-soft)]">
                    <input
                      type="checkbox"
                      checked={checked.has(s.id)}
                      onChange={() => toggle(s.id)}
                      className="h-4 w-4 accent-[var(--cp-primary)]"
                    />
                    <span className="font-medium">{s.username}</span>
                    {s.displayName && s.displayName !== s.username && (
                      <span className="text-[var(--cp-text-muted)]">
                        ({s.displayName})
                      </span>
                    )}
                    <span className="ml-auto text-xs text-[var(--cp-text-muted)]">
                      vào lớp {fmtDate(s.createdAt)}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {/* ───────── Bốn nút thao tác ───────── */}
      <div className="flex flex-wrap gap-2.5">
        <Link href={assignHref} className="cp-btn cp-btn-primary text-sm">
          Giao bài tập
          {selectedIds.length > 0
            ? ` (${selectedIds.length} học viên)`
            : " (cả lớp)"}
        </Link>

        <Link
          href={`/admin/classes/${classId}/stats`}
          className="cp-btn cp-btn-ghost text-sm"
        >
          Thống kê
        </Link>

        <button
          type="button"
          className="cp-btn cp-btn-ghost text-sm"
          disabled={selectedIds.length === 0 || busy}
          onClick={() => setDialog("remove")}
        >
          Xóa khỏi lớp
        </button>

        <button
          type="button"
          className="cp-btn cp-btn-ghost text-sm"
          disabled={selectedIds.length === 0 || otherClassNames.length === 0 || busy}
          onClick={() => setDialog("move")}
        >
          Chuyển lớp
        </button>
      </div>

      {/* ───────── Bài đã giao ───────── */}
      <section className="cp-card overflow-hidden">
        <div className="border-b border-[var(--cp-border)] px-5 py-3">
          <h2 className="text-[0.95rem] font-semibold">Bài đã giao</h2>
        </div>

        {assignments.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-[var(--cp-text-muted)]">
            Chưa giao bài nào cho lớp này.
          </div>
        ) : (
          <ul>
            {assignments.map((a) => (
              <li
                key={a.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[var(--cp-border)] px-5 py-3 text-sm last:border-b-0"
              >
                <div className="min-w-0 flex-1">
                  <BlockTypeChips types={a.blockTypes} />
                  <div className="mt-1 text-xs text-[var(--cp-text-muted)]">
                    {a.bookTitle} · {a.blockCount} ô bài tập · giao{" "}
                    {fmtDate(a.assignedAt)}
                    {a.deadline && ` · hạn ${fmtDate(a.deadline)}`}
                    {a.hasTimeLimit && " · có đếm ngược"}
                    {a.hasAttemptLimit && " · giới hạn số lần"}
                  </div>
                </div>

                <div className="shrink-0 text-xs">
                  {a.statsLocked ? (
                    <span
                      title={`Người giao đợt này (${a.createdByName}) đã bị xóa khỏi hệ thống. Học viên vẫn làm bài bình thường, nhưng phần theo dõi kết quả đã đóng lại.`}
                      className="rounded-full bg-[#efe7d4] px-2 py-0.5 text-[var(--cp-text-muted)]"
                    >
                      Thống kê đã khóa
                    </span>
                  ) : (
                    <span className="font-medium">
                      Đã làm {a.doneStudents}/{a.totalStudents}
                    </span>
                  )}
                </div>

                {!a.statsLocked && (
                  <Link
                    href={`/admin/classes/${classId}/stats/${a.id}`}
                    className="shrink-0 text-xs text-[var(--cp-primary)] underline-offset-2 hover:underline"
                  >
                    Chi tiết
                  </Link>
                )}

                {/* Xóa một đợt giao thì quản trị viên vẫn làm được — đây là
                    việc thường ngày của người dạy, khác với xóa cả lớp hay cả
                    giáo trình. */}
                <button
                  type="button"
                  onClick={() => deleteAssignment(a.id, a.title)}
                  disabled={busy}
                  className="shrink-0 text-xs text-[var(--cp-text-muted)] underline-offset-2 hover:text-[var(--cp-danger)] hover:underline"
                >
                  Xóa bài
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ───────── Hộp thoại: thêm học viên ───────── */}
      {dialog === "add" && (
        <Modal title="Thêm học viên" onClose={() => setDialog(null)}>
          <p className="mb-4 text-sm text-[var(--cp-text-muted)]">
            Đặt tên tài khoản và mật khẩu rồi đưa cho học viên. Nếu tên tài khoản
            đã tồn tại, hệ thống sẽ báo lại chứ không đổi mật khẩu của người đó.
          </p>

          <label className="mb-1.5 block text-sm font-medium">
            Tên tài khoản
          </label>
          <input
            className="cp-input mb-3 w-full"
            value={newUsername}
            onChange={(e) => setNewUsername(e.target.value)}
            placeholder="hocvien01"
            autoFocus
          />

          <label className="mb-1.5 block text-sm font-medium">Mật khẩu</label>
          <input
            className="cp-input w-full"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="từ 4 ký tự"
          />

          <div className="mt-5 flex gap-2">
            <button
              type="button"
              className="cp-btn cp-btn-primary"
              disabled={busy || !newUsername.trim()}
              onClick={addStudent}
            >
              Thêm
            </button>
            <button
              type="button"
              className="cp-btn cp-btn-ghost"
              onClick={() => setDialog(null)}
            >
              Hủy
            </button>
          </div>
        </Modal>
      )}

      {/* ───────── Hộp thoại: gỡ khỏi lớp ───────── */}
      {dialog === "remove" && (
        <Modal title="Gỡ khỏi lớp" onClose={() => setDialog(null)}>
          <p className="mb-4 text-sm">
            Gỡ {selectedIds.length} học viên khỏi lớp{" "}
            <strong>{className}</strong>?
          </p>
          <p className="mb-5 text-sm text-[var(--cp-text-muted)]">
            Tài khoản vẫn còn và vẫn đăng nhập được, chỉ là không thuộc lớp nào
            nữa nên sẽ không nhận bài giao. Bài đã làm vẫn giữ nguyên.
          </p>

          <div className="flex gap-2">
            <button
              type="button"
              className="cp-btn cp-btn-primary"
              disabled={busy}
              onClick={removeSelected}
            >
              Gỡ khỏi lớp
            </button>
            <button
              type="button"
              className="cp-btn cp-btn-ghost"
              onClick={() => setDialog(null)}
            >
              Hủy
            </button>
          </div>
        </Modal>
      )}

      {/* ───────── Hộp thoại: chuyển lớp ───────── */}
      {dialog === "move" && (
        <Modal title="Chuyển lớp" onClose={() => setDialog(null)}>
          <label className="mb-1.5 block text-sm font-medium">
            Chuyển {selectedIds.length} học viên sang lớp
          </label>
          <select
            className="cp-input w-full"
            value={moveTarget}
            onChange={(e) => setMoveTarget(e.target.value)}
          >
            {otherClassNames.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>

          <div className="mt-4 rounded-md border border-[var(--cp-border-strong)] bg-[var(--cp-warn-soft)] px-4 py-3 text-sm">
            <div className="mb-1 font-semibold text-[var(--cp-warn)]">
              Việc này không hoàn tác được
            </div>
            <p className="text-[var(--cp-text)]">
              Học viên sang lớp mới được coi như người mới bắt đầu: toàn bộ bài
              đã giao ở lớp cũ và điểm số, thống kê của họ ở lớp cũ sẽ bị xóa
              hẳn. Ghi chú và tiến độ đọc giáo trình thì vẫn giữ.
            </p>
          </div>

          <div className="mt-5 flex gap-2">
            <button
              type="button"
              className="cp-btn cp-btn-danger"
              disabled={busy || !moveTarget}
              onClick={moveSelected}
            >
              Tôi hiểu, chuyển lớp
            </button>
            <button
              type="button"
              className="cp-btn cp-btn-ghost"
              onClick={() => setDialog(null)}
            >
              Hủy
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/**
 * Tên các dạng bài trong một đợt giao.
 *
 * Tên đợt do giáo viên gõ thường vô nghĩa (mặc định lấy tên giáo trình), nên
 * cái thật sự cần nhìn thấy là ĐÃ GIAO DẠNG NÀO. Trùng dạng thì gộp lại kèm
 * số lượng thay vì lặp đi lặp lại cùng một chữ.
 */
function BlockTypeChips({ types }: { types: number[] }) {
  const counted: { type: number; count: number }[] = [];
  for (const t of types) {
    const last = counted.find((c) => c.type === t);
    if (last) last.count++;
    else counted.push({ type: t, count: 1 });
  }

  const shown = counted.slice(0, 4);
  const hidden = counted.length - shown.length;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {shown.map((c) => (
        <span
          key={c.type}
          className="rounded-full bg-[var(--cp-primary-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--cp-primary)]"
        >
          {BLOCK_TYPE_NAMES[c.type as BlockType] ?? `Loại ${c.type}`}
          {c.count > 1 && ` ×${c.count}`}
        </span>
      ))}
      {hidden > 0 && (
        <span className="text-xs text-[var(--cp-text-muted)]">
          và {hidden} dạng khác
        </span>
      )}
    </div>
  );
}

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-4"
      onClick={onClose}
    >
      <div
        className="cp-card w-full max-w-[440px] px-6 py-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="mb-3 text-base font-semibold">{title}</h3>
        {children}
      </div>
    </div>
  );
}
