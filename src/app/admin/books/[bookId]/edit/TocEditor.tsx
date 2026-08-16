"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import BlockCard from "@/components/blocks/BlockCard";
import InsertBlockPopup from "@/components/blocks/InsertBlockPopup";
import OverlayBlock from "@/components/blocks/OverlayBlock";
import SplitBlockWrapper from "@/components/blocks/SplitBlockWrapper";
import PageThumbnailPicker, {
  type PageOwner,
} from "@/components/pdf/PageThumbnailPicker";
import PdfPageFlow, { type SplitItem } from "@/components/pdf/PdfPageFlow";
import type { BlockDto, BlockType, Placement } from "@/lib/types";

export interface TocNodeDto {
  id: number;
  title: string;
  sortOrder: number;
  pageFrom: number | null;
  pageTo: number | null;
  pageCount: number;
  children: TocNodeDto[];
}

interface Props {
  bookId: number;
  bookTitle: string;
  pageCount: number;
  pdfUrl: string;
  initialTree: TocNodeDto[];
  initialOwners: Record<number, PageOwner>;
  /** Đầu mục được mở sẵn, lấy từ tham số ?toc= trên đường dẫn */
  initialSelectedId?: number | null;
}

type Mode = "view" | "pick";

interface PendingInsert {
  page: number;
  xPct: number;
  yPct: number;
}

export default function TocEditor({
  bookId,
  pageCount,
  pdfUrl,
  initialTree,
  initialOwners,
  initialSelectedId = null,
}: Props) {
  const router = useRouter();

  const [tree, setTree] = useState(initialTree);
  const [owners, setOwners] = useState(initialOwners);
  const [selectedId, setSelectedId] = useState<number | null>(initialSelectedId);
  const [mode, setMode] = useState<Mode>("view");
  const [draftRange, setDraftRange] = useState<{
    from: number;
    to: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [blocks, setBlocks] = useState<BlockDto[]>([]);
  const [blocksLoading, setBlocksLoading] = useState(false);
  const [pending, setPending] = useState<PendingInsert | null>(null);
  const [highlightedId, setHighlightedId] = useState<number | null>(null);

  const selected = useMemo(() => findNode(tree, selectedId), [tree, selectedId]);
  const assignedCount = useMemo(() => Object.keys(owners).length, [owners]);

  // ───────── Nạp dữ liệu ─────────

  const loadBlocks = useCallback(async (entryId: number) => {
    setBlocksLoading(true);
    try {
      const res = await fetch(`/api/toc/${entryId}/blocks`);
      if (res.ok) {
        const data = await res.json();
        setBlocks(data.blocks ?? []);
      }
    } finally {
      setBlocksLoading(false);
    }
  }, []);

  useEffect(() => {
    setPending(null);
    if (selectedId == null) {
      setBlocks([]);
      return;
    }
    loadBlocks(selectedId);
  }, [selectedId, loadBlocks]);

  async function reloadToc() {
    const res = await fetch(`/api/books/${bookId}/toc-tree`);
    if (res.ok) {
      const data = await res.json();
      setTree(data.tree);
      setOwners(data.owners);
    }
    router.refresh();
  }

  // ───────── Mục lục ─────────

  async function addEntry(parentId: number | null) {
    const title = window.prompt(
      parentId === null
        ? "Tên đầu mục (ví dụ: Bài 1)"
        : "Tên đầu mục con (ví dụ: Ngữ âm)",
    );
    if (!title?.trim()) return;

    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/books/${bookId}/toc`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), parentId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Không thêm được đầu mục");
        return;
      }
      await reloadToc();
      setSelectedId(data.entryId);
      setMode("pick");
      setDraftRange(null);
    } finally {
      setBusy(false);
    }
  }

  async function renameEntry(node: TocNodeDto) {
    const title = window.prompt("Đổi tên đầu mục", node.title);
    if (!title?.trim() || title.trim() === node.title) return;

    setBusy(true);
    try {
      await fetch(`/api/toc/${node.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim() }),
      });
      await reloadToc();
    } finally {
      setBusy(false);
    }
  }

  async function deleteEntry(node: TocNodeDto) {
    const ok = window.confirm(
      node.children.length > 0
        ? `Xóa "${node.title}" và toàn bộ ${node.children.length} đầu mục con bên trong?`
        : `Xóa đầu mục "${node.title}"?`,
    );
    if (!ok) return;

    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/toc/${node.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? "Không xóa được đầu mục");
        return;
      }
      if (selectedId === node.id) setSelectedId(null);
      await reloadToc();
    } finally {
      setBusy(false);
    }
  }

  async function savePageRange() {
    if (!selected || !draftRange) return;

    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/toc/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pageFrom: draftRange.from,
          pageTo: draftRange.to,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Không lưu được khoảng trang");
        return;
      }
      await reloadToc();
      setMode("view");
      setDraftRange(null);
    } finally {
      setBusy(false);
    }
  }

  async function clearPages() {
    if (!selected) return;
    if (blocks.length > 0) {
      setError(
        `Đầu mục này đang có ${blocks.length} ô bài tập neo vào các trang của nó. ` +
          "Xóa các ô bài tập trước, nếu không chúng sẽ trỏ vào trang không còn tồn tại.",
      );
      return;
    }
    if (!window.confirm(`Bỏ hết trang khỏi đầu mục "${selected.title}"?`)) return;

    setBusy(true);
    try {
      await fetch(`/api/toc/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pageFrom: null, pageTo: null }),
      });
      await reloadToc();
      setDraftRange(null);
    } finally {
      setBusy(false);
    }
  }

  // ───────── Ô bài tập ─────────

  async function addBlock(blockType: BlockType, placement: Placement) {
    if (!selected || !pending) return;
    setError(null);

    const res = await fetch("/api/blocks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tocEntryId: selected.id,
        blockType,
        placement,
        anchorPage: pending.page,
        posXPct: pending.xPct,
        posYPct: pending.yPct,
      }),
    });
    const data = await res.json();
    setPending(null);

    if (!res.ok) {
      setError(data.error ?? "Không thêm được ô bài tập");
      return;
    }
    await loadBlocks(selected.id);
  }

  const patchBlock = useCallback(
    async (blockId: number, body: Record<string, unknown>) => {
      setBlocks((prev) =>
        prev.map((b) => (b.id === blockId ? { ...b, ...body } : b)),
      );
      await fetch(`/api/blocks/${blockId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    },
    [],
  );

  const handleMoved = useCallback(
    (blockId: number, page: number, posXPct: number, posYPct: number) =>
      patchBlock(blockId, { anchorPage: page, posXPct, posYPct }),
    [patchBlock],
  );

  const handleResized = useCallback(
    (blockId: number, widthPct: number) => patchBlock(blockId, { widthPct }),
    [patchBlock],
  );

  const handleDeleted = useCallback((blockId: number) => {
    setBlocks((prev) => prev.filter((b) => b.id !== blockId));
  }, []);

  /** Xóa nhanh từ danh sách ở cột phải. */
  async function removeBlock(block: BlockDto) {
    const ok = window.confirm(
      `Xóa ô bài tập loại ${block.blockType} ở trang ${block.anchorPage}?\n\n` +
        "Những bài đã giao cho học viên trước đây vẫn giữ nguyên đề cũ, " +
        "thống kê không bị ảnh hưởng.",
    );
    if (!ok) return;

    const res = await fetch(`/api/blocks/${block.id}`, { method: "DELETE" });
    if (res.ok) handleDeleted(block.id);
  }

  const handleSaved = useCallback((updated: BlockDto) => {
    setBlocks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
  }, []);

  /** Kéo ô bài tập kiểu "chèn" sang chỗ cắt khác, có thể sang cả trang khác. */
  const handleSplitMoveTo = useCallback(
    (blockId: number, page: number, yPct: number) =>
      patchBlock(blockId, { anchorPage: page, posYPct: yPct }),
    [patchBlock],
  );

  /** Bấm một dòng ở cột phải thì cuộn tới đúng ô bài tập đó. */
  function jumpToBlock(blockId: number) {
    const el = document.getElementById(`block-${blockId}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedId(blockId);
    window.setTimeout(
      () => setHighlightedId((cur) => (cur === blockId ? null : cur)),
      1800,
    );
  }

  // ───────── Dựng nội dung chèn / đè cho từng trang ─────────

  const splitsForPage = useCallback(
    (page: number): SplitItem[] =>
      blocks
        .filter((b) => b.placement === "chen" && b.anchorPage === page)
        .map((b) => ({
          key: b.id,
          atPct: b.posYPct ?? 50,
          node: (
            <SplitBlockWrapper block={b} onMoveTo={handleSplitMoveTo}>
              <BlockCard
                bookId={bookId}
                block={b}
                highlighted={highlightedId === b.id}
                onDeleted={handleDeleted}
                onSaved={handleSaved}
              />
            </SplitBlockWrapper>
          ),
        })),
    [blocks, bookId, handleDeleted, handleSaved, handleSplitMoveTo, highlightedId],
  );

  const renderSegmentOverlay = useCallback(
    (page: number, segFrom: number, segTo: number) => {
      // Lát cuối cùng của trang phải nhận cả mốc 100, nếu không ô bài tập
      // nằm sát đáy trang sẽ không thuộc lát nào và biến mất khỏi màn hình.
      const isLastSegment = segTo >= 100;
      const overlays = blocks.filter((b) => {
        if (b.placement !== "de" || b.anchorPage !== page) return false;
        const y = b.posYPct ?? 0;
        return y >= segFrom && (y < segTo || isLastSegment);
      });

      const showPopup =
        pending !== null &&
        pending.page === page &&
        pending.yPct >= segFrom &&
        pending.yPct < segTo;

      return (
        <>
          {/* Lớp bắt sự kiện bấm, nằm dưới cùng để không che ô bài tập */}
          <div
            className="absolute inset-0 z-0 cursor-crosshair"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const localX = ((e.clientX - rect.left) / rect.width) * 100;
              const localY = ((e.clientY - rect.top) / rect.height) * 100;
              setPending({
                page,
                xPct: Math.max(0, Math.min(100, localX)),
                // Quy đổi từ toạ độ trong lát cắt về toạ độ của cả trang
                yPct: segFrom + (localY / 100) * (segTo - segFrom),
              });
            }}
          />

          {overlays.map((b) => (
            <OverlayBlock
              key={b.id}
              block={b}
              segFrom={segFrom}
              segTo={segTo}
              onMoved={handleMoved}
              onResized={handleResized}
            >
              <BlockCard
                bookId={bookId}
                block={b}
                highlighted={highlightedId === b.id}
                onDeleted={handleDeleted}
                onSaved={handleSaved}
              />
            </OverlayBlock>
          ))}

          {showPopup && (
            <InsertBlockPopup
              atXPct={pending!.xPct}
              atYPct={
                ((pending!.yPct - segFrom) / Math.max(0.01, segTo - segFrom)) *
                100
              }
              onPick={addBlock}
              onClose={() => setPending(null)}
            />
          )}
        </>
      );
    },
    // addBlock đọc `pending` và `selected` nên phải nằm trong danh sách này
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      blocks,
      pending,
      bookId,
      handleMoved,
      handleResized,
      handleDeleted,
      handleSaved,
      highlightedId,
      selected,
    ],
  );

  return (
    <div className="flex min-h-0 flex-1">
      {/* ───────── Cột trái: mục lục ───────── */}
      <aside className="cp-scroll cp-panel w-[270px] shrink-0 overflow-y-auto border-r border-[var(--cp-border)] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Mục lục</h2>
          <button
            type="button"
            onClick={() => addEntry(null)}
            disabled={busy}
            className="cp-btn cp-btn-ghost !px-2 !py-1 text-xs"
          >
            + Đầu mục
          </button>
        </div>

        {tree.length === 0 && (
          <p className="rounded-lg bg-[#faf3e3] px-3 py-4 text-xs leading-relaxed text-[var(--cp-text-muted)]">
            Chưa có đầu mục nào.
            <br />
            <br />
            Bấm <b>+ Đầu mục</b> để tạo, ví dụ &ldquo;Bài 1&rdquo;. Sau đó chọn
            các trang liền nhau thuộc về nó.
          </p>
        )}

        <ul>
          {tree.map((parent) => (
            <li key={parent.id} className="mb-1">
              <EntryRow
                node={parent}
                depth={0}
                selected={selectedId === parent.id}
                onSelect={() => {
                  setSelectedId(parent.id);
                  setMode("view");
                  setDraftRange(null);
                }}
                onAddChild={() => addEntry(parent.id)}
                onRename={() => renameEntry(parent)}
                onDelete={() => deleteEntry(parent)}
              />
              {parent.children.length > 0 && (
                <ul>
                  {parent.children.map((child) => (
                    <li key={child.id}>
                      <EntryRow
                        node={child}
                        depth={1}
                        selected={selectedId === child.id}
                        onSelect={() => {
                          setSelectedId(child.id);
                          setMode("view");
                          setDraftRange(null);
                        }}
                        onRename={() => renameEntry(child)}
                        onDelete={() => deleteEntry(child)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>

        <div className="mt-4 border-t border-[var(--cp-border)] pt-3 text-xs text-[var(--cp-text-muted)]">
          Đã gán {assignedCount} / {pageCount} trang
          {assignedCount < pageCount && (
            <div className="mt-1 text-[var(--cp-warn)]">
              {pageCount - assignedCount} trang chưa gán sẽ bị ẩn với học viên
            </div>
          )}
        </div>
      </aside>

      {/* ───────── Cột giữa: nội dung ───────── */}
      <section className="cp-scroll min-w-0 flex-1 overflow-y-auto p-6">
        {error && (
          <div className="mb-4 flex items-start gap-3 rounded-lg border border-[var(--cp-danger)] bg-[var(--cp-danger-soft)] px-3 py-2 text-sm text-[var(--cp-danger)]">
            <span className="flex-1">{error}</span>
            <button type="button" onClick={() => setError(null)}>
              ×
            </button>
          </div>
        )}

        {!selected ? (
          <div className="flex h-full items-center justify-center text-sm text-[var(--cp-text-muted)]">
            Chọn một đầu mục ở cột bên trái để xem, gán trang hoặc thêm bài tập.
          </div>
        ) : mode === "pick" ? (
          <>
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 className="text-[0.95rem] font-semibold">
                Chọn trang cho &ldquo;{selected.title}&rdquo;
              </h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="cp-btn cp-btn-ghost text-sm"
                  onClick={() => {
                    setMode("view");
                    setDraftRange(null);
                  }}
                  disabled={busy}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="cp-btn cp-btn-primary text-sm"
                  onClick={savePageRange}
                  disabled={busy || !draftRange}
                >
                  Lưu khoảng trang
                </button>
              </div>
            </div>

            <PageThumbnailPicker
              pdfUrl={pdfUrl}
              pageCount={pageCount}
              owners={owners}
              currentEntryId={selected.id}
              value={draftRange}
              onChange={setDraftRange}
            />
          </>
        ) : (
          <>
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 className="text-[0.95rem] font-semibold">
                {selected.title}
                {selected.pageFrom != null && (
                  <span className="ml-2 text-sm font-normal text-[var(--cp-text-muted)]">
                    trang {selected.pageFrom}
                    {selected.pageTo !== selected.pageFrom &&
                      `–${selected.pageTo}`}
                    {blocks.length > 0 && ` · ${blocks.length} ô bài tập`}
                  </span>
                )}
              </h2>
              <div className="flex gap-2">
                {selected.pageCount > 0 && (
                  <button
                    type="button"
                    className="cp-btn cp-btn-ghost text-sm"
                    onClick={clearPages}
                    disabled={busy}
                  >
                    Bỏ hết trang
                  </button>
                )}
                <button
                  type="button"
                  className="cp-btn cp-btn-primary text-sm"
                  onClick={() => {
                    setMode("pick");
                    setDraftRange(
                      selected.pageFrom != null && selected.pageTo != null
                        ? { from: selected.pageFrom, to: selected.pageTo }
                        : null,
                    );
                  }}
                  disabled={busy}
                >
                  {selected.pageCount > 0 ? "Chọn lại trang" : "Chọn trang"}
                </button>
              </div>
            </div>

            {selected.pageFrom == null || selected.pageTo == null ? (
              <div className="cp-card px-6 py-16 text-center text-sm leading-relaxed text-[var(--cp-text-muted)]">
                Đầu mục này chưa có trang nào.
                <br />
                {selected.children.length > 0 ? (
                  <>
                    Nó đang là nhãn gom nhóm — học viên bấm vào sẽ tự nhảy xuống
                    đầu mục con đầu tiên.
                  </>
                ) : (
                  <>
                    Bấm <b>Chọn trang</b> để gán các trang liền nhau cho nó.
                  </>
                )}
              </div>
            ) : (
              <>
                <p className="mb-3 rounded-lg bg-[var(--cp-primary-soft)] px-3 py-2 text-xs text-[var(--cp-primary)]">
                  Bấm vào bất kỳ chỗ nào trên trang để thêm ô bài tập tại đúng
                  vị trí đó.
                </p>

                {blocksLoading && (
                  <p className="mb-2 text-xs text-[var(--cp-text-muted)]">
                    Đang tải ô bài tập…
                  </p>
                )}

                <PdfPageFlow
                  pdfUrl={pdfUrl}
                  pageFrom={selected.pageFrom}
                  pageTo={selected.pageTo}
                  splitsForPage={splitsForPage}
                  renderSegmentOverlay={renderSegmentOverlay}
                />
              </>
            )}
          </>
        )}
      </section>

      {/* ───────── Cột phải: danh sách ô bài tập ───────── */}
      <aside className="cp-scroll cp-panel w-[230px] shrink-0 overflow-y-auto border-l border-[var(--cp-border)] p-4">
        <h2 className="mb-3 text-sm font-semibold">Ô bài tập</h2>

        {selected && selected.pageCount > 0 ? (
          blocks.length === 0 ? (
            <p className="text-xs leading-relaxed text-[var(--cp-text-muted)]">
              Đầu mục này chưa có ô bài tập nào. Bấm vào chỗ bất kỳ trên trang
              ở cột giữa để thêm.
            </p>
          ) : (
            <ul className="flex flex-col gap-1 text-xs">
              {blocks
                .slice()
                .sort(
                  (a, b) =>
                    a.anchorPage - b.anchorPage ||
                    (a.posYPct ?? 0) - (b.posYPct ?? 0),
                )
                .map((b) => (
                  <li
                    key={b.id}
                    className={[
                      "group flex items-center gap-1 rounded-md transition",
                      highlightedId === b.id
                        ? "bg-[var(--cp-warn-soft)]"
                        : "bg-[#faf3e3] hover:bg-[var(--cp-primary-soft)]",
                    ].join(" ")}
                  >
                    <button
                      type="button"
                      onClick={() => jumpToBlock(b.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left"
                      title="Bấm để nhảy tới ô bài tập này"
                    >
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-[var(--cp-primary)] text-[10px] font-semibold text-white">
                        {b.blockType}
                      </span>
                      <span className="truncate text-[var(--cp-text-muted)]">
                        tr.{b.anchorPage} ·{" "}
                        {b.placement === "chen" ? "chèn" : "đè"} ·{" "}
                        {Math.round(b.posYPct ?? 0)}%
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeBlock(b)}
                      title="Xóa ô bài tập này"
                      className="mr-1 flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--cp-text-muted)] opacity-0 transition hover:bg-white hover:text-[var(--cp-danger)] group-hover:opacity-100"
                    >
                      ×
                    </button>
                  </li>
                ))}
            </ul>
          )
        ) : (
          <p className="text-xs leading-relaxed text-[var(--cp-text-muted)]">
            Chọn một đầu mục đã có trang để thêm ô bài tập vào.
          </p>
        )}

        <div className="mt-6 border-t border-[var(--cp-border)] pt-4">
          <p className="text-xs leading-relaxed text-[var(--cp-text-muted)]">
            Mục lục và vị trí ô bài tập tự lưu. Riêng nội dung ô bài tập phải
            bấm nút <b>Lưu</b> trên từng ô.
          </p>
        </div>
      </aside>
    </div>
  );
}

function EntryRow({
  node,
  depth,
  selected,
  onSelect,
  onAddChild,
  onRename,
  onDelete,
}: {
  node: TocNodeDto;
  depth: number;
  selected: boolean;
  onSelect: () => void;
  onAddChild?: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className={[
        "group flex items-center gap-1 rounded-md px-2 py-1.5 text-sm",
        selected ? "bg-[var(--cp-primary-soft)]" : "hover:bg-[#faf3e3]",
      ].join(" ")}
      style={{ paddingLeft: 8 + depth * 16 }}
    >
      <button
        type="button"
        onClick={onSelect}
        className="min-w-0 flex-1 truncate text-left"
        title={node.title}
      >
        <span className={depth === 0 ? "font-medium" : ""}>{node.title}</span>
        <span className="ml-1.5 text-[11px] text-[var(--cp-text-muted)]">
          {node.pageFrom != null
            ? node.pageFrom === node.pageTo
              ? `tr.${node.pageFrom}`
              : `tr.${node.pageFrom}–${node.pageTo}`
            : "—"}
        </span>
      </button>

      <span className="flex shrink-0 gap-0.5 opacity-0 transition group-hover:opacity-100">
        {onAddChild && (
          <IconBtn title="Thêm đầu mục con" onClick={onAddChild}>
            +
          </IconBtn>
        )}
        <IconBtn title="Đổi tên" onClick={onRename}>
          ✎
        </IconBtn>
        <IconBtn title="Xóa" onClick={onDelete} danger>
          ×
        </IconBtn>
      </span>
    </div>
  );
}

function IconBtn({
  title,
  onClick,
  danger,
  children,
}: {
  title: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={[
        "flex h-5 w-5 items-center justify-center rounded text-xs hover:bg-white",
        danger ? "text-[var(--cp-danger)]" : "text-[var(--cp-text-muted)]",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

function findNode(tree: TocNodeDto[], id: number | null): TocNodeDto | null {
  if (id == null) return null;
  for (const parent of tree) {
    if (parent.id === id) return parent;
    const child = parent.children.find((c) => c.id === id);
    if (child) return child;
  }
  return null;
}
