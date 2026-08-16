"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import BlockView from "@/components/blocks/BlockView";
import PdfPageFlow, { type SplitItem } from "@/components/pdf/PdfPageFlow";
import type { BlockDto } from "@/lib/types";

interface NodeDto {
  id: number;
  title: string;
  pageFrom: number | null;
  pageTo: number | null;
  pageCount: number;
  children: NodeDto[];
}

interface Props {
  bookId: number;
  pdfUrl: string;
  tree: NodeDto[];
  current: { id: number; title: string; pageFrom: number; pageTo: number };
  prev: { id: number; title: string } | null;
  next: { id: number; title: string } | null;
  /** Ô bài tập và nội dung admin đã gắn vào đầu mục này */
  blocks: BlockDto[];
}

export default function StudyView({
  bookId,
  pdfUrl,
  tree,
  current,
  prev,
  next,
  blocks,
}: Props) {
  const router = useRouter();

  /** Ô kiểu "chèn" cắt đôi trang tại đúng chỗ admin đã đặt. */
  const splitsForPage = (page: number): SplitItem[] =>
    blocks
      .filter((b) => b.placement === "chen" && b.anchorPage === page)
      .map((b) => ({
        key: b.id,
        atPct: b.posYPct ?? 50,
        node: (
          <div className="bg-white px-5">
            <BlockView block={b} />
          </div>
        ),
      }));

  /** Ô kiểu "đè" nằm trên trang, định vị theo phần trăm. */
  const renderSegmentOverlay = (
    page: number,
    segFrom: number,
    segTo: number,
  ) => {
    const isLastSegment = segTo >= 100;
    const segHeight = Math.max(0.01, segTo - segFrom);

    return blocks
      .filter((b) => {
        if (b.placement !== "de" || b.anchorPage !== page) return false;
        const y = b.posYPct ?? 0;
        return y >= segFrom && (y < segTo || isLastSegment);
      })
      .map((b) => {
        const widthPct = b.widthPct ?? 60;
        return (
          <div
            key={b.id}
            data-overlay-block="1"
            className="absolute z-10"
            style={{
              left: `${Math.min(b.posXPct ?? 10, Math.max(0, 100 - widthPct))}%`,
              top: `${(((b.posYPct ?? 10) - segFrom) / segHeight) * 100}%`,
              width: `${widthPct}%`,
            }}
          >
            <BlockView block={b} />
          </div>
        );
      });
  };

  return (
    <div className="flex min-h-0 flex-1">
      {/* ───────── Cột trái: mục lục ───────── */}
      <aside className="cp-scroll cp-panel w-[260px] shrink-0 overflow-y-auto border-r border-[var(--cp-border)] p-4">
        <h2 className="mb-3 text-sm font-semibold">Mục lục</h2>

        <ul className="text-sm">
          {tree.map((parent) => (
            <li key={parent.id} className="mb-0.5">
              <TocLink node={parent} bookId={bookId} currentId={current.id} depth={0} />
              {parent.children.length > 0 && (
                <ul>
                  {parent.children.map((child) => (
                    <li key={child.id}>
                      <TocLink
                        node={child}
                        bookId={bookId}
                        currentId={current.id}
                        depth={1}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </aside>

      {/* ───────── Cột giữa: ô giáo trình ───────── */}
      <section className="cp-scroll min-w-0 flex-1 overflow-y-auto px-8 py-6">
        <div className="mx-auto max-w-[860px]">
          <PdfPageFlow
            pdfUrl={pdfUrl}
            pageFrom={current.pageFrom}
            pageTo={current.pageTo}
            splitsForPage={splitsForPage}
            renderSegmentOverlay={renderSegmentOverlay}
          />

          {/* Chuyển đầu mục */}
          <div className="mt-8 flex items-center justify-between gap-4 border-t border-[var(--cp-border)] pt-5">
            {prev ? (
              <Link
                href={`/books/${bookId}/study?toc=${prev.id}`}
                className="cp-btn cp-btn-ghost max-w-[45%] text-sm"
              >
                <span className="mr-1">‹</span>
                <span className="truncate">{prev.title}</span>
              </Link>
            ) : (
              <span />
            )}

            {next ? (
              <Link
                href={`/books/${bookId}/study?toc=${next.id}`}
                className="cp-btn cp-btn-ghost max-w-[45%] text-sm"
              >
                <span className="truncate">{next.title}</span>
                <span className="ml-1">›</span>
              </Link>
            ) : (
              <span />
            )}
          </div>
        </div>
      </section>

      {/* ───────── Cột phải: công cụ ───────── */}
      <aside className="cp-panel w-[200px] shrink-0 border-l border-[var(--cp-border)] p-4">
        <h2 className="mb-3 text-sm font-semibold">Công cụ</h2>

        <div className="flex flex-col gap-2">
          <button className="cp-btn cp-btn-ghost text-sm" disabled>
            Bôi đen
          </button>
          <button className="cp-btn cp-btn-ghost text-sm" disabled>
            Viết note
          </button>
        </div>

        <p className="mt-3 rounded-lg bg-[#faf3e3] px-3 py-2 text-xs leading-relaxed text-[var(--cp-text-muted)]">
          Hai công cụ này thuộc giai đoạn 6, chưa làm.
        </p>

        <button
          type="button"
          onClick={() => router.push(`/books/${bookId}`)}
          className="cp-btn cp-btn-primary mt-6 w-full text-sm"
        >
          Học xong
        </button>
      </aside>
    </div>
  );
}

function TocLink({
  node,
  bookId,
  currentId,
  depth,
}: {
  node: NodeDto;
  bookId: number;
  currentId: number;
  depth: number;
}) {
  const openable =
    node.pageCount > 0 || node.children.some((c) => c.pageCount > 0);
  const active = node.id === currentId;

  if (!openable) {
    return (
      <div
        className="truncate px-2 py-1.5 text-[#c9b791]"
        style={{ paddingLeft: 8 + depth * 16 }}
      >
        {node.title}
      </div>
    );
  }

  return (
    <Link
      href={`/books/${bookId}/study?toc=${node.id}`}
      style={{ paddingLeft: 8 + depth * 16 }}
      className={[
        "block truncate rounded-md py-1.5 pr-2 transition",
        active
          ? "bg-[var(--cp-primary-soft)] font-medium text-[var(--cp-primary)]"
          : depth === 0
            ? "font-medium hover:bg-[#faf3e3]"
            : "text-[var(--cp-text-muted)] hover:bg-[#faf3e3]",
      ].join(" ")}
    >
      {node.title}
    </Link>
  );
}
