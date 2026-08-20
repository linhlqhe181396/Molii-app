import { notFound } from "next/navigation";
import Link from "next/link";
import AppHeader from "@/components/AppHeader";
import { sweepAbandonedAttempts } from "@/lib/assignedAttempts";
import { requireAdmin } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/roles";
import { db } from "@/lib/db";
import { listAssignments } from "@/lib/assignments";
import { getClassStats, type StudentStat } from "@/lib/stats";

export const metadata = { title: "Thống kê — Chinese Practice" };

function fmtDuration(seconds: number | null): string {
  if (seconds == null) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}′${String(s).padStart(2, "0")}″` : `${s}″`;
}

export default async function ClassStatsPage({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  const session = await requireAdmin();
  const { classId } = await params;
  const id = Number(classId);
  if (!Number.isInteger(id)) notFound();

  const cls = await db.class.findUnique({ where: { id } });
  if (!cls) notFound();

  await sweepAbandonedAttempts();

  const [stats, assignments]: [StudentStat[], Awaited<ReturnType<typeof listAssignments>>] =
    await Promise.all([getClassStats(id), listAssignments(id)]);

  // Đợt giao nào có người tạo đã bị xóa thì kết quả của nó không được tính
  // vào các con số phía trên. Đếm ra đây để nói thẳng, chứ để im thì giáo
  // viên nhìn thấy số nhỏ hơn thực tế mà không hiểu vì sao.
  const lockedCount = await db.assignment.count({
    where: { classId: id, createdBy: { is: { deletedAt: { not: null } } } },
  });

  return (
    <>
      <AppHeader
        trail={[
          { label: "home", href: "/admin" },
          { label: cls.name, href: `/admin/classes/${id}` },
          { label: "Thống kê" },
        ]}
        username={session.username}
        roleLabel={ROLE_LABELS[session.role]}
      />

      <main className="mx-auto max-w-[900px] space-y-6 px-6 py-8">
        <div>
          <h1 className="text-xl font-semibold">Thống kê — {cls.name}</h1>
          <p className="mt-0.5 text-sm text-[var(--cp-text-muted)]">
            Chỉ tính bài được giao. Học viên tự vào giáo trình luyện thêm không
            được tính vào đây.
          </p>
        </div>

        {lockedCount > 0 && (
          <div className="rounded-lg border border-[var(--cp-border-strong)] bg-[#faf3e3] px-4 py-3 text-sm leading-relaxed">
            <b>{lockedCount} đợt giao</b> của lớp này đã bị khóa thống kê, vì
            người giao chúng đã bị xóa khỏi hệ thống. Học viên vẫn làm được
            những bài đó, nhưng kết quả không còn nằm trong các con số dưới
            đây và không mở xem lại được.
          </div>
        )}

        <section className="cp-card overflow-hidden">
          <div className="border-b border-[var(--cp-border)] px-5 py-3 text-[0.95rem] font-semibold">
            Tổng quan
          </div>

          {stats.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-[var(--cp-text-muted)]">
              Lớp chưa có học viên nào.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--cp-border)] text-left text-xs text-[var(--cp-text-muted)]">
                  <th className="px-5 py-2 font-medium">Học viên</th>
                  <th className="px-3 py-2 font-medium">Đã làm</th>
                  <th className="px-3 py-2 font-medium">Số câu đúng</th>
                  <th className="px-3 py-2 font-medium">Số lượt</th>
                  <th className="px-5 py-2 font-medium">TB mỗi lượt</th>
                </tr>
              </thead>
              <tbody>
                {stats.map((s) => (
                  <tr
                    key={s.studentId}
                    className="border-b border-[var(--cp-border)] last:border-b-0"
                  >
                    <td className="px-5 py-2 font-medium">{s.username}</td>
                    <td className="px-3 py-2">
                      {s.doneCount}/{s.assignedCount}
                    </td>
                    <td className="px-3 py-2">
                      {s.totalSum > 0 ? `${s.correctSum}/${s.totalSum}` : "—"}
                    </td>
                    <td className="px-3 py-2">{s.attemptCount}</td>
                    <td className="px-5 py-2">{fmtDuration(s.avgSeconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* ───────── Từng đợt đã giao ───────── */}
        <section className="cp-card overflow-hidden">
          <div className="border-b border-[var(--cp-border)] px-5 py-3 text-[0.95rem] font-semibold">
            Các đợt đã giao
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
                    <div className="truncate font-medium">{a.title}</div>
                    <div className="mt-0.5 truncate text-xs text-[var(--cp-text-muted)]">
                      {a.bookTitle} · {a.blockCount} ô · giao{" "}
                      {new Intl.DateTimeFormat("vi-VN", {
                        dateStyle: "short",
                        timeStyle: "short",
                      }).format(a.assignedAt)}
                      {a.deadline && (
                        <>
                          {" "}
                          · hạn{" "}
                          {new Intl.DateTimeFormat("vi-VN", {
                            dateStyle: "short",
                            timeStyle: "short",
                          }).format(a.deadline)}
                        </>
                      )}
                    </div>
                  </div>

                  {a.statsLocked ? (
                    <span className="shrink-0 rounded-full bg-[#efe7d4] px-2 py-0.5 text-xs text-[var(--cp-text-muted)]">
                      Thống kê đã khóa
                    </span>
                  ) : (
                    <>
                      <span className="shrink-0 text-xs font-medium">
                        Đã làm {a.doneStudents}/{a.totalStudents}
                      </span>
                      <Link
                        href={`/admin/classes/${id}/stats/${a.id}`}
                        className="shrink-0 text-xs text-[var(--cp-primary)] underline-offset-2 hover:underline"
                      >
                        Chi tiết
                      </Link>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <Link
          href={`/admin/classes/${id}`}
          className="cp-btn cp-btn-ghost text-sm"
        >
          ← Về lớp {cls.name}
        </Link>
      </main>
    </>
  );
}
