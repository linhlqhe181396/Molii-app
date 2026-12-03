"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import BlockView from "@/components/blocks/BlockView";
import PageRender, { PAGE_WIDTH_PX, PageMarks } from "@/components/page/PageRender";
import BlockTextScope from "@/components/page/BlockTextScope";
import AnnotationPanel, {
  type ToolMode,
} from "@/components/study/AnnotationPanel";
import StaleNotice from "@/components/study/StaleNotice";
import {
  HIGHLIGHT_COLORS,
  HIGHLIGHT_THICKNESS_PX,
  MIN_HIGHLIGHT_WIDTH_PCT,
  type AnnotationAnchor,
  type AnnotationDto,
} from "@/components/study/annotations";
import type { PageContent } from "@/lib/pageContent";
import type { TocNode } from "@/lib/toc";
import type { BlockDto } from "@/lib/types";

interface Props {
  bookId: number;
  tree: TocNode[];
  current: { id: number; title: string };
  prev: { id: number; title: string } | null;
  next: { id: number; title: string } | null;
  content: PageContent;
  canvasHeight: number;
  blocks: BlockDto[];
  assignedBlockId: number | null;
  assignedItemId: number | null;
  initialAnnotations: AnnotationDto[];
  /** Dấu vân tay của trang lúc máy chủ dựng ra nó — xem pageSignature.ts */
  watchSig: string;
}

interface HighlightDraft {
  yPx: number;
  x1: number;
  x2: number;
}

/**
 * Màn hình học của học viên.
 *
 * Vẽ đúng cái admin đã soạn, bằng CHÍNH thành phần admin dùng để xem trước
 * (PageRender). Hai hàm vẽ riêng cho hai bên thì sớm muộn cũng lệch nhau, và
 * lệch ở đây nghĩa là admin xếp một đằng học viên thấy một nẻo.
 */
export default function StudyView({
  bookId,
  tree,
  current,
  prev,
  next,
  content,
  canvasHeight,
  blocks,
  assignedBlockId,
  assignedItemId,
  initialAnnotations,
  watchSig,
}: Props) {
  const router = useRouter();

  const [annotations, setAnnotations] =
    useState<AnnotationDto[]>(initialAnnotations);
  const [mode, setMode] = useState<ToolMode>("none");
  const [color, setColor] = useState(HIGHLIGHT_COLORS[0].value);
  const [draft, setDraft] = useState<HighlightDraft | null>(null);
  const [focusNoteId, setFocusNoteId] = useState<number | null>(null);

  const canvasRef = useRef<HTMLDivElement>(null);
  const flowRef = useRef<HTMLDivElement>(null);
  const [flowHeight, setFlowHeight] = useState(0);

  useEffect(() => {
    const el = flowRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFlowHeight(el.offsetHeight));
    ro.observe(el);
    setFlowHeight(el.offsetHeight);
    return () => ro.disconnect();
  }, [current.id]);

  const overlays = blocks.filter((b) => b.placement === "de");
  const lowest = overlays.reduce(
    (m, b) => Math.max(m, (b.posYPx ?? 0) + (b.heightPx ?? 180)),
    0,
  );
  const height = Math.max(canvasHeight, flowHeight + 40, lowest + 60);

  // Esc thoát công cụ đang bật
  useEffect(() => {
    if (mode === "none") return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMode("none");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode]);

  // Vào từ danh sách bài được giao thì cuộn tới đúng ô đó
  useEffect(() => {
    if (assignedBlockId == null) return;
    let tries = 0;
    const t = setInterval(() => {
      const el = document.getElementById(`block-${assignedBlockId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        clearInterval(t);
        return;
      }
      if (++tries > 30) clearInterval(t);
    }, 200);
    return () => clearInterval(t);
  }, [assignedBlockId]);

  // ───────── Ghi chú ─────────

  const createAnnotation = useCallback(
    async (
      kind: "note" | "highlight",
      anchor: AnnotationAnchor,
      colorValue?: string,
    ) => {
      const res = await fetch("/api/annotations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId,
          tocEntryId: current.id,
          kind,
          anchor,
          color: colorValue ?? null,
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      setAnnotations((prev) => [...prev, data.annotation]);
      if (kind === "note") setFocusNoteId(data.annotation.id);
    },
    [bookId, current.id],
  );

  const updateBody = useCallback(async (id: number, body: string) => {
    setAnnotations((prev) =>
      prev.map((a) => (a.id === id ? { ...a, body } : a)),
    );
    await fetch(`/api/annotations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    });
  }, []);

  const removeAnnotation = useCallback(async (id: number) => {
    setAnnotations((prev) => prev.filter((a) => a.id !== id));
    await fetch(`/api/annotations/${id}`, { method: "DELETE" });
  }, []);

  const jumpTo = useCallback((id: number) => {
    const el = document.getElementById(`annot-${id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    el?.classList.add("cp-annot-flash");
    window.setTimeout(() => el?.classList.remove("cp-annot-flash"), 1200);
  }, []);

  /** Toạ độ chuột → (phần trăm ngang, điểm ảnh dọc) trong trang. */
  function readPoint(clientX: number, clientY: number) {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      xPct: Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)),
      yPx: Math.max(0, Math.round(clientY - rect.top)),
    };
  }

  function onLayerClick(e: React.MouseEvent) {
    if (mode !== "note") return;
    const p = readPoint(e.clientX, e.clientY);
    createAnnotation("note", { xPct: p.xPct, yPx: p.yPx });
    setMode("none");
  }

  function startHighlight(e: React.MouseEvent) {
    if (mode !== "highlight") return;
    e.preventDefault();
    const start = readPoint(e.clientX, e.clientY);
    setDraft({ yPx: start.yPx, x1: start.xPct, x2: start.xPct });

    function move(ev: MouseEvent) {
      const p = readPoint(ev.clientX, ev.clientY);
      setDraft((d) => (d ? { ...d, x2: p.xPct } : d));
    }

    function up() {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      setDraft((d) => {
        if (d) {
          const left = Math.min(d.x1, d.x2);
          const width = Math.abs(d.x2 - d.x1);
          // Kéo quá ngắn thì coi như bấm nhầm
          if (width >= MIN_HIGHLIGHT_WIDTH_PCT) {
            createAnnotation(
              "highlight",
              {
                xPct: left,
                yPx: d.yPx,
                widthPct: width,
                heightPx: HIGHLIGHT_THICKNESS_PX,
              },
              color,
            );
          }
        }
        return null;
      });
      setMode("none");
    }

    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  }

  const blockById = new Map(blocks.map((b) => [b.id, b]));

  const renderExercise = (blockId: number) => {
    const b = blockById.get(blockId);
    if (!b) return null;
    return (
      <div
        id={`block-${b.id}`}
        style={{
          // Ô chèn dùng bề rộng admin đã đặt; ô đè đã có bề rộng ở khung ngoài
          width: b.placement === "chen" ? `${b.widthPct ?? 100}%` : undefined,
          height: b.heightPx ?? undefined,
        }}
        className={b.heightPx ? "cp-scroll overflow-y-auto" : undefined}
      >
        <BlockTextScope
          fontKey={b.fontKey}
          fontSize={b.fontSize}
          textColor={b.textColor}
          textAlign={b.textAlign}
          textFlags={b.textFlags}
        >
          <BlockView
            block={b}
            assignedItemId={b.id === assignedBlockId ? assignedItemId : null}
          />
        </BlockTextScope>
      </div>
    );
  };

  return (
    <div className="flex min-h-0 flex-1">
      <StaleNotice
        bookId={bookId}
        tocEntryId={current.id}
        baseline={watchSig}
      />

      {/* ───────── Cột trái: mục lục ───────── */}
      <aside className="cp-scroll cp-panel w-[260px] shrink-0 overflow-y-auto border-r border-[var(--cp-border)] p-4">
        <h2 className="mb-3 text-sm font-semibold">Mục lục</h2>
        <ul className="text-sm">
          {tree.map((n) => (
            <TocBranch
              key={n.id}
              node={n}
              bookId={bookId}
              currentId={current.id}
              depth={0}
            />
          ))}
        </ul>
      </aside>

      {/* ───────── Cột giữa: trang giáo trình ───────── */}
      <section className="cp-scroll min-w-0 flex-1 overflow-y-auto px-4 py-6">
        <div className="mx-auto w-full" style={{ maxWidth: PAGE_WIDTH_PX }}>
          <div
            ref={canvasRef}
            className="relative rounded-lg border border-[var(--cp-border)] bg-white shadow-sm"
            style={{ height }}
          >
            {/* Vệt màu admin bôi sẵn trong giáo trình */}
            <PageMarks marks={content.marks} />

            <div ref={flowRef} className="px-8 py-6">
              <PageRender content={content} renderExercise={renderExercise} />
            </div>

            {/* Ô bài tập kiểu đè */}
            {overlays.map((b) => (
              <div
                key={b.id}
                className="absolute z-10"
                style={{
                  left: `${b.posXPct ?? 10}%`,
                  top: b.posYPx ?? 80,
                  width: `${b.widthPct ?? 60}%`,
                  height: b.heightPx ?? undefined,
                }}
              >
                {renderExercise(b.id)}
              </div>
            ))}

            {/* Vệt bôi nằm dưới chữ */}
            {annotations
              .filter((a) => a.kind === "highlight")
              .map((a) => (
                <div
                  key={a.id}
                  id={`annot-${a.id}`}
                  className="group/hl absolute z-[5]"
                  style={{
                    left: `${a.anchor.xPct}%`,
                    top: a.anchor.yPx,
                    width: `${a.anchor.widthPct ?? 10}%`,
                    height: a.anchor.heightPx ?? HIGHLIGHT_THICKNESS_PX,
                    background: a.color ?? HIGHLIGHT_COLORS[0].value,
                    mixBlendMode: "multiply",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => removeAnnotation(a.id)}
                    title="Xóa vệt bôi"
                    className="absolute -right-2 -top-2 hidden h-4 w-4 items-center justify-center rounded-full bg-[var(--cp-danger)] text-[10px] text-white group-hover/hl:flex"
                  >
                    ×
                  </button>
                </div>
              ))}

            {/* Vệt đang kéo dở */}
            {draft && (
              <div
                className="pointer-events-none absolute z-[5]"
                style={{
                  left: `${Math.min(draft.x1, draft.x2)}%`,
                  top: draft.yPx,
                  width: `${Math.abs(draft.x2 - draft.x1)}%`,
                  height: HIGHLIGHT_THICKNESS_PX,
                  background: color,
                  mixBlendMode: "multiply",
                  opacity: 0.7,
                }}
              />
            )}

            {/* Chấm đỏ ghi chú nằm trên cùng */}
            {annotations
              .filter((a) => a.kind === "note")
              .map((a, i) => (
                <button
                  key={a.id}
                  id={`annot-${a.id}`}
                  type="button"
                  onClick={() => jumpTo(a.id)}
                  title="Ghi chú"
                  className="absolute z-20 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--cp-danger)] text-[10px] font-semibold text-white shadow"
                  style={{ left: `${a.anchor.xPct}%`, top: a.anchor.yPx }}
                >
                  {i + 1}
                </button>
              ))}

            {/* Lớp bắt chuột khi đang bật công cụ */}
            {mode !== "none" && (
              <div
                onClick={onLayerClick}
                onMouseDown={startHighlight}
                className="absolute inset-0 z-30 cursor-crosshair"
              />
            )}
          </div>
        </div>

        {/* Chuyển đầu mục */}
        <div className="mx-auto mt-8 flex w-full items-center justify-between gap-4 border-t border-[var(--cp-border)] pt-5"
          style={{ maxWidth: PAGE_WIDTH_PX }}
        >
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
      </section>

      {/* ───────── Cột phải: công cụ ───────── */}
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

function TocBranch({
  node,
  bookId,
  currentId,
  depth,
}: {
  node: TocNode;
  bookId: number;
  currentId: number;
  depth: number;
}) {
  return (
    <li>
      <Link
        href={`/books/${bookId}/study?toc=${node.id}`}
        style={{ paddingLeft: 8 + depth * 16 }}
        className={[
          "block truncate rounded-md py-1.5 pr-2 transition",
          node.id === currentId
            ? "bg-[var(--cp-primary-soft)] font-medium text-[var(--cp-primary)]"
            : depth === 0
              ? "hover:bg-[#faf3e3]"
              : "text-[var(--cp-text-muted)] hover:bg-[#faf3e3]",
        ].join(" ")}
      >
        {node.title}
      </Link>

      {node.children.length > 0 && (
        <ul>
          {node.children.map((c) => (
            <TocBranch
              key={c.id}
              node={c}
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
