"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import BlockCard from "@/components/blocks/BlockCard";
import InsertBlockPopup from "@/components/blocks/InsertBlockPopup";
import OverlayBlock from "@/components/blocks/OverlayBlock";
import SplitBlockWrapper from "@/components/blocks/SplitBlockWrapper";
import PageThumbnailPicker, {
  type PageOwner,
} from "@/components/pdf/PageThumbnailPicker";
import PdfPageFlow, { type SplitItem } from "@/components/pdf/PdfPageFlow";
import { snapOutOfCuts } from "@/components/pdf/cutRanges";
import type { BlockDto, BlockType, Placement } from "@/lib/types";

export interface CutDto {
  id: number;
  pageNumber: number;
  fromPct: number;
  toPct: number;
}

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
  /** Những dải đã bị cắt bỏ khỏi các trang */
  initialCuts: CutDto[];
  /** Đầu mục được mở sẵn, lấy từ tham số ?toc= trên đường dẫn */
  initialSelectedId?: number | null;
}

/** Mục lục có 3 tầng: đầu mục lớn → đầu mục con → đầu mục nhỏ. */
const MAX_DEPTH = 3;

const DEPTH_PROMPT = [
  "Tên đầu mục lớn (ví dụ: Bài 1)",
  "Tên đầu mục con (ví dụ: Ngữ âm)",
  "Tên đầu mục nhỏ (ví dụ: Thanh điệu)",
];

const DEPTH_LABEL = ["đầu mục lớn", "đầu mục con", "đầu mục nhỏ"];

type Mode = "view" | "pick" | "cut";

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
  initialCuts,
  initialSelectedId = null,
}: Props) {
  const router = useRouter();

  const [tree, setTree] = useState(initialTree);
  const [owners, setOwners] = useState(initialOwners);
  const [cuts, setCuts] = useState<CutDto[]>(initialCuts);

  /**
   * Vùng đang được chọn để cắt.
   *
   * Bấm lần đầu đặt mép trên, bấm lần hai đặt mép dưới, bấm lần ba thì bắt
   * đầu lại. Không dùng kiểu rê chuột vì mỗi lần chuột nhúc nhích là vẽ lại
   * cả trang giáo trình — rất giật.
   *
   * Hai mép được phép nằm ở HAI TRANG KHÁC NHAU: cắt từ giữa trang 3 tới
   * giữa trang 5 nghĩa là bỏ nửa dưới trang 3, cả trang 4, và nửa trên trang
   * 5. Đây là trường hợp rất hay gặp — một phần thừa trải qua nhiều trang.
   */
  const [cutNotice, setCutNotice] = useState<string | null>(null);

  const [cutDraft, setCutDraft] = useState<{
    fromPage: number;
    fromPct: number;
    toPage: number | null;
    toPct: number | null;
  } | null>(null);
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
      setCuts(data.cuts ?? []);
    }
    router.refresh();
  }

  // ───────── Mục lục ─────────

  async function addEntry(parentId: number | null, depth = 0) {
    const title = window.prompt(DEPTH_PROMPT[depth] ?? DEPTH_PROMPT[2]);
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

  /**
   * Vẽ một đầu mục và toàn bộ nhánh dưới nó.
   *
   * Đệ quy thay vì viết tay từng tầng, để mục lục ba tầng
   * (đầu mục lớn → đầu mục con → đầu mục nhỏ) không phải lặp lại ba khối
   * mã gần giống nhau.
   */
  function renderEntry(node: TocNodeDto, depth: number): React.ReactNode {
    return (
      <li key={node.id} className={depth === 0 ? "mb-1" : undefined}>
        <EntryRow
          node={node}
          depth={depth}
          selected={selectedId === node.id}
          onSelect={() => {
            setSelectedId(node.id);
            setMode("view");
            setDraftRange(null);
          }}
          // Tầng cuối cùng thì không thêm được tầng con nữa
          onAddChild={
            depth < MAX_DEPTH - 1 ? () => addEntry(node.id, depth + 1) : undefined
          }
          onRename={() => renameEntry(node)}
          onDelete={() => deleteEntry(node)}
        />
        {node.children.length > 0 && (
          <ul>{node.children.map((c) => renderEntry(c, depth + 1))}</ul>
        )}
      </li>
    );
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

  /**
   * Đổi kích cỡ ô bài tập.
   *
   * Kéo tới đâu vẽ tới đó, nhưng chỉ GHI XUỐNG MÁY CHỦ khi thả tay. Ghi theo
   * từng điểm ảnh chuột đi qua thì một cú kéo sinh ra hàng trăm lượt lưu.
   */
  const handleResized = useCallback(
    (
      blockId: number,
      size: { widthPct: number; heightPx: number | null },
      final: boolean,
    ) => {
      setBlocks((prev) =>
        prev.map((b) => (b.id === blockId ? { ...b, ...size } : b)),
      );
      if (final) {
        fetch(`/api/blocks/${blockId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(size),
        });
      }
    },
    [],
  );

  const handleDeleted = useCallback((blockId: number) => {
    setBlocks((prev) => prev.filter((b) => b.id !== blockId));
  }, []);

  /** Xóa nhanh từ danh sách ở cột phải. */
  async function removeBlock(block: BlockDto) {
    const ok = window.confirm(
      `Xóa ô bài tập loại ${block.blockType}?\n\n` +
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

  // ───────── Cắt giáo trình ─────────

  const cutsForPage = useCallback(
    (page: number) => cuts.filter((c) => c.pageNumber === page),
    [cuts],
  );

  /** Vùng đang chọn, đã sắp xếp trên trước dưới sau. */
  /**
   * Vùng đang chọn, tách thành từng trang một.
   *
   * Cắt qua nhiều trang thì trang đầu bị bỏ từ mép trên xuống hết trang,
   * các trang ở giữa bỏ sạch, trang cuối bỏ từ đầu trang tới mép dưới.
   */
  const draftRanges = useMemo(() => {
    if (!cutDraft || cutDraft.toPage === null || cutDraft.toPct === null) {
      return [];
    }

    // Người dùng có thể bấm mép dưới ở trang TRƯỚC mép trên — đảo lại cho đúng
    const a = { page: cutDraft.fromPage, pct: cutDraft.fromPct };
    const b = { page: cutDraft.toPage, pct: cutDraft.toPct };
    const [top, bottom] =
      a.page < b.page || (a.page === b.page && a.pct <= b.pct)
        ? [a, b]
        : [b, a];

    if (top.page === bottom.page) {
      return [{ pageNumber: top.page, fromPct: top.pct, toPct: bottom.pct }];
    }

    const out = [{ pageNumber: top.page, fromPct: top.pct, toPct: 100 }];
    for (let p = top.page + 1; p < bottom.page; p++) {
      out.push({ pageNumber: p, fromPct: 0, toPct: 100 });
    }
    out.push({ pageNumber: bottom.page, fromPct: 0, toPct: bottom.pct });
    return out;
  }, [cutDraft]);

  /** Số ô bài tập sẽ bị xóa theo nếu cắt vùng đang chọn. */
  const blocksInDraft = blocks.filter((b) =>
    draftRanges.some(
      (r) =>
        r.pageNumber === b.anchorPage &&
        (b.posYPct ?? 0) >= r.fromPct &&
        (b.posYPct ?? 0) <= r.toPct,
    ),
  ).length;

  const applyCut = useCallback(async () => {
    if (draftRanges.length === 0) return;

    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/books/${bookId}/cuts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ranges: draftRanges }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error ?? "Không cắt được");
        return;
      }

      // Thêm ngay vào danh sách để phần bị cắt biến mất tức thì, không phải
      // chờ tải lại cả mục lục.
      setCuts((prev) => [...prev, ...(data.cuts ?? [])]);
      setCutDraft(null);

      // Ô bài tập nằm trong vùng vừa cắt đã bị xóa ở máy chủ — nạp lại danh
      // sách để cột phải không còn hiện những ô không còn tồn tại.
      if (data.deletedBlocks > 0) {
        setCutNotice(
          `Đã cắt bỏ vùng đó, kèm ${data.deletedBlocks} ô bài tập nằm trong đó.`,
        );
        if (selectedId != null) loadBlocks(selectedId);
      } else {
        setCutNotice(null);
      }
    } finally {
      setBusy(false);
    }
  }, [bookId, draftRanges, selectedId, loadBlocks]);

  async function removeCut(cutId: number) {
    setBusy(true);
    try {
      const res = await fetch(`/api/books/${bookId}/cuts/${cutId}`, {
        method: "DELETE",
      });
      if (res.ok) setCuts((prev) => prev.filter((c) => c.id !== cutId));
    } finally {
      setBusy(false);
    }
  }

  // Enter để cắt, Esc để bỏ vùng đang chọn
  useEffect(() => {
    if (mode !== "cut") return;

    function onKey(e: KeyboardEvent) {
      if (e.key === "Enter") {
        e.preventDefault();
        applyCut();
      } else if (e.key === "Escape") {
        e.preventDefault();
        setCutDraft(null);
      }
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, applyCut]);

  // Dùng ref thay vì đưa thẳng vào danh sách phụ thuộc: nếu không, mỗi lần
  // số ô đổi là hàm vẽ lớp phủ bị dựng lại và cả trang giáo trình vẽ lại theo.
  const blocksInDraftRef = useRef(0);
  blocksInDraftRef.current = blocksInDraft;

  const draftRangesRef = useRef(draftRanges);
  draftRangesRef.current = draftRanges;

  /** Lớp phủ dùng riêng cho chế độ cắt: bắt bấm chuột và vẽ vùng đang chọn. */
  const renderCutOverlay = useCallback(
    (page: number, segFrom: number, segTo: number) => {
      const height = Math.max(0.01, segTo - segFrom);
      const toLocal = (pct: number) => ((pct - segFrom) / height) * 100;

      // Dải của vùng đang chọn rơi vào đúng trang này
      const band = draftRangesRef.current.find((r) => r.pageNumber === page);

      // ...và phần của dải đó thật sự nằm trong lát cắt này
      const visibleBand =
        band && band.toPct > segFrom && band.fromPct < segTo
          ? {
              from: Math.max(band.fromPct, segFrom),
              to: Math.min(band.toPct, segTo),
            }
          : null;

      const draft = cutDraft;
      const showLine =
        draft &&
        draft.toPage === null &&
        draft.fromPage === page &&
        draft.fromPct >= segFrom &&
        draft.fromPct <= segTo;

      return (
        <>
          <div
            className="absolute inset-0 z-0 cursor-crosshair"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const localY = ((e.clientY - rect.top) / rect.height) * 100;
              const y = Math.max(
                0,
                Math.min(100, segFrom + (localY / 100) * height),
              );

              setCutDraft((prev) =>
                // Chưa chọn gì, hoặc đã chọn xong một vùng rồi thì lần bấm
                // này bắt đầu vùng mới. Đang chọn dở thì đây là mép dưới —
                // KHÔNG so trang, vì mép dưới nằm ở trang khác là chuyện
                // bình thường: cắt một đoạn thừa trải qua vài trang.
                !prev || prev.toPage !== null
                  ? { fromPage: page, fromPct: y, toPage: null, toPct: null }
                  : { ...prev, toPage: page, toPct: y },
              );
            }}
          />

          {showLine && (
            <div
              className="pointer-events-none absolute left-0 right-0 z-10 border-t-2 border-dashed border-[var(--cp-danger)]"
              style={{ top: `${toLocal(draft!.fromPct)}%` }}
            >
              <span className="absolute left-2 -top-6 rounded bg-[var(--cp-danger)] px-2 py-0.5 text-[11px] text-white">
                Mép trên — bấm tiếp để chọn mép dưới (được phép ở trang khác)
              </span>
            </div>
          )}

          {visibleBand && (
            <div
              className="pointer-events-none absolute left-0 right-0 z-10 border-y-2 border-dashed border-[var(--cp-danger)] bg-[rgba(185,28,28,0.22)]"
              style={{
                top: `${toLocal(visibleBand.from)}%`,
                height: `${toLocal(visibleBand.to) - toLocal(visibleBand.from)}%`,
              }}
            >
              {page === draftRangesRef.current[0]?.pageNumber && (
                <span className="absolute left-2 top-1 rounded bg-[var(--cp-danger)] px-2 py-0.5 text-[11px] text-white">
                  Nhấn Enter để cắt bỏ · Esc để bỏ chọn
                  {draftRangesRef.current.length > 1 &&
                    ` · ${draftRangesRef.current.length} trang`}
                  {blocksInDraftRef.current > 0 &&
                    ` · mất ${blocksInDraftRef.current} ô bài tập`}
                </span>
              )}
            </div>
          )}
        </>
      );
    },
    [cutDraft],
  );

  // ───────── Dựng nội dung chèn / đè cho từng trang ─────────

  const splitsForPage = useCallback(
    (page: number): SplitItem[] =>
      blocks
        .filter((b) => b.placement === "chen" && b.anchorPage === page)
        .map((b) => ({
          key: b.id,
          atPct: b.posYPct ?? 50,
          node: (
            <SplitBlockWrapper
              block={b}
              onMoveTo={handleSplitMoveTo}
              onResized={handleResized}
            >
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
    [
      blocks,
      bookId,
      handleDeleted,
      handleSaved,
      handleSplitMoveTo,
      handleResized,
      highlightedId,
    ],
  );

  const renderSegmentOverlay = useCallback(
    (page: number, segFrom: number, segTo: number, isLastOfPage: boolean) => {
      // Lát cuối cùng của trang phải nhận cả mốc cuối, nếu không ô bài tập
      // nằm sát đáy sẽ không thuộc lát nào và biến mất khỏi màn hình. Sau
      // khi cắt, mốc cuối có thể là 80% chứ không phải 100%, nên phải hỏi
      // bộ vẽ trang chứ không tự so với 100.
      const pageCuts = cutsForPage(page);
      const overlays = blocks.filter((b) => {
        if (b.placement !== "de" || b.anchorPage !== page) return false;
        const y = snapOutOfCuts(b.posYPct ?? 0, pageCuts);
        return y >= segFrom && (y < segTo || isLastOfPage);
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
              yPct={snapOutOfCuts(b.posYPct ?? 10, pageCuts)}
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
      cutsForPage,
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
            + Đầu mục lớn
          </button>
        </div>

        {tree.length === 0 && (
          <p className="rounded-lg bg-[#faf3e3] px-3 py-4 text-xs leading-relaxed text-[var(--cp-text-muted)]">
            Chưa có đầu mục nào.
            <br />
            <br />
            Bấm <b>+ Đầu mục lớn</b> để tạo, ví dụ &ldquo;Bài 1&rdquo;. Sau đó chọn
            các trang liền nhau thuộc về nó.
          </p>
        )}

        <ul>{tree.map((node) => renderEntry(node, 0))}</ul>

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
        ) : mode === "cut" ? (
          <CutMode
            selected={selected}
            pdfUrl={pdfUrl}
            cutsForPage={cutsForPage}
            renderCutOverlay={renderCutOverlay}
            cuts={cuts}
            draftReady={draftRanges.length > 0}
            draftPageCount={draftRanges.length}
            blocksInDraft={blocksInDraft}
            notice={cutNotice}
            busy={busy}
            onRemoveCut={removeCut}
          />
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

            <p className="mb-3 rounded-lg bg-[#faf3e3] px-3 py-2 text-xs leading-relaxed text-[var(--cp-text-muted)]">
              Đầu mục con và đầu mục nhỏ được phép dùng chung trang với đầu mục
              lớn của mình — đó chính là cách chia một bài học thành nhiều
              phần. Chỉ hai <b>đầu mục lớn</b> khác nhau là không được giành
              nhau một trang; những trang đó bị làm mờ và không bấm được.
            </p>

            <PageThumbnailPicker
              pdfUrl={pdfUrl}
              pageCount={pageCount}
              owners={owners}
              currentRootId={findRootId(tree, selected.id)}
              value={draftRange}
              onChange={setDraftRange}
            />
          </>
        ) : (
          <>
            <div className="mb-4">
              <h2 className="text-[0.95rem] font-semibold">
                {selected.title}
                {blocks.length > 0 && (
                  <span className="ml-2 text-sm font-normal text-[var(--cp-text-muted)]">
                    {blocks.length} ô bài tập
                  </span>
                )}
              </h2>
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

                {/* Bề rộng phải TRÙNG với màn hình học của học viên
                    (max-w-[860px]). Ô bài tập đặt bề rộng theo phần trăm của
                    trang, nên trang rộng hơn là mọi thứ bên trong to hơn
                    theo — admin dựng một kiểu, học viên nhìn ra kiểu khác. */}
                <div className="mx-auto max-w-[860px]">
                  <PdfPageFlow
                    pdfUrl={pdfUrl}
                    pageFrom={selected.pageFrom}
                    pageTo={selected.pageTo}
                    splitsForPage={splitsForPage}
                    cutsForPage={cutsForPage}
                    renderSegmentOverlay={renderSegmentOverlay}
                  />
                </div>
              </>
            )}
          </>
        )}
      </section>

      {/* ───────── Cột phải: thao tác với trang, rồi danh sách ô bài tập ───────── */}
      <aside className="cp-scroll cp-panel w-[230px] shrink-0 overflow-y-auto border-l border-[var(--cp-border)] p-4">
        {/* Ba nút này trước đây nằm trên đầu cột giữa, đẩy nội dung giáo trình
            xuống thấp. Gom về đây thì cột giữa chỉ còn đúng trang sách. */}
        {selected && (
          <div className="mb-5">
            <h2 className="mb-3 text-sm font-semibold">Trang</h2>

            {/* Đang cắt thì chỉ hiện đúng những nút của việc cắt. Để lẫn
                với các nút khác rất dễ bấm nhầm giữa chừng. */}
            {mode === "cut" ? (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  className="cp-btn cp-btn-danger w-full text-sm"
                  onClick={applyCut}
                  disabled={busy || draftRanges.length === 0}
                >
                  Cắt bỏ (Enter)
                </button>

                {draftRanges.length > 0 && (
                  <button
                    type="button"
                    className="cp-btn cp-btn-ghost w-full text-sm"
                    onClick={() => setCutDraft(null)}
                    disabled={busy}
                  >
                    Bỏ vùng đang chọn
                  </button>
                )}

                <button
                  type="button"
                  className="cp-btn cp-btn-ghost w-full text-sm"
                  onClick={() => {
                    setMode("view");
                    setCutDraft(null);
                    setCutNotice(null);
                  }}
                  disabled={busy}
                >
                  Xong
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  className="cp-btn cp-btn-primary w-full text-sm"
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

                {selected.pageCount > 0 && (
                  <>
                    <button
                      type="button"
                      className="cp-btn cp-btn-ghost w-full text-sm"
                      onClick={() => {
                        setMode("cut");
                        setCutDraft(null);
                      }}
                      disabled={busy}
                    >
                      Cắt trang
                    </button>

                    <button
                      type="button"
                      className="cp-btn cp-btn-ghost w-full text-sm"
                      onClick={clearPages}
                      disabled={busy}
                    >
                      Bỏ hết trang
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}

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
                        {b.placement === "chen" ? "chèn" : "đè"}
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

/**
 * Chế độ cắt trang.
 *
 * Bấm hai lần lên trang để chọn mép trên và mép dưới, rồi Enter. Phần được
 * chọn biến mất và hai phần còn lại dính liền nhau ngay lập tức.
 *
 * Ô bài tập KHÔNG hiện ở chế độ này. Vừa cắt vừa nhìn thấy ô bài tập thì mỗi
 * cú bấm lại thành thêm ô mới, rất dễ nhầm.
 */
function CutMode({
  selected,
  pdfUrl,
  cutsForPage,
  renderCutOverlay,
  cuts,
  draftReady,
  draftPageCount,
  blocksInDraft,
  notice,
  busy,
  onRemoveCut,
}: {
  selected: TocNodeDto;
  pdfUrl: string;
  cutsForPage: (page: number) => CutDto[];
  renderCutOverlay: (
    page: number,
    segFrom: number,
    segTo: number,
  ) => React.ReactNode;
  cuts: CutDto[];
  draftReady: boolean;
  draftPageCount: number;
  blocksInDraft: number;
  notice: string | null;
  busy: boolean;
  onRemoveCut: (cutId: number) => void;
}) {
  if (selected.pageFrom == null || selected.pageTo == null) {
    return (
      <div className="cp-card px-6 py-16 text-center text-sm text-[var(--cp-text-muted)]">
        Đầu mục này chưa có trang nào để cắt.
      </div>
    );
  }

  const cutsHere = cuts
    .filter(
      (c) =>
        c.pageNumber >= selected.pageFrom! && c.pageNumber <= selected.pageTo!,
    )
    .sort((a, b) => a.pageNumber - b.pageNumber || a.fromPct - b.fromPct);

  return (
    <>
      <div className="mb-4">
        <h2 className="text-[0.95rem] font-semibold">
          Cắt trang — &ldquo;{selected.title}&rdquo;
        </h2>
      </div>

      <p className="mb-3 rounded-lg bg-[var(--cp-warn-soft)] px-3 py-2 text-xs leading-relaxed text-[var(--cp-text)]">
        Bấm một lần để đặt <b>mép trên</b>, bấm lần nữa để đặt <b>mép dưới</b>,
        rồi nhấn <b>Enter</b>. Phần ở giữa biến mất và hai phần còn lại dính
        liền nhau ngay. Bấm tiếp lần thứ ba thì chọn lại từ đầu, Esc để bỏ
        chọn.
        <br />
        Hai mép <b>được phép ở hai trang khác nhau</b>: cắt từ giữa trang 3 tới
        giữa trang 5 thì bỏ nửa dưới trang 3, cả trang 4 và nửa trên trang 5.
        <br />
        File PDF gốc không bị sửa, nên bỏ cắt lúc nào cũng được — danh sách
        các vết cắt nằm ngay dưới đây. Riêng <b>ô bài tập nằm trong vùng bị
        cắt thì bị xóa hẳn</b>, cái này không lấy lại được.
      </p>

      {draftReady && (draftPageCount > 1 || blocksInDraft > 0) && (
        <p className="mb-3 rounded-lg border border-[var(--cp-danger)] bg-[var(--cp-danger-soft)] px-3 py-2 text-xs text-[var(--cp-danger)]">
          Vùng đang chọn trải qua <b>{draftPageCount} trang</b>
          {blocksInDraft > 0 && (
            <>
              {" "}
              và có <b>{blocksInDraft} ô bài tập</b> — cắt xong là mất luôn
              những ô đó
            </>
          )}
          .
        </p>
      )}

      {notice && (
        <p className="mb-3 rounded-lg bg-[var(--cp-warn-soft)] px-3 py-2 text-xs text-[var(--cp-text)]">
          {notice}
        </p>
      )}

      {cutsHere.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[var(--cp-text-muted)]">Đã cắt:</span>
          {cutsHere.map((c) => (
            <span
              key={c.id}
              className="flex items-center gap-1.5 rounded-full bg-[var(--cp-danger-soft)] py-0.5 pl-2.5 pr-1 text-[var(--cp-danger)]"
            >
              trang {c.pageNumber} · {Math.round(c.fromPct)}–
              {Math.round(c.toPct)}%
              <button
                type="button"
                onClick={() => onRemoveCut(c.id)}
                disabled={busy}
                title="Bỏ vết cắt này, phần đã giấu hiện lại"
                className="flex h-4 w-4 items-center justify-center rounded-full hover:bg-white"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <div
        onMouseDown={(e) => e.preventDefault()}
        className="mx-auto max-w-[860px]"
      >
        <PdfPageFlow
          pdfUrl={pdfUrl}
          pageFrom={selected.pageFrom}
          pageTo={selected.pageTo}
          cutsForPage={cutsForPage}
          renderSegmentOverlay={renderCutOverlay}
        />
      </div>

    </>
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
        <span
          className={
            depth === 0
              ? "font-medium"
              : depth === 1
                ? ""
                : "text-[var(--cp-text-muted)]"
          }
        >
          {node.title}
        </span>
        {node.pageCount === 0 && (
          <span className="ml-1.5 text-[11px] text-[var(--cp-text-muted)]">
            chưa gán trang
          </span>
        )}
      </button>

      <span className="flex shrink-0 gap-0.5 opacity-0 transition group-hover:opacity-100">
        {onAddChild && (
          <IconBtn
            title={`Thêm ${DEPTH_LABEL[depth + 1] ?? "đầu mục nhỏ"}`}
            onClick={onAddChild}
          >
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
  for (const node of tree) {
    if (node.id === id) return node;
    const found = findNode(node.children, id);
    if (found) return found;
  }
  return null;
}

/**
 * Đầu mục LỚN chứa một đầu mục bất kỳ.
 *
 * Lưới chọn trang so theo đầu mục lớn: đầu mục con và đầu mục nhỏ được phép
 * dùng chung trang với cha, chỉ hai đầu mục lớn mới không được giành nhau.
 */
function findRootId(tree: TocNodeDto[], id: number): number {
  for (const root of tree) {
    if (containsId(root, id)) return root.id;
  }
  return id;
}

function containsId(node: TocNodeDto, id: number): boolean {
  if (node.id === id) return true;
  return node.children.some((c) => containsId(c, id));
}
