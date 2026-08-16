import { notFound } from "next/navigation";
import AppHeader from "@/components/AppHeader";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { getPageOwners, getTocTree } from "@/lib/toc";
import { fileUrl } from "@/lib/upload";
import TocEditor from "./TocEditor";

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

  const id = Number(bookId);
  if (!Number.isInteger(id)) notFound();

  const book = await db.book.findFirst({ where: { id, deletedAt: null } });
  if (!book) notFound();

  const [tree, owners] = await Promise.all([
    getTocTree(id),
    getPageOwners(id),
  ]);

  // Bấm vào một đầu mục ở trang thông tin sách sẽ mở thẳng đúng đầu mục đó
  const requested = toc ? Number(toc) : NaN;
  const initialSelectedId = Number.isInteger(requested) ? requested : null;

  return (
    <div className="flex h-screen flex-col">
      <AppHeader
        trail={[
          { label: "home", href: "/admin" },
          { label: book.title, href: `/admin/books/${book.id}` },
          { label: "Sửa giáo trình" },
        ]}
        username={session.username}
        roleLabel="Quản trị viên"
      />

      <TocEditor
        bookId={book.id}
        bookTitle={book.title}
        pageCount={book.pageCount}
        pdfUrl={fileUrl(book.pdfPath)}
        initialTree={tree}
        initialOwners={owners}
        initialSelectedId={initialSelectedId}
      />
    </div>
  );
}
