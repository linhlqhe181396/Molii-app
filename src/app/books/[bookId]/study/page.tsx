import { notFound, redirect } from "next/navigation";
import AppHeader from "@/components/AppHeader";
import { requireStudent } from "@/lib/auth";
import { getAnnotations } from "@/lib/annotations";
import { getBlocksForEntry } from "@/lib/blocks";
import { db } from "@/lib/db";
import {
  firstReadableEntry,
  flattenLeaves,
  getTocTree,
  resolveOpenTarget,
} from "@/lib/toc";
import { fileUrl } from "@/lib/upload";
import StudyView from "./StudyView";

export default async function StudyPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookId: string }>;
  searchParams: Promise<{ toc?: string; block?: string; item?: string }>;
}) {
  const session = await requireStudent();
  const { bookId } = await params;
  const { toc, block: blockParam, item: itemParam } = await searchParams;

  const id = Number(bookId);
  if (!Number.isInteger(id)) notFound();

  const book = await db.book.findFirst({ where: { id, deletedAt: null } });
  if (!book) notFound();

  const tree = await getTocTree(id);

  // Xác định đầu mục cần mở.
  // Bấm vào đầu mục cha không có trang riêng thì tự nhảy xuống đầu mục con
  // đầu tiên, không bao giờ hiện màn hình trống (quy tắc số 5).
  const requestedId = toc ? Number(toc) : NaN;
  const target = Number.isInteger(requestedId)
    ? resolveOpenTarget(tree, requestedId)
    : firstReadableEntry(tree);

  if (!target) {
    // Giáo trình chưa có nội dung nào đọc được
    redirect(`/books/${id}`);
  }

  // Nếu đường dẫn trỏ vào đầu mục cha rỗng, đổi sang đầu mục con thật để
  // người dùng bấm nút Quay lại của trình duyệt không bị nhảy vòng vo.
  if (Number.isInteger(requestedId) && target.id !== requestedId) {
    redirect(`/books/${id}/study?toc=${target.id}`);
  }

  // Ghi lại học viên đang học tới đâu, cho nút "Học tiếp" ở trang giới thiệu.
  await db.studentBookProgress.upsert({
    where: { studentId_bookId: { studentId: session.userId, bookId: id } },
    create: {
      studentId: session.userId,
      bookId: id,
      lastTocEntryId: target.id,
    },
    update: { lastTocEntryId: target.id },
  });

  // Tham số thứ hai là false: KHÔNG kèm đáp án. Đây là chốt chặn giữa đáp án
  // và trình duyệt của học viên — đừng đổi thành true.
  const blocks = await getBlocksForEntry(target.id, false);

  // Những dải admin đã cắt bỏ. Học viên phải thấy đúng như admin đã dựng.
  const [cuts, annotations] = await Promise.all([
    db.pageCut.findMany({
      where: { bookId: id },
      select: { pageNumber: true, fromPct: true, toPct: true },
    }),
    // Ghi chú và vệt bôi của CHÍNH học viên này. Mỗi người một sổ riêng.
    getAnnotations(session.userId, id),
  ]);

  // ───────── Chế độ làm bài được giao ─────────
  //
  // Học viên bấm một dòng ở danh sách "Bài tập được giao" thì địa chỉ mang
  // theo block=<ô> và item=<dòng>. Phải KIỂM TRA LẠI ở đây chứ không tin
  // tham số: sửa con số trên thanh địa chỉ không được biến một ô luyện tập
  // bất kỳ thành bài được giao, và cũng không được mở bài của người khác.
  const wantItemId = itemParam ? Number(itemParam) : NaN;
  const wantBlockId = blockParam ? Number(blockParam) : NaN;

  let assignedItemId: number | null = null;
  let assignedBlockId: number | null = null;

  if (Number.isInteger(wantItemId) && Number.isInteger(wantBlockId)) {
    const item = await db.studentAssignedItem.findFirst({
      where: {
        id: wantItemId,
        studentId: session.userId,
        removedAt: null,
        groupBlock: { sourceBlockId: wantBlockId },
      },
      select: {
        id: true,
        groupBlock: {
          select: {
            sourceBlockId: true,
            group: { select: { assignment: { select: { deadline: true } } } },
          },
        },
      },
    });

    const deadline = item?.groupBlock.group.assignment.deadline ?? null;
    const expired = deadline != null && deadline.getTime() <= Date.now();

    // Ô phải nằm trong đúng đầu mục đang mở, nếu không thì học viên sẽ không
    // nhìn thấy nó và lượt sẽ chạy đồng hồ trong vô hình.
    const visible = blocks.some((b) => b.id === wantBlockId);

    if (item && !expired && visible) {
      assignedItemId = item.id;
      assignedBlockId = wantBlockId;
    }
  }

  const leaves = flattenLeaves(tree);
  const index = leaves.findIndex((l) => l.id === target.id);
  const prev = index > 0 ? leaves[index - 1] : null;
  const next = index >= 0 && index < leaves.length - 1 ? leaves[index + 1] : null;

  return (
    <div className="flex h-screen flex-col">
      <AppHeader
        trail={[
          { label: "home", href: "/home" },
          { label: book.title, href: `/books/${book.id}` },
          { label: target.title },
        ]}
        username={session.username}
        roleLabel="Học viên"
      />

      <StudyView
        bookId={book.id}
        pdfUrl={fileUrl(book.pdfPath)}
        tree={tree}
        current={{
          id: target.id,
          title: target.title,
          pageFrom: target.pageFrom!,
          pageTo: target.pageTo!,
        }}
        prev={prev ? { id: prev.id, title: prev.title } : null}
        next={next ? { id: next.id, title: next.title } : null}
        blocks={blocks}
        assignedBlockId={assignedBlockId}
        assignedItemId={assignedItemId}
        cuts={cuts}
        initialAnnotations={annotations}
      />
    </div>
  );
}
