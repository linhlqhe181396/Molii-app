import AppHeader from "@/components/AppHeader";
import BookMissing from "@/components/BookMissing";
import { lookupAdminBook } from "@/lib/adminBook";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLE_LABELS } from "@/lib/roles";
import { firstReadableEntry, getTocTree } from "@/lib/toc";
import BookEditor from "./BookEditor";

export default async function EditBookPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookId: string }>;
  searchParams: Promise<{ toc?: string }>;
}) {
  const session = await requireAdmin();
  const { bookId } = await params;
  const { toc } = await searchParams;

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

  const book = await db.book.findUniqueOrThrow({ where: { id } });
  const tree = await getTocTree(id);

  // Mở thẳng đầu mục được yêu cầu, không có thì mở đầu mục đầu tiên
  const requested = toc ? Number(toc) : NaN;
  const initialEntryId = Number.isInteger(requested)
    ? requested
    : (firstReadableEntry(tree)?.id ?? null);

  return (
    <div className="flex h-screen flex-col">
      <AppHeader
        trail={[
          { label: "home", href: "/admin" },
          { label: book.title, href: `/admin/books/${book.id}` },
          { label: "Soạn giáo trình" },
        ]}
        username={session.username}
        roleLabel={ROLE_LABELS[session.role]}
      />

      <BookEditor
        bookId={book.id}
        initialInfo={{
          title: book.title,
          lessonCount: book.lessonCount,
          // Ô nhập kiểu ngày của trình duyệt chỉ nhận đúng dạng yyyy-mm-dd
          createdAt: book.createdAt.toISOString().slice(0, 10),
        }}
        initialTree={tree}
        initialEntryId={initialEntryId}
      />
    </div>
  );
}
