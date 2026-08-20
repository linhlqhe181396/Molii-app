import AppHeader from "@/components/AppHeader";
import BookMissing from "@/components/BookMissing";
import { lookupAdminBook } from "@/lib/adminBook";
import { requireAdmin } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/roles";
import { db } from "@/lib/db";
import { getPageOwners, getTocTree } from "@/lib/toc";
import { fileUrl } from "@/lib/upload";
import TocEditor from "./TocEditor";

/**
 * Đọc các vết cắt của một giáo trình.
 *
 * Bọc try/catch vì bảng vết cắt là bảng mới: máy nào chưa chạy
 * `npx prisma db push` thì db.pageCut chưa tồn tại, và chỉ vì thiếu vài vết
 * cắt mà cả màn hình sửa giáo trình không mở được thì quá đắt. Thiếu thì coi
 * như chưa cắt gì, còn lý do thật thì ghi ra cửa sổ chạy máy chủ.
 */
async function loadCuts(bookId: number) {
  try {
    return await db.pageCut.findMany({
      where: { bookId },
      orderBy: [{ pageNumber: "asc" }, { fromPct: "asc" }],
      select: { id: true, pageNumber: true, fromPct: true, toPct: true },
    });
  } catch (e) {
    console.error(
      "[admin/edit] Không đọc được bảng vết cắt. Nếu đây là lần đầu sau khi " +
        "cập nhật mã nguồn, hãy chạy: npx prisma db push && npx prisma generate\n",
      e,
    );
    return [];
  }
}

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

  const [tree, owners, cuts] = await Promise.all([
    getTocTree(id),
    getPageOwners(id),
    loadCuts(id),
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
        roleLabel={ROLE_LABELS[session.role]}
      />

      <TocEditor
        bookId={book.id}
        bookTitle={book.title}
        pageCount={book.pageCount}
        pdfUrl={fileUrl(book.pdfPath)}
        initialTree={tree}
        initialOwners={owners}
        initialCuts={cuts}
        initialSelectedId={initialSelectedId}
      />
    </div>
  );
}
