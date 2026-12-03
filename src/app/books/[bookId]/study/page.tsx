import { notFound, redirect } from "next/navigation";
import AppHeader from "@/components/AppHeader";
import { requireStudent } from "@/lib/auth";
import { getAnnotations } from "@/lib/annotations";
import { getBlocksForEntry } from "@/lib/blocks";
import { db } from "@/lib/db";
import { parsePage } from "@/lib/pageContent";
import { pageSignature } from "@/lib/pageSignature";
import { firstReadableEntry, flattenLeaves, getTocTree } from "@/lib/toc";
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
  const leaves = flattenLeaves(tree);

  const requestedId = toc ? Number(toc) : NaN;
  const target = Number.isInteger(requestedId)
    ? (leaves.find((l) => l.id === requestedId) ?? null)
    : firstReadableEntry(tree);

  if (!target) redirect(`/books/${id}`);

  // Ghi lại học viên đang học tới đâu, cho nút "Học tiếp"
  await db.studentBookProgress.upsert({
    where: { studentId_bookId: { studentId: session.userId, bookId: id } },
    create: {
      studentId: session.userId,
      bookId: id,
      lastTocEntryId: target.id,
    },
    update: { lastTocEntryId: target.id },
  });

  const entry = await db.tocEntry.findUnique({
    where: { id: target.id },
    select: { contentJson: true, canvasHeight: true },
  });

  // false: KHÔNG kèm đáp án. Đây là chốt chặn giữa đáp án và trình duyệt học
  // viên — đừng bao giờ đổi thành true.
  const blocks = await getBlocksForEntry(target.id, false);

  const annotations = (await getAnnotations(session.userId, id)).filter(
    (a) => a.tocEntryId === target.id,
  );

  // Dấu vân tay của ĐÚNG trang sắp hiện ra, để trang tự biết lúc nào mình đã
  // cũ. Phải tính ở đây chứ không để trình duyệt tự đoán lấy — xem giải thích
  // trong src/lib/pageSignature.ts.
  const watch = await pageSignature(id, target.id);

  // ───────── Chế độ làm bài được giao ─────────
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
            group: { select: { assignment: { select: { deadline: true } } } },
          },
        },
      },
    });

    const deadline = item?.groupBlock.group.assignment.deadline ?? null;
    const expired = deadline != null && deadline.getTime() <= Date.now();
    const visible = blocks.some((b) => b.id === wantBlockId);

    if (item && !expired && visible) {
      assignedItemId = item.id;
      assignedBlockId = wantBlockId;
    }
  }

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
        tree={tree}
        current={{ id: target.id, title: target.title }}
        prev={prev ? { id: prev.id, title: prev.title } : null}
        next={next ? { id: next.id, title: next.title } : null}
        content={parsePage(entry?.contentJson)}
        canvasHeight={entry?.canvasHeight ?? 900}
        blocks={blocks}
        assignedBlockId={assignedBlockId}
        assignedItemId={assignedItemId}
        initialAnnotations={annotations}
        watchSig={watch.sig}
      />
    </div>
  );
}
