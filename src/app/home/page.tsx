import Link from "next/link";
import AppHeader from "@/components/AppHeader";
import { sweepAbandonedAttempts } from "@/lib/assignedAttempts";
import { requireStudent } from "@/lib/auth";
import { db } from "@/lib/db";
import { fileUrl } from "@/lib/upload";

export const metadata = { title: "Trang chủ — Chinese Practice" };

/** Danh sách bài được giao chỉ hiện tối đa 30 dòng (quy tắc số 11). */
const ASSIGNED_LIST_LIMIT = 30;

export default async function StudentHomePage() {
  const session = await requireStudent();

  // Học viên thấy TẤT CẢ giáo trình, không phân biệt lớp (quy tắc số 2).
  // Bắt buộc lọc deletedAt — giáo trình đã xóa phải biến mất ngay.
  const books = await db.book.findMany({
    where: { deletedAt: null },
    orderBy: { title: "asc" },
    include: { coverAsset: true },
  });

  // Chấm nốt những lượt bị bỏ dở trước khi đọc danh sách. Nếu không, học
  // viên thoát giữa chừng rồi quay lại sẽ thấy bài vẫn ở trạng thái chưa làm,
  // trong khi lượt đó đã phải tính rồi (quy tắc số 15).
  await sweepAbandonedAttempts(session.userId);

  // Bài được giao: bỏ dòng đã bị gỡ, bỏ bài quá hạn (quy tắc số 13).
  const now = new Date();
  const assignedItems = await db.studentAssignedItem.findMany({
    where: {
      studentId: session.userId,
      removedAt: null,
      groupBlock: {
        group: {
          assignment: {
            OR: [{ deadline: null }, { deadline: { gt: now } }],
          },
        },
      },
    },
    orderBy: { addedAt: "desc" },
    take: ASSIGNED_LIST_LIMIT,
    include: {
      groupBlock: {
        include: {
          group: { include: { assignment: { include: { book: true } } } },
          sourceBlock: { select: { id: true, tocEntryId: true, heading: true } },
        },
      },
    },
  });

  return (
    <>
      <AppHeader
        trail={[{ label: "home", href: "/home" }]}
        username={session.username}
        roleLabel="Học viên"
      />

      <main className="mx-auto max-w-[1200px] px-6 py-8">
        {/* ───────── Chọn giáo trình ───────── */}
        <section className="mb-10">
          <h2 className="mb-4 text-[0.95rem] font-semibold">Chọn giáo trình</h2>

          {books.length === 0 ? (
            <EmptyBox text="Chưa có giáo trình nào. Giáo viên sẽ thêm sau." />
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-5">
              {books.map((book) => (
                <Link
                  key={book.id}
                  href={`/books/${book.id}`}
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
                    {book.lessonCount != null && (
                      <div className="mt-0.5 text-xs text-[var(--cp-text-muted)]">
                        {book.lessonCount} bài
                      </div>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* ───────── Bài tập được giao ───────── */}
        <section>
          <h2 className="mb-4 text-[0.95rem] font-semibold">
            Bài tập được giao
          </h2>

          {assignedItems.length === 0 ? (
            <EmptyBox text="Chưa có bài tập nào được giao." />
          ) : (
            <ul className="flex flex-col gap-2">
              {assignedItems.map((item) => {
                const done = item.completedAt !== null;
                const assignment = item.groupBlock.group.assignment;
                const bookId = assignment.bookId;
                const tocEntryId = item.groupBlock.sourceBlock?.tocEntryId;

                // Ô gốc đã bị xóa thì không nhảy tới vị trí trong sách được nữa
                const href = tocEntryId
                  ? `/books/${bookId}/study?toc=${tocEntryId}&block=${item.groupBlock.sourceBlock?.id}&item=${item.id}`
                  : `/books/${bookId}`;

                return (
                  <li key={item.id}>
                    <Link
                      href={href}
                      className={[
                        "cp-card flex items-center gap-4 px-4 py-3 transition",
                        done
                          ? "border-[var(--cp-success)] bg-[var(--cp-success-soft)]"
                          : "hover:border-[var(--cp-primary)]",
                      ].join(" ")}
                    >
                      <span
                        className={[
                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                          done
                            ? "bg-[var(--cp-success)] text-white"
                            : "bg-[var(--cp-primary-soft)] text-[var(--cp-primary)]",
                        ].join(" ")}
                      >
                        {done ? "✓" : item.groupBlock.blockType}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">
                          {item.groupBlock.sourceBlock?.heading ??
                            `Ô bài tập loại ${item.groupBlock.blockType}`}
                        </div>
                        <div className="mt-0.5 truncate text-xs text-[var(--cp-text-muted)]">
                          {assignment.book.title}
                          {assignment.deadline && (
                            <> · Hạn: {formatDateTime(assignment.deadline)}</>
                          )}
                        </div>
                      </div>

                      <Limits
                        attemptsUsed={item.attemptsUsed}
                        maxAttempts={item.groupBlock.group.maxAttempts}
                        timeLimitSeconds={item.groupBlock.group.timeLimitSeconds}
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}

/** Hiện số lần làm và thời gian — ẩn hẳn khi không giới hạn (quy tắc số 17). */
function Limits({
  attemptsUsed,
  maxAttempts,
  timeLimitSeconds,
}: {
  attemptsUsed: number;
  maxAttempts: number | null;
  timeLimitSeconds: number | null;
}) {
  if (maxAttempts === null && timeLimitSeconds === null) return null;

  return (
    <div className="shrink-0 text-right text-xs text-[var(--cp-text-muted)]">
      {maxAttempts !== null && (
        <div>
          Lần {attemptsUsed}/{maxAttempts}
        </div>
      )}
      {timeLimitSeconds !== null && (
        <div className="mt-0.5">{formatDuration(timeLimitSeconds)}</div>
      )}
    </div>
  );
}

function EmptyBox({ text }: { text: string }) {
  return (
    <div className="cp-card px-5 py-10 text-center text-sm text-[var(--cp-text-muted)]">
      {text}
    </div>
  );
}

function formatDateTime(d: Date): string {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (s === 0) return `${m} phút`;
  return `${m}p${String(s).padStart(2, "0")}s`;
}
