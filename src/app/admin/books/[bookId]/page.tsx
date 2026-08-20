import Link from "next/link";
import AppHeader from "@/components/AppHeader";
import BookMissing from "@/components/BookMissing";
import { lookupAdminBook } from "@/lib/adminBook";
import { requireAdmin } from "@/lib/auth";
import { CAN, ROLE_LABELS } from "@/lib/roles";
import { db } from "@/lib/db";
import { getTocTree, type TocNode } from "@/lib/toc";
import { fileUrl } from "@/lib/upload";
import BookActions from "./BookActions";

export default async function AdminBookPage({
  params,
}: {
  params: Promise<{ bookId: string }>;
}) {
  const session = await requireAdmin();
  const { bookId } = await params;
  const found = await lookupAdminBook(bookId);
  if (!found.ok) {
    return (
      <BookMissing
        bookId={bookId}
        reason={found.reason}
        deletedAt={found.deletedAt}
      />
    );
  }
  const id = found.id;

  const book = await db.book.findUniqueOrThrow({
    where: { id },
    include: { coverAsset: true },
  });

  const [tree, assignmentCount] = await Promise.all([
    getTocTree(id),
    db.assignment.count({ where: { bookId: id } }),
  ]);
  // Đếm số TRANG KHÁC NHAU đã được gán. Đầu mục con dùng chung trang với
  // đầu mục lớn nên cộng dồn từng đầu mục sẽ ra con số lớn hơn cả số trang
  // của cuốn sách.
  const assignedPages = new Set<number>();
  const collect = (nodes: typeof tree) => {
    for (const n of nodes) {
      if (n.pageFrom != null && n.pageTo != null) {
        for (let p = n.pageFrom; p <= n.pageTo; p++) assignedPages.add(p);
      }
      collect(n.children);
    }
  };
  collect(tree);
  const totalAssigned = assignedPages.size;

  return (
    <>
      <AppHeader
        trail={[
          { label: "home", href: "/admin" },
          { label: book.title },
        ]}
        username={session.username}
        roleLabel={ROLE_LABELS[session.role]}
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

            <BookActions
              bookId={book.id}
              bookTitle={book.title}
              assignmentCount={assignmentCount}
              canDelete={CAN.deleteBook(session.role)}
            />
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
              {tree.map((node) => (
                <TocBranch
                  key={node.id}
                  node={node}
                  bookId={book.id}
                  depth={0}
                />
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

/** Một đầu mục và toàn bộ nhánh dưới nó — mục lục sâu tối đa 3 tầng. */
function TocBranch({
  node,
  bookId,
  depth,
}: {
  node: TocNode;
  bookId: number;
  depth: number;
}) {
  return (
    <li className={depth === 0 ? "mb-1" : undefined}>
      {/* Bấm vào đầu mục mở thẳng màn hình sửa tại đúng đầu mục đó */}
      <Link
        href={`/admin/books/${bookId}/edit?toc=${node.id}`}
        style={{ paddingLeft: 8 + depth * 20 }}
        className={[
          "flex items-baseline gap-2 rounded-md py-1 pr-2 transition",
          "hover:bg-[var(--cp-primary-soft)] hover:text-[var(--cp-primary)]",
          depth === 0
            ? "font-medium"
            : depth === 1
              ? ""
              : "text-[var(--cp-text-muted)]",
        ].join(" ")}
      >
        <span>{node.title}</span>
      </Link>

      {node.children.length > 0 && (
        <ul>
          {node.children.map((child) => (
            <TocBranch
              key={child.id}
              node={child}
              bookId={bookId}
              depth={depth + 1}
            />
          ))}
        </ul>
      )}
    </li>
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

