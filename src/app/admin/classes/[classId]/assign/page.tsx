import Link from "next/link";
import { notFound } from "next/navigation";
import AppHeader from "@/components/AppHeader";
import { requireAdmin } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/roles";
import { db } from "@/lib/db";
import { fileUrl } from "@/lib/upload";

export const metadata = { title: "Giao bài tập — Chinese Practice" };

/** Bước 1 của luồng giao bài: chọn giáo trình. */
export default async function PickBookPage({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string }>;
  searchParams: Promise<{ students?: string }>;
}) {
  const session = await requireAdmin();
  const { classId } = await params;
  const { students } = await searchParams;

  const id = Number(classId);
  if (!Number.isInteger(id)) notFound();

  const cls = await db.class.findUnique({ where: { id } });
  if (!cls) notFound();

  const books = await db.book.findMany({
    where: { deletedAt: null },
    orderBy: { title: "asc" },
    include: {
      coverAsset: true,
      _count: { select: { blocks: true } },
    },
  });

  const query = students ? `?students=${students}` : "";

  return (
    <>
      <AppHeader
        trail={[
          { label: "home", href: "/admin" },
          { label: cls.name, href: `/admin/classes/${id}` },
          { label: "Giao bài tập" },
        ]}
        username={session.username}
        roleLabel={ROLE_LABELS[session.role]}
      />

      <main className="mx-auto max-w-[1000px] px-6 py-8">
        <h1 className="mb-1 text-xl font-semibold">Chọn giáo trình</h1>
        <p className="mb-6 text-sm text-[var(--cp-text-muted)]">
          Mỗi đợt giao lấy bài từ một giáo trình. Muốn giao bài của hai giáo
          trình khác nhau thì tạo hai đợt.
        </p>

        {books.length === 0 ? (
          <div className="cp-card px-5 py-10 text-center text-sm text-[var(--cp-text-muted)]">
            Chưa có giáo trình nào.
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-5">
            {books.map((book) => (
              <Link
                key={book.id}
                href={`/admin/classes/${id}/assign/${book.id}${query}`}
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
                  <div className="mt-0.5 text-xs text-[var(--cp-text-muted)]">
                    {book._count.blocks} ô bài tập
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
