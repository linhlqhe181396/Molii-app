import Link from "next/link";
import AppHeader from "@/components/AppHeader";
import LogoUploader from "@/app/admin/LogoUploader";
import { requireManager } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLE_LABELS } from "@/lib/roles";
import ManagerAdmins from "./ManagerAdmins";

export const metadata = { title: "Quản lý — Chinese Practice" };

export default async function ManagerPage() {
  const session = await requireManager();

  const [admins, deletedAdmins, bookCount, classCount, studentCount] =
    await Promise.all([
      db.user.findMany({
        where: { role: "admin", deletedAt: null },
        orderBy: { username: "asc" },
        select: {
          id: true,
          username: true,
          passwordPlain: true,
          createdAt: true,
        },
      }),
      db.user.findMany({
        where: { role: "admin", deletedAt: { not: null } },
        orderBy: { deletedAt: "desc" },
        select: { id: true, username: true, deletedAt: true },
      }),
      db.book.count({ where: { deletedAt: null } }),
      db.class.count(),
      db.user.count({ where: { role: "student", deletedAt: null } }),
    ]);

  // Đếm số đợt giao đang bị khóa thống kê, để nói rõ hậu quả của việc đã xóa
  const lockedAssignments =
    deletedAdmins.length === 0
      ? 0
      : await db.assignment.count({
          where: { createdById: { in: deletedAdmins.map((a) => a.id) } },
        });

  return (
    <>
      <AppHeader
        trail={[{ label: "home", href: "/manager" }, { label: "Khu quản lý" }]}
        username={session.username}
        roleLabel={ROLE_LABELS[session.role]}
      />

      <main className="mx-auto max-w-[860px] px-6 py-8">
        <div className="mb-6">
          <h1 className="text-xl font-semibold">Khu quản lý</h1>
          <p className="mt-0.5 text-sm text-[var(--cp-text-muted)]">
            Ba việc chỉ tài khoản quản lý làm được: xem và đặt lại mật khẩu
            quản trị viên, xóa quản trị viên, đổi logo. Mọi việc còn lại —
            soạn giáo trình, mở lớp, giao bài, kể cả xóa giáo trình và xóa
            lớp — quản trị viên vẫn làm bình thường như trước.
          </p>
        </div>

        {/* ───────── Tổng quan ───────── */}
        <section className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Giáo trình" value={bookCount} href="/admin" />
          <Stat label="Lớp học" value={classCount} href="/admin" />
          <Stat label="Học viên" value={studentCount} />
          <Stat label="Quản trị viên" value={admins.length} />
        </section>

        {/* ───────── Quản trị viên ───────── */}
        <section className="mb-8">
          <ManagerAdmins
            admins={admins.map((a) => ({
              id: a.id,
              username: a.username,
              password: a.passwordPlain,
              createdAt: a.createdAt.toISOString(),
            }))}
          />
        </section>

        {/* ───────── Đã xóa ───────── */}
        {deletedAdmins.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-2 text-[0.95rem] font-semibold">
              Quản trị viên đã xóa ({deletedAdmins.length})
            </h2>
            <p className="mb-3 text-sm leading-relaxed text-[var(--cp-text-muted)]">
              Giáo trình và ô bài tập họ soạn vẫn còn nguyên, học viên vẫn làm
              được những bài họ đã giao. Riêng phần theo dõi kết quả của{" "}
              <b>{lockedAssignments} đợt giao</b> thì đã đóng lại — không ai mở
              xem được nữa, kể cả bạn.
            </p>

            <ul className="cp-card divide-y divide-[var(--cp-border)] overflow-hidden text-sm">
              {deletedAdmins.map((a) => (
                <li
                  key={a.id}
                  className="flex items-center gap-3 px-5 py-2.5 text-[var(--cp-text-muted)]"
                >
                  <span className="line-through">{a.username}</span>
                  <span className="ml-auto text-xs">
                    xóa{" "}
                    {a.deletedAt
                      ? new Date(a.deletedAt).toLocaleDateString("vi-VN")
                      : ""}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* ───────── Giao diện ───────── */}
        <section>
          <h2 className="mb-3 text-[0.95rem] font-semibold">Giao diện</h2>
          <LogoUploader />
        </section>
      </main>
    </>
  );
}

function Stat({
  label,
  value,
  href,
}: {
  label: string;
  value: number;
  href?: string;
}) {
  const inner = (
    <>
      <div className="text-2xl font-semibold">{value}</div>
      <div className="text-xs text-[var(--cp-text-muted)]">{label}</div>
    </>
  );

  return href ? (
    <Link
      href={href}
      className="cp-card px-4 py-3 transition hover:border-[var(--cp-primary)]"
    >
      {inner}
    </Link>
  ) : (
    <div className="cp-card px-4 py-3">{inner}</div>
  );
}
