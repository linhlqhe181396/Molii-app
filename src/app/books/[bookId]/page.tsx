import Link from "next/link";
import { notFound } from "next/navigation";
import AppHeader from "@/components/AppHeader";
import { requireStudent } from "@/lib/auth";
import { db } from "@/lib/db";
import { firstReadableEntry, getTocTree, type TocNode } from "@/lib/toc";
import { fileUrl } from "@/lib/upload";

export default async function BookIntroPage({
  params,
}: {
  params: Promise<{ bookId: string }>;
}) {
  const session = await requireStudent();
  const { bookId } = await params;
  const id = Number(bookId);
  if (!Number.isInteger(id)) notFound();

  // Bắt buộc lọc deletedAt — giáo trình đã xóa phải biến mất khỏi màn hình
  // học viên ngay lập tức (quy tắc số 22).
  const book = await db.book.findFirst({
    where: { id, deletedAt: null },
    include: { coverAsset: true },
  });
  if (!book) notFound();

  const [tree, progress] = await Promise.all([
    getTocTree(id),
    db.studentBookProgress.findUnique({
      where: { studentId_bookId: { studentId: session.userId, bookId: id } },
    }),
  ]);

  const firstEntry = firstReadableEntry(tree);
  const resumeEntryId = progress?.lastTocEntryId ?? null;
  const startEntryId = resumeEntryId ?? firstEntry?.id ?? null;
  const isResuming = resumeEntryId != null;

  return (
    <>
      <AppHeader
        trail={[
          { label: "home", href: "/home" },
          { label: book.title },
        ]}
        username={session.username}
        roleLabel="Học viên"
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

            <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
              {book.lessonCount != null && (
                <Row label="Số bài" value={String(book.lessonCount)} />
              )}
              {book.publisher && (
                <Row label="Nhà xuất bản" value={book.publisher} />
              )}
              {book.isbn && <Row label="ISBN" value={book.isbn} />}
              {book.publishedAt && (
                <Row
                  label="Thời gian xuất bản"
                  value={new Intl.DateTimeFormat("vi-VN").format(
                    book.publishedAt,
                  )}
                />
              )}
            </dl>

            {startEntryId ? (
              <Link
                href={`/books/${book.id}/study?toc=${startEntryId}`}
                className="cp-btn cp-btn-primary mt-5"
              >
                {isResuming ? "Học tiếp" : "Bắt đầu học"}
              </Link>
            ) : (
              <p className="mt-5 rounded-lg bg-[#faf3e3] px-3 py-2 text-sm text-[var(--cp-text-muted)]">
                Giáo trình này chưa có nội dung nào. Chờ giáo viên thiết lập.
              </p>
            )}
          </div>
        </div>

        <div className="cp-card p-6">
          <h2 className="mb-4 text-[0.95rem] font-semibold">Mục lục</h2>

          {tree.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--cp-text-muted)]">
              Chưa có mục lục.
            </p>
          ) : (
            <ul className="text-sm">
              {tree.map((parent) => (
                <TocItem key={parent.id} node={parent} bookId={book.id} depth={0} />
              ))}
            </ul>
          )}
        </div>
      </main>
    </>
  );
}

function TocItem({
  node,
  bookId,
  depth,
}: {
  node: TocNode;
  bookId: number;
  depth: number;
}) {
  // Đầu mục cha không có trang riêng vẫn bấm được — hệ thống sẽ tự nhảy
  // xuống đầu mục con đầu tiên (quy tắc số 5).
  // Mọi đầu mục đều là một trang thật, nên đầu mục nào cũng mở được
  const openable = true;

  return (
    <li>
      {openable ? (
        // Cả dòng là một liên kết, bấm chỗ nào cũng vào thẳng giáo trình tại
        // đúng đầu mục đó. Trước đây chỉ mỗi chữ bấm được nên rất khó trúng.
        <Link
          href={`/books/${bookId}/study?toc=${node.id}`}
          style={{ paddingLeft: 12 + depth * 20 }}
          className={[
            "group flex items-center gap-3 rounded-lg py-2 pr-3 transition",
            "hover:bg-[var(--cp-primary-soft)]",
            depth === 0 ? "font-medium" : "text-[var(--cp-text-muted)]",
          ].join(" ")}
        >
          <span className="min-w-0 flex-1 truncate group-hover:text-[var(--cp-primary)]">
            {node.title}
          </span>

          <span className="shrink-0 text-[var(--cp-text-muted)] transition group-hover:translate-x-0.5 group-hover:text-[var(--cp-primary)]">
            ›
          </span>
        </Link>
      ) : (
        <div
          style={{ paddingLeft: 12 + depth * 20 }}
          className="py-2 pr-3 text-[#c9b791]"
          title="Chưa có nội dung"
        >
          {node.title}
        </div>
      )}

      {node.children.length > 0 && (
        <ul>
          {node.children.map((child) => (
            <TocItem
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
