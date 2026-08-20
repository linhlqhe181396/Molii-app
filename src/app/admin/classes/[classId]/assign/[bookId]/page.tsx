import { notFound } from "next/navigation";
import AppHeader from "@/components/AppHeader";
import { requireAdmin } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/roles";
import { toDto } from "@/lib/blocks";
import { db } from "@/lib/db";
import { firstReadableEntry, getTocTree } from "@/lib/toc";
import { fileUrl } from "@/lib/upload";
import type { BlockDto } from "@/lib/types";
import AssignEditor from "./AssignEditor";

export const metadata = { title: "Giao bài tập — Chinese Practice" };

/**
 * Bước 2 của luồng giao bài: chọn ô bài tập ngay trên trang giáo trình.
 *
 * Toàn bộ ô bài tập của cả giáo trình được nạp một lần rồi chuyển đầu mục
 * hoàn toàn ở trình duyệt. Nếu mỗi lần đổi đầu mục lại tải lại trang thì
 * những ô đã tích ở đầu mục trước sẽ mất sạch.
 */
export default async function AssignPage({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string; bookId: string }>;
  searchParams: Promise<{ students?: string }>;
}) {
  const session = await requireAdmin();
  const { classId, bookId } = await params;
  const { students } = await searchParams;

  const cid = Number(classId);
  const bid = Number(bookId);
  if (!Number.isInteger(cid) || !Number.isInteger(bid)) notFound();

  const [cls, book] = await Promise.all([
    db.class.findUnique({
      where: { id: cid },
      include: {
        students: {
          where: { role: "student", deletedAt: null },
          orderBy: { username: "asc" },
          select: { id: true, username: true },
        },
      },
    }),
    db.book.findUnique({ where: { id: bid } }),
  ]);

  if (!cls || !book || book.deletedAt) notFound();

  const [tree, rows, cuts] = await Promise.all([
    getTocTree(bid),
    db.exerciseBlock.findMany({
      where: { bookId: bid },
      orderBy: [{ anchorPage: "asc" }, { flowOrder: "asc" }, { id: "asc" }],
    }),
    db.pageCut.findMany({
      where: { bookId: bid },
      select: { pageNumber: true, fromPct: true, toPct: true },
    }),
  ]);

  // false = KHÔNG kèm đáp án. Màn hình này chỉ để nhìn và chọn, không cần
  // đáp án, nên không có lý do gì gửi đáp án xuống trình duyệt.
  const blocksByEntry: Record<number, BlockDto[]> = {};
  for (const r of rows) {
    (blocksByEntry[r.tocEntryId] ??= []).push(toDto(r, false));
  }

  const first = firstReadableEntry(tree);

  // Học viên được tích ở màn hình lớp. Không tích ai thì giao cho cả lớp.
  const preselected = (students ?? "")
    .split(",")
    .map((s) => Number(s))
    .filter((n) => Number.isInteger(n) && n > 0);

  return (
    <div className="flex h-screen flex-col">
      <AppHeader
        trail={[
          { label: "home", href: "/admin" },
          { label: cls.name, href: `/admin/classes/${cid}` },
          { label: "Giao bài tập", href: `/admin/classes/${cid}/assign` },
          { label: book.title },
        ]}
        username={session.username}
        roleLabel={ROLE_LABELS[session.role]}
      />

      <AssignEditor
        classId={cid}
        classNameText={cls.name}
        bookId={bid}
        bookTitle={book.title}
        pdfUrl={fileUrl(book.pdfPath)}
        tree={tree}
        cuts={cuts}
        blocksByEntry={blocksByEntry}
        initialEntryId={first?.id ?? null}
        students={cls.students}
        preselectedStudentIds={
          preselected.length > 0 ? preselected : cls.students.map((s) => s.id)
        }
      />
    </div>
  );
}
