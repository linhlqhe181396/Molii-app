import Link from "next/link";
import AppHeader from "@/components/AppHeader";
import { requireAdmin } from "@/lib/auth";
import { CAN, ROLE_LABELS } from "@/lib/roles";
import { db } from "@/lib/db";
import { fileUrl } from "@/lib/upload";

export const metadata = { title: "Quản trị — Chinese Practice" };

export default async function AdminHomePage() {
  const session = await requireAdmin();

  const [books, classes, adminCount] = await Promise.all([
    db.book.findMany({
      where: { deletedAt: null },
      orderBy: { title: "asc" },
      include: { coverAsset: true },
    }),
    db.class.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { students: true } } },
    }),
    db.user.count({
      where: { role: "admin", isActive: true, deletedAt: null },
    }),
  ]);

  return (
    <>
      <AppHeader
        trail={[{ label: "home", href: "/admin" }]}
        username={session.username}
        roleLabel={ROLE_LABELS[session.role]}
      />

      <main className="mx-auto max-w-[1200px] px-6 py-8">
        {/* ───────── Các giáo trình ───────── */}
        <section className="mb-10">
          <h2 className="mb-4 text-[0.95rem] font-semibold">Các giáo trình</h2>

          <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-5">
            {books.map((book) => (
              <Link
                key={book.id}
                href={`/admin/books/${book.id}`}
                className="cp-card group overflow-hidden transition hover:border-[var(--cp-primary)]"
              >
                <div className="flex aspect-[3/4] items-center justify-center bg-[#f6ecd6]">
                  {book.coverAsset ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={fileUrl(book.coverAsset.filePath)}
                      alt={book.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-3xl text-[#c9b791]">中</span>
                  )}
                </div>
                <div className="px-3 py-2.5">
                  <div className="truncate text-sm font-medium">
                    {book.title}
                  </div>
                </div>
              </Link>
            ))}

            <Link
              href="/admin/books/new"
              className="cp-card flex aspect-[3/4] flex-col items-center justify-center gap-2 border-dashed text-[var(--cp-text-muted)] transition hover:border-[var(--cp-primary)] hover:text-[var(--cp-primary)]"
            >
              <span className="text-3xl leading-none">+</span>
              <span className="text-sm">Thêm giáo trình</span>
            </Link>
          </div>
        </section>

        {/* ───────── Lớp học ───────── */}
        <section className="mb-10">
          <h2 className="mb-4 text-[0.95rem] font-semibold">Lớp học</h2>

          <div className="flex flex-wrap items-center gap-2.5">
            {classes.map((cls) => (
              <Link
                key={cls.id}
                href={`/admin/classes/${cls.id}`}
                className="cp-card px-4 py-2.5 text-sm transition hover:border-[var(--cp-primary)]"
              >
                <span className="font-medium">{cls.name}</span>
                <span className="ml-2 text-xs text-[var(--cp-text-muted)]">
                  {cls._count.students} học viên
                </span>
              </Link>
            ))}

            <Link
              href="/admin/classes/new"
              className="cp-card border-dashed px-4 py-2.5 text-sm text-[var(--cp-text-muted)] transition hover:border-[var(--cp-primary)] hover:text-[var(--cp-primary)]"
            >
              + Thêm lớp
            </Link>
          </div>
        </section>

        {/* ───────── Quản trị viên ───────── */}
        <section>
          <h2 className="mb-4 text-[0.95rem] font-semibold">Quản trị viên</h2>

          <div className="cp-card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div className="text-sm text-[var(--cp-text-muted)]">
              Hiện có {adminCount} tài khoản quản trị. Mọi quản trị viên đều
              thấy và quản lý được tất cả các lớp.
            </div>

            <div className="flex gap-2">
              <Link href="/admin/admins" className="cp-btn cp-btn-ghost text-sm">
                + Thêm admin
              </Link>

              {/* Đổi logo, xem mật khẩu và xóa tài khoản nằm bên khu quản lý */}
              {CAN.enterManagerArea(session.role) && (
                <Link href="/manager" className="cp-btn cp-btn-primary text-sm">
                  Khu quản lý
                </Link>
              )}
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
