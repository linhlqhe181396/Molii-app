"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import BlockView from "@/components/blocks/BlockView";
import StaleNotice from "@/components/study/StaleNotice";
import PdfPageFlow, { type SplitItem } from "@/components/pdf/PdfPageFlow";
import { snapOutOfCuts } from "@/components/pdf/cutRanges";
import AnnotationPanel, {
  type ToolMode,
} from "@/components/study/AnnotationPanel";
import {
  HIGHLIGHT_COLORS,
  HIGHLIGHT_THICKNESS_PCT,
  MIN_HIGHLIGHT_WIDTH_PCT,
  type AnnotationAnchor,
  type AnnotationDto,
} from "@/components/study/annotations";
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
  /** Ô bài tập đang mở ở chế độ được giao, và dòng tương ứng trong danh sách */
  assignedBlockId: number | null;
  assignedItemId: number | null;
  /** Những dải admin đã cắt bỏ khỏi trang */
  cuts: { pageNumber: number; fromPct: number; toPct: number }[];
  /** Ghi chú và vệt bôi của chính học viên này, cả cuốn giáo trình */
  initialAnnotations: AnnotationDto[];
}

/** Vệt bôi đang kéo dở, chưa lưu. */
interface HighlightDraft {
  page: number;
  yPct: number;
  x1: number;
  x2: number;
}

export default function StudyView({
  bookId,
  pdfUrl,
  tree,
  current,
  prev,
  next,
  blocks,
  assignedBlockId,
  assignedItemId,
  cuts,
  initialAnnotations,
}: Props) {
  const router = useRouter();

  const [annotations, setAnnotations] =
    useState<AnnotationDto[]>(initialAnnotations);
  const [mode, setMode] = useState<ToolMode>("none");
  const [color, setColor] = useState(HIGHLIGHT_COLORS[0].value);
  const [draft, setDraft] = useState<HighlightDraft | null>(null);
  const [focusNoteId, setFocusNoteId] = useState<number | null>(null);

  /**
   * Vào từ danh sách bài được giao thì cuộn thẳng tới đúng ô đó.
   *
   * Chờ một nhịp rồi mới cuộn: trang giáo trình vẽ bằng pdf.js, lúc React
   * gắn xong thành phần này thì các trang PDF vẫn đang được vẽ, chiều cao còn
   * thay đổi. Cuộn ngay lúc đó sẽ dừng ở một chỗ vô nghĩa.
   */
  useEffect(() => {
    if (assignedBlockId == null) return;

    let tries = 0;
    const timer = setInterval(() => {
      const el = document.getElementById(`block-${assignedBlockId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        clearInterval(timer);
        return;
      }
      // Vẽ mãi không xong thì thôi, đừng chạy vòng lặp vô tận
      if (++tries > 40) clearInterval(timer);
    }, 250);

    return () => clearInterval(timer);
  }, [assignedBlockId]);

  // Esc thoát khỏi công cụ đang bật
  useEffect(() => {
    if (mode === "none") return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMode("none");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode]);

  // ───────── Ghi chú: tạo, sửa, xóa ─────────

  const createAnnotation = useCallback(
    async (
      kind: "note" | "highlight",
      pageNumber: number,
      anchor: AnnotationAnchor,
      colorValue?: string,
    ) => {
      const res = await fetch("/api/annotations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId,
          pageNumber,
          kind,
          anchor,
          color: colorValue ?? null,
        }),
      });
      if (!res.ok) return;

      const data = await res.json();
      const created: AnnotationDto = data.annotation;
      setAnnotations((prevList) => [...prevList, created]);

      // Ghi chú vừa đặt thì mở sẵn ô nhập cho nó — đặt chấm xong ai cũng
      // muốn viết ngay, không ai muốn đi tìm ô nhập ở cột bên.
      if (kind === "note") setFocusNoteId(created.id);
    },
    [bookId],
  );

  const updateBody = useCallback(async (id: number, body: string) => {
    setAnnotations((prevList) =>
      prevList.map((a) => (a.id === id ? { ...a, body } : a)),
    );
    await fetch(`/api/annotations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    });
  }, []);

  const removeAnnotation = useCallback(async (id: number) => {
    setAnnotations((prevList) => prevList.filter((a) => a.id !== id));
    await fetch(`/api/annotations/${id}`, { method: "DELETE" });
  }, []);

  /** Cuộn tới chấm đỏ hoặc vệt bôi và nháy sáng nó. */
  const jumpTo = useCallback((id: number) => {
    const el = document.getElementById(`annot-${id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("cp-annot-flash");
    window.setTimeout(() => el.classList.remove("cp-annot-flash"), 1600);
  }, []);

  // ───────── Vẽ trang ─────────

  /** Những dải đã bị cắt bỏ khỏi một trang — không vẽ, hai phần tự nối liền. */
  const cutsForPage = (page: number) =>
    cuts.filter((c) => c.pageNumber === page);

  /**
   * Ô này có đang được làm ở chế độ được giao không.
   *
   * Chỉ ĐÚNG MỘT ô trong cả trang được tính là bài giao — ô mà học viên vừa
   * bấm vào từ danh sách. Các ô khác trên cùng trang vẫn là luyện tập tự do,
   * dù chúng cũng từng được giao: mở lượt cho những ô học viên chỉ vô tình
   * cuộn ngang qua là tính oan một lần làm.
   */
  const assignedIdFor = (blockId: number) =>
    assignedBlockId != null && blockId === assignedBlockId ? assignedItemId : null;

  /** Ô kiểu "chèn" cắt đôi trang tại đúng chỗ admin đã đặt. */
  const splitsForPage = (page: number): SplitItem[] =>
    blocks
      .filter((b) => b.placement === "chen" && b.anchorPage === page)
      .map((b) => ({
        key: b.id,
        atPct: b.posYPct ?? 50,
        node: (
          <div className="bg-white px-4 py-2">
            {/* Bề rộng do admin đặt. Ảnh bên trong rộng 100% của ô nên co
                giãn theo, không cần chỉnh riêng. */}
            <div
              className={b.heightPx ? "cp-scroll overflow-y-auto" : ""}
              style={{
                width: `${b.widthPct ?? 100}%`,
                height: b.heightPx ?? undefined,
              }}
            >
              <BlockView block={b} assignedItemId={assignedIdFor(b.id)} />
            </div>
          </div>
        ),
      }));

  const renderSegmentOverlay = (
    page: number,
    segFrom: number,
    segTo: number,
    isLastOfPage: boolean,
  ) => {
    const segHeight = Math.max(0.01, segTo - segFrom);
    const pageCuts = cutsForPage(page);

    /** Vị trí trên trang gốc → vị trí trong lát cắt này, theo phần trăm. */
    const toLocal = (yPct: number) => ((yPct - segFrom) / segHeight) * 100;

    /** Thứ gì thuộc về lát cắt này. */
    const inSegment = (yPct: number) => {
      const y = snapOutOfCuts(yPct, pageCuts);
      return y >= segFrom && (y < segTo || isLastOfPage);
    };

    const overlays = blocks.filter(
      (b) =>
        b.placement === "de" &&
        b.anchorPage === page &&
        inSegment(b.posYPct ?? 0),
    );

    const here = annotations.filter(
      (a) => a.pageNumber === page && inSegment(a.anchor.yPct),
    );

    /**
     * Quy đổi toạ độ chuột thành phần trăm của TRANG GỐC.
     *
     * Chiều dọc phải cộng lại mốc của lát cắt, vì mỗi lát chỉ là một khúc
     * của trang — lấy thẳng phần trăm trong lát sẽ sai chỗ ngay khi trang
     * có vết cắt.
     */
    const readPoint = (
      layer: HTMLElement,
      clientX: number,
      clientY: number,
    ) => {
      const rect = layer.getBoundingClientRect();
      const localX = ((clientX - rect.left) / rect.width) * 100;
      const localY = ((clientY - rect.top) / rect.height) * 100;
      return {
        xPct: Math.max(0, Math.min(100, localX)),
        yPct: Math.max(
          0,
          Math.min(100, segFrom + (localY / 100) * segHeight),
        ),
      };
    };

    function startHighlight(e: React.MouseEvent<HTMLDivElement>) {
      e.preventDefault();
      const layer = e.currentTarget;
      const start = readPoint(layer, e.clientX, e.clientY);
      setDraft({ page, yPct: start.yPct, x1: start.xPct, x2: start.xPct });

      function move(ev: MouseEvent) {
        const p = readPoint(layer, ev.clientX, ev.clientY);
        setDraft((d) => (d ? { ...d, x2: p.xPct } : d));
      }

      function up(ev: MouseEvent) {
        document.removeEventListener("mousemove", move);
        document.removeEventListener("mouseup", up);

        const p = readPoint(layer, ev.clientX, ev.clientY);
        const x1 = Math.min(start.xPct, p.xPct);
        const x2 = Math.max(start.xPct, p.xPct);
        setDraft(null);

        // Kéo quá ngắn thì coi như bấm nhầm
        if (x2 - x1 < MIN_HIGHLIGHT_WIDTH_PCT) return;

        createAnnotation(
          "highlight",
          page,
          {
            xPct: x1,
            yPct: Math.max(0, start.yPct - HIGHLIGHT_THICKNESS_PCT / 2),
            widthPct: x2 - x1,
            heightPct: HIGHLIGHT_THICKNESS_PCT,
          },
          color,
        );
      }

      document.addEventListener("mousemove", move);
      document.addEventListener("mouseup", up);
    }

    const draftHere =
      draft && draft.page === page && inSegment(draft.yPct) ? draft : null;

    return (
      <>
        {/* Vệt bôi nằm DƯỚI ô bài tập, để không che mất câu hỏi */}
        {here
          .filter((a) => a.kind === "highlight")
          .map((a) => (
            <div
              key={a.id}
              id={`annot-${a.id}`}
              className="group/hl absolute z-[5] rounded-sm"
              style={{
                left: `${a.anchor.xPct}%`,
                top: `${toLocal(snapOutOfCuts(a.anchor.yPct, pageCuts))}%`,
                width: `${a.anchor.widthPct ?? 10}%`,
                height: `${((a.anchor.heightPct ?? HIGHLIGHT_THICKNESS_PCT) / segHeight) * 100}%`,
                background: a.color ?? "#ffe680",
                mixBlendMode: "multiply",
              }}
            >
              <button
                type="button"
                onClick={() => removeAnnotation(a.id)}
                title="Xóa vệt bôi này"
                className="absolute -right-2 -top-2 hidden h-4 w-4 items-center justify-center rounded-full bg-[var(--cp-danger)] text-[10px] leading-none text-white group-hover/hl:flex"
              >
                ×
              </button>
            </div>
          ))}

        {draftHere && (
          <div
            className="pointer-events-none absolute z-[5] rounded-sm opacity-70"
            style={{
              left: `${Math.min(draftHere.x1, draftHere.x2)}%`,
              top: `${toLocal(draftHere.yPct - HIGHLIGHT_THICKNESS_PCT / 2)}%`,
              width: `${Math.abs(draftHere.x2 - draftHere.x1)}%`,
              height: `${(HIGHLIGHT_THICKNESS_PCT / segHeight) * 100}%`,
              background: color,
            }}
          />
        )}

        {/* Ô bài tập */}
        {overlays.map((b) => {
          const widthPct = b.widthPct ?? 60;
          const y = snapOutOfCuts(b.posYPct ?? 10, pageCuts);
          return (
            <div
              key={b.id}
              data-overlay-block="1"
              className={
                "absolute z-10 " +
                (b.heightPx ? "cp-scroll overflow-y-auto" : "")
              }
              style={{
                left: `${Math.min(b.posXPct ?? 10, Math.max(0, 100 - widthPct))}%`,
                top: `${toLocal(y)}%`,
                width: `${widthPct}%`,
                height: b.heightPx ?? undefined,
              }}
            >
              <BlockView block={b} assignedItemId={assignedIdFor(b.id)} />
            </div>
          );
        })}

        {/* Chấm đỏ ghi chú nằm TRÊN cùng, để lúc nào cũng bấm được */}
        {here
          .filter((a) => a.kind === "note")
          .map((a) => {
            const order =
              annotations.filter((x) => x.kind === "note").indexOf(a) + 1;
            return (
              <button
                key={a.id}
                id={`annot-${a.id}`}
                type="button"
                onClick={() => jumpTo(a.id)}
                title={a.body || "Ghi chú"}
                className="absolute z-20 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--cp-danger)] text-[10px] font-semibold text-white shadow ring-2 ring-white"
                style={{
                  left: `${a.anchor.xPct}%`,
                  top: `${toLocal(snapOutOfCuts(a.anchor.yPct, pageCuts))}%`,
                }}
              >
                {order}
              </button>
            );
          })}

        {/* Lớp bắt chuột khi đang bật công cụ. Nằm trên cùng để không bấm
            nhầm vào ô bài tập trong lúc đánh dấu. */}
        {mode !== "none" && (
          <div
            className="absolute inset-0 z-30 cursor-crosshair"
            onMouseDown={mode === "highlight" ? startHighlight : undefined}
            onClick={
              mode === "note"
                ? (e) => {
                    const p = readPoint(e.currentTarget, e.clientX, e.clientY);
                    createAnnotation("note", page, p);
                  }
                : undefined
            }
          />
        )}
      </>
    );
  };

  return (
    <div className="flex min-h-0 flex-1">
      {/* Canh chừng admin sửa hay xóa giáo trình trong lúc học viên đang học */}
      <StaleNotice bookId={bookId} tocEntryId={current.id} />

      {/* ───────── Cột trái: mục lục ───────── */}
      <aside className="cp-scroll cp-panel w-[260px] shrink-0 overflow-y-auto border-r border-[var(--cp-border)] p-4">
        <h2 className="mb-3 text-sm font-semibold">Mục lục</h2>

        <ul className="text-sm">
          {tree.map((node) => (
            <TocBranch
              key={node.id}
              node={node}
              bookId={bookId}
              currentId={current.id}
              depth={0}
            />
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
            cutsForPage={cutsForPage}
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

      {/* ───────── Cột phải: công cụ và ghi chú ───────── */}
      <aside className="cp-scroll cp-panel flex w-[250px] shrink-0 flex-col overflow-y-auto border-l border-[var(--cp-border)] p-4">
        <AnnotationPanel
          mode={mode}
          onModeChange={setMode}
          color={color}
          onColorChange={setColor}
          annotations={annotations}
          focusNoteId={focusNoteId}
          onFocusHandled={() => setFocusNoteId(null)}
          onJumpTo={jumpTo}
          onChangeBody={updateBody}
          onDelete={removeAnnotation}
        />

        <button
          type="button"
          onClick={() => router.push(`/books/${bookId}`)}
          className="cp-btn cp-btn-primary mt-6 w-full shrink-0 text-sm"
        >
          Học xong
        </button>
      </aside>
    </div>
  );
}

/** Một đầu mục và toàn bộ nhánh dưới nó — mục lục sâu tối đa 3 tầng. */
function TocBranch({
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
  return (
    <li className={depth === 0 ? "mb-0.5" : undefined}>
      <TocLink node={node} bookId={bookId} currentId={currentId} depth={depth} />
      {node.children.length > 0 && (
        <ul>
          {node.children.map((child) => (
            <TocBranch
              key={child.id}
              node={child}
              bookId={bookId}
              currentId={currentId}
              depth={depth + 1}
            />
          ))}
        </ul>
      )}
    </li>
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
            : depth === 1
              ? "hover:bg-[#faf3e3]"
              : "text-[var(--cp-text-muted)] hover:bg-[#faf3e3]",
      ].join(" ")}
    >
      {node.title}
    </Link>
  );
}
