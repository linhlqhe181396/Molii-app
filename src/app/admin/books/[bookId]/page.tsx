import Link from "next/link";
import { notFound } from "next/navigation";
import AppHeader from "@/components/AppHeader";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { getTocTree } from "@/lib/toc";
import { fileUrl } from "@/lib/upload";

export default async function AdminBookPage({
  params,
}: {
  params: Promise<{ bookId: string }>;
}) {
  const session = await requireAdmin();
  const { bookId } = await params;
  const id = Number(bookId);
  if (!Number.isInteger(id)) notFound();

  const book = await db.book.findFirst({
    where: { id, deletedAt: null },
    include: { coverAsset: true },
  });
  if (!book) notFound();

  const tree = await getTocTree(id);
  const totalAssigned = tree.reduce(
    (sum, p) => sum + p.pageCount + p.children.reduce((s, c) => s + c.pageCount, 0),
    0,
  );

  return (
    <>
      <AppHeader
        trail={[
          { label: "home", href: "/admin" },
          { label: book.title },
        ]}
        username={session.username}
        roleLabel="Quản trị viên"
      />

      <main className="mx-auto max-w-[1000px] px-6 py-8">
        <div className="cp-card mb-6 flex gap-6 p-6">
          <div className="w-[160px] shrink-0">
            {book.coverAsset ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={fileUrl(book.coverAsset.filePath)}
                alt={book.title}
                className="w-full rounded-lg border border-[var(--cp-border)]"
              />
            ) : (
              <div className="flex aspect-[3/4] items-center justify-center rounded-lg bg-[#f6ecd6] text-3xl text-[#c9b791]">
                中
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-semibold">{book.title}</h1>

            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
              <Row label="Số trang" value={String(book.pageCount)} />
              <Row
                label="Số bài"
                value={book.lessonCount != null ? String(book.lessonCount) : "—"}
              />
              <Row label="Nhà xuất bản" value={book.publisher ?? "—"} />
              <Row label="ISBN" value={book.isbn ?? "—"} />
              <Row
                label="Thời gian xuất bản"
                value={
                  book.publishedAt
                    ? new Intl.DateTimeFormat("vi-VN").format(book.publishedAt)
                    : "—"
                }
              />
              <Row
                label="Trang đã gán mục lục"
                value={`${totalAssigned} / ${book.pageCount}`}
              />
            </dl>

            <Link
              href={`/admin/books/${book.id}/edit`}
              className="cp-btn cp-btn-primary mt-5"
            >
              Sửa giáo trình
            </Link>
          </div>
        </div>

        {/* Mục lục */}
        <div className="cp-card p-6">
          <h2 className="mb-4 text-[0.95rem] font-semibold">Mục lục</h2>

          {tree.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--cp-text-muted)]">
              Chưa có đầu mục nào. Bấm &ldquo;Sửa giáo trình&rdquo; để tạo mục lục.
              <br />
              Học viên chỉ xem được những trang đã nằm trong một đầu mục.
            </p>
          ) : (
            <ul className="text-sm">
              {tree.map((parent) => (
                <li key={parent.id} className="mb-1">
                  {/* Bấm vào đầu mục mở thẳng màn hình sửa tại đúng đầu mục đó */}
                  <Link
                    href={`/admin/books/${book.id}/edit?toc=${parent.id}`}
                    className="flex items-baseline gap-2 rounded-md px-2 py-1 font-medium transition hover:bg-[var(--cp-primary-soft)] hover:text-[var(--cp-primary)]"
                  >
                    <span>{parent.title}</span>
                    <PageBadge node={parent} />
                  </Link>
                  {parent.children.length > 0 && (
                    <ul className="ml-5">
                      {parent.children.map((child) => (
                        <li key={child.id}>
                          <Link
                            href={`/admin/books/${book.id}/edit?toc=${child.id}`}
                            className="flex items-baseline gap-2 rounded-md px-2 py-1 text-[var(--cp-text-muted)] transition hover:bg-[var(--cp-primary-soft)] hover:text-[var(--cp-primary)]"
                          >
                            <span>{child.title}</span>
                            <PageBadge node={child} />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}

          {totalAssigned < book.pageCount && (
            <p className="mt-4 rounded-lg border border-[var(--cp-warn)] bg-[var(--cp-warn-soft)] px-3 py-2 text-xs text-[var(--cp-warn)]">
              Còn {book.pageCount - totalAssigned} trang chưa thuộc đầu mục nào.
              Học viên sẽ không nhìn thấy những trang đó.
            </p>
          )}
        </div>
      </main>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <dt className="text-[var(--cp-text-muted)]">{label}:</dt>
      <dd>{value}</dd>
    </div>
  );
}

function PageBadge({
  node,
}: {
  node: { pageFrom: number | null; pageTo: number | null };
}) {
  if (node.pageFrom == null) {
    return (
      <span className="text-xs text-[var(--cp-text-muted)]">(chưa gán trang)</span>
    );
  }
  return (
    <span className="text-xs text-[var(--cp-text-muted)]">
      trang {node.pageFrom}
      {node.pageTo !== node.pageFrom && `–${node.pageTo}`}
    </span>
  );
}
