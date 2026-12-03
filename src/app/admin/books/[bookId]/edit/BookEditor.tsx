"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import BlockCard from "@/components/blocks/BlockCard";
import type { BlockSize } from "@/components/blocks/ResizeGrip";
import EditableHtml from "@/components/page/EditableHtml";
import PageEditor, {
  applyInline,
  applySpanStyle,
  makeExerciseNode,
  makeSpacerNode,
  makeTableNode,
  makeTextNode,
  type OverlayItem,
} from "@/components/page/PageEditor";
import {
  FONTS,
  FONT_SIZES,
  MARK_COLORS,
  MARK_THICKNESS_PX,
  MAX_MARK_THICKNESS_PX,
  MIN_MARK_THICKNESS_PX,
  fontCss,
  parsePage,
  type Align,
  type FontKey,
  type PageContent,
  type PageNode,
} from "@/lib/pageContent";
import { BLOCK_TYPE_NAMES, type BlockDto, type BlockType } from "@/lib/types";
import type { TocNode } from "@/lib/toc";

export interface BookInfo {
  title: string;
  lessonCount: number | null;
  /** Ngày thêm, dạng yyyy-mm-dd */
  createdAt: string;
}

interface Props {
  bookId: number;
  initialInfo: BookInfo;
  initialTree: TocNode[];
  initialEntryId: number | null;
}

/** Tám dạng bài tập, cộng hai loại nội dung thuần: âm thanh và ảnh. */
const BLOCK_TYPES: BlockType[] = [1, 2, 3, 4, 5, 6, 7, 8];
const MEDIA_TYPES: BlockType[] = [9, 10];

/**
 * Màn hình soạn giáo trình.
 *
 * Ba cột: mục lục bên trái, trang soạn ở giữa, công cụ bên phải.
 *
 * MỖI ĐẦU MỤC LÀ MỘT TRANG RIÊNG. Đổi đầu mục là nạp trang khác, và trang
 * đang soạn dở được lưu trước khi chuyển — nếu không, chỉ cần bấm nhầm một
 * đầu mục là mất công cả buổi.
 */
export default function BookEditor({
  bookId,
  initialInfo,
  initialTree,
  initialEntryId,
}: Props) {
  const router = useRouter();
  const [info, setInfo] = useState<BookInfo>(initialInfo);
  const [infoSaving, setInfoSaving] = useState(false);
  const [infoSaved, setInfoSaved] = useState(false);
  const [tree, setTree] = useState<TocNode[]>(initialTree);
  const [entryId, setEntryId] = useState<number | null>(initialEntryId);

  const [content, setContent] = useState<PageContent>({ nodes: [] });
  const [canvasHeight, setCanvasHeight] = useState(900);
  const [blocks, setBlocks] = useState<BlockDto[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Ô bài tập đang chọn — tách riêng vì ô kiểu ĐÈ không nằm trong danh sách
  // khối của trang, chọn nó bằng selectedId là không được.
  const [selectedBlockId, setSelectedBlockId] = useState<number | null>(null);
  const [marking, setMarking] = useState(false);
  const [markColor, setMarkColor] = useState<string>(MARK_COLORS[0].value);
  const [markThickness, setMarkThickness] = useState(MARK_THICKNESS_PX);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const stateRef = useRef({ entryId, content, canvasHeight });
  stateRef.current = { entryId, content, canvasHeight };

  // ───────── Nạp một đầu mục ─────────

  const loadEntry = useCallback(async (id: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/toc/${id}/page`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Không mở được đầu mục");
        return;
      }
      setContent(parsePage(data.contentJson));
      setCanvasHeight(data.canvasHeight ?? 900);
      setBlocks(data.blocks ?? []);
      setSelectedId(null);
      setSelectedBlockId(null);
      setDirty(false);
    } catch {
      setError("Mất kết nối tới máy chủ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (entryId != null) loadEntry(entryId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryId]);

  // ───────── Lưu trang ─────────

  const savePage = useCallback(async (): Promise<boolean> => {
    const s = stateRef.current;
    if (s.entryId == null) return true;

    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/toc/${s.entryId}/content`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: s.content,
          canvasHeight: s.canvasHeight,
        }),
      });
      const text = await res.text();
      let data: { error?: string } = {};
      try {
        data = JSON.parse(text);
      } catch {
        /* máy chủ trả về HTML lỗi */
      }
      if (!res.ok) {
        setError(data.error ?? `Lưu thất bại (mã ${res.status})`);
        return false;
      }
      setDirty(false);
      setMessage("Đã lưu");
      window.setTimeout(() => setMessage(null), 2000);
      return true;
    } catch {
      setError("Mất kết nối khi lưu");
      return false;
    } finally {
      setSaving(false);
    }
  }, []);

  // Ctrl+S
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        savePage();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [savePage]);

  // Nhắc trước khi đóng tab
  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (dirtyRef.current) e.preventDefault();
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  async function switchEntry(id: number) {
    if (id === entryId) return;
    if (dirtyRef.current) {
      const ok = await savePage();
      if (!ok) return;
    }
    setEntryId(id);
  }

  // ───────── Sửa nội dung ─────────

  const change = useCallback((next: PageContent) => {
    setContent(next);
    setDirty(true);
  }, []);

  const addNode = useCallback(
    (node: PageNode) => {
      setContent((prev) => {
        const i = prev.nodes.findIndex((n) => n.id === selectedId);
        const at = i < 0 ? prev.nodes.length : i + 1;
        const nodes = [...prev.nodes];
        nodes.splice(at, 0, node);
        return { ...prev, nodes };
      });
      setSelectedId(node.id);
      setDirty(true);
    },
    [selectedId],
  );

  const selected = useMemo(
    () => content.nodes.find((n) => n.id === selectedId) ?? null,
    [content.nodes, selectedId],
  );

  const patchSelected = useCallback(
    (patch: Partial<PageNode>) => {
      if (!selectedId) return;
      setContent((prev) => ({
        // ...prev để giữ nguyên các vệt màu; chỉ thay danh sách khối
        ...prev,
        nodes: prev.nodes.map((n) =>
          n.id === selectedId ? ({ ...n, ...patch } as PageNode) : n,
        ),
      }));
      setDirty(true);
    },
    [selectedId],
  );

  // ───────── Ô bài tập ─────────

  async function addExercise(type: BlockType, placement: "chen" | "de") {
    if (entryId == null) return;
    setError(null);

    const res = await fetch("/api/blocks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tocEntryId: entryId,
        blockType: type,
        placement,
        // Ô đè mới không được rơi đúng chỗ ô đè cũ: hai ô chồng khít nhau
        // thì nhìn như chỉ có một ô, và bây giờ luật cấm chồng còn khoá luôn
        // cả cú kéo đầu tiên. Xếp so le xuống dưới cho mỗi ô một chỗ.
        ...(placement === "de"
          ? {
              posXPct: 10,
              posYPx: 80 + overlays.length * 200,
              widthPct: 60,
            }
          : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error ?? "Không thêm được ô bài tập");
      return;
    }

    // Nạp lại danh sách ô để có bản đầy đủ kèm đáp án rỗng
    const fresh = await fetch(`/api/toc/${entryId}/blocks`, {
      cache: "no-store",
    });
    if (fresh.ok) setBlocks((await fresh.json()).blocks ?? []);

    if (placement === "chen") addNode(makeExerciseNode(data.blockId));
    else setDirty(true);
  }

  const getBlockSize = useCallback(
    (blockId: number): BlockSize => {
      const b = blockById.get(blockId);
      return {
        widthPct: b?.widthPct ?? 100,
        heightPx: b?.heightPx ?? null,
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [blocks],
  );

  const getBlockStyle = useCallback(
    (blockId: number) => {
      const b = blockById.get(blockId);
      return {
        fontKey: b?.fontKey ?? null,
        fontSize: b?.fontSize ?? null,
        textColor: b?.textColor ?? null,
        textAlign: b?.textAlign ?? null,
        textFlags: b?.textFlags ?? null,
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [blocks],
  );

  /** Đổi phông, cỡ chữ hoặc màu cho TOÀN BỘ một ô bài tập. */
  const styleBlock = useCallback(
    async (
      blockId: number,
      patch: {
        fontKey?: string | null;
        fontSize?: number | null;
        textColor?: string | null;
        textAlign?: string | null;
        textFlags?: string | null;
      },
    ) => {
      setBlocks((prev) =>
        prev.map((b) => (b.id === blockId ? { ...b, ...patch } : b)),
      );
      await fetch(`/api/blocks/${blockId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
    },
    [],
  );

  /**
   * Kéo giãn một ô bài tập.
   *
   * Trong lúc kéo chỉ vẽ lại tại chỗ; thả tay mới ghi xuống máy chủ. Ghi theo
   * từng điểm ảnh chuột đi qua thì một cú kéo sinh ra hàng trăm lượt lưu.
   */
  const resizeBlock = useCallback(
    async (blockId: number, size: BlockSize, final: boolean) => {
      setBlocks((prev) =>
        prev.map((b) =>
          b.id === blockId
            ? { ...b, widthPct: size.widthPct, heightPx: size.heightPx }
            : b,
        ),
      );
      if (!final) return;

      await fetch(`/api/blocks/${blockId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          widthPct: size.widthPct,
          heightPx: size.heightPx,
        }),
      });
    },
    [],
  );

  async function moveOverlay(blockId: number, xPct: number, yPx: number) {
    setBlocks((prev) =>
      prev.map((b) => (b.id === blockId ? { ...b, posXPct: xPct, posYPx: yPx } : b)),
    );
    await fetch(`/api/blocks/${blockId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ posXPct: xPct, posYPx: yPx }),
    });
  }

  function onBlockDeleted(blockId: number) {
    setBlocks((prev) => prev.filter((b) => b.id !== blockId));
    setContent((prev) => ({
      ...prev,
      nodes: prev.nodes.filter(
        (n) => !(n.kind === "exercise" && n.blockId === blockId),
      ),
    }));
    setDirty(true);
  }

  const blockById = useMemo(
    () => new Map(blocks.map((b) => [b.id, b])),
    [blocks],
  );

  const overlays: OverlayItem[] = blocks
    .filter((b) => b.placement === "de")
    .map((b) => ({
      blockId: b.id,
      xPct: b.posXPct ?? 10,
      yPx: b.posYPx ?? 80,
      widthPct: b.widthPct ?? 60,
      heightPx: b.heightPx,
    }));

  const renderBlock = (blockId: number) => {
    const b = blockById.get(blockId);
    if (!b) {
      return (
        <div className="rounded-md border border-dashed border-[var(--cp-danger)] px-3 py-2 text-xs text-[var(--cp-danger)]">
          Ô bài tập này không còn tồn tại. Xóa khối để dọn đi.
        </div>
      );
    }
    return (
      <BlockCard
        bookId={bookId}
        block={b}
        onDeleted={onBlockDeleted}
        onSaved={(nb) =>
          setBlocks((prev) => prev.map((x) => (x.id === nb.id ? nb : x)))
        }
      />
    );
  };

  /**
   * Lưu nốt rồi rời màn hình soạn.
   *
   * Lưu cả trang đang mở lẫn thông tin sách, và CHỈ RỜI ĐI KHI LƯU XONG —
   * lưu hỏng mà vẫn thoát thì mất công cả buổi mà không ai kịp thấy báo lỗi.
   */
  async function finishAndLeave() {
    const ok = await savePage();
    if (!ok) return;
    await saveInfo();
    router.push(`/admin/books/${bookId}`);
  }

  // ───────── Thông tin sách ─────────

  async function saveInfo() {
    setInfoSaving(true);
    setInfoSaved(false);
    try {
      const res = await fetch(`/api/books/${bookId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: info.title.trim() || "Giáo trình mới",
          lessonCount: info.lessonCount,
          createdAt: info.createdAt || null,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error ?? "Không lưu được thông tin sách");
        return;
      }
      setInfoSaved(true);
      window.setTimeout(() => setInfoSaved(false), 2000);
    } finally {
      setInfoSaving(false);
    }
  }

  /** Tải một tấm ảnh lên, trả về mã ảnh. Dùng khi dán ảnh vào đoạn văn. */
  const uploadImage = useCallback(
    async (file: File): Promise<number | null> => {
      setError(null);
      const form = new FormData();
      form.set("file", file);
      form.set("kind", "image");
      const res = await fetch(`/api/books/${bookId}/assets`, {
        method: "POST",
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Tải ảnh lên thất bại");
        return null;
      }
      return data.assetId as number;
    },
    [bookId],
  );

  // ───────── Mục lục ─────────

  async function refreshTree() {
    const res = await fetch(`/api/books/${bookId}/toc-tree`, {
      cache: "no-store",
    });
    if (res.ok) setTree((await res.json()).tree ?? []);
  }

  async function addEntry(parentId: number | null) {
    const title = window.prompt("Tên đầu mục mới:");
    if (!title?.trim()) return;

    const res = await fetch(`/api/books/${bookId}/toc`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: title.trim(), parentId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error ?? "Không thêm được đầu mục");
      return;
    }
    await refreshTree();
    if (data.entryId) switchEntry(data.entryId);
  }

  async function renameEntry(id: number, current: string) {
    const title = window.prompt("Tên mới:", current);
    if (!title?.trim() || title === current) return;
    await fetch(`/api/toc/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: title.trim() }),
    });
    refreshTree();
  }

  async function removeEntry(id: number, title: string) {
    if (
      !window.confirm(
        `Xóa đầu mục "${title}"? Toàn bộ nội dung đã soạn và ô bài tập trong đó sẽ mất, kể cả các đầu mục con.`,
      )
    )
      return;
    await fetch(`/api/toc/${id}`, { method: "DELETE" });
    if (entryId === id) setEntryId(null);
    refreshTree();
  }

  return (
    <div className="flex min-h-0 flex-1">
      {/* ───────── Cột trái: mục lục ───────── */}
      <aside className="cp-scroll cp-panel w-[250px] shrink-0 overflow-y-auto border-r border-[var(--cp-border)] p-3">
        <div className="mb-2 flex items-center gap-2">
          <h2 className="text-sm font-semibold">Mục lục</h2>
          <button
            type="button"
            onClick={() => addEntry(null)}
            title="Thêm đầu mục lớn"
            className="ml-auto rounded border border-[var(--cp-border-strong)] px-1.5 text-sm"
          >
            +
          </button>
        </div>

        {tree.length === 0 ? (
          <p className="py-4 text-xs text-[var(--cp-text-muted)]">
            Chưa có đầu mục nào. Bấm dấu + để thêm.
          </p>
        ) : (
          <ul className="text-sm">
            {tree.map((n) => (
              <TocRow
                key={n.id}
                node={n}
                depth={0}
                currentId={entryId}
                onOpen={switchEntry}
                onAddChild={addEntry}
                onRename={renameEntry}
                onRemove={removeEntry}
              />
            ))}
          </ul>
        )}
      </aside>

      {/* ───────── Cột giữa: trang soạn ───────── */}
      <section className="cp-scroll min-w-0 flex-1 overflow-y-auto bg-[var(--cp-bg)] px-4 py-6">
        {entryId == null ? (
          <p className="py-20 text-center text-sm text-[var(--cp-text-muted)]">
            Chọn một đầu mục ở cột trái để bắt đầu soạn.
          </p>
        ) : loading ? (
          <p className="py-20 text-center text-sm text-[var(--cp-text-muted)]">
            Đang mở…
          </p>
        ) : (
          <PageEditor
            entryId={entryId}
            content={content}
            onChange={change}
            canvasHeight={canvasHeight}
            onCanvasHeight={(px) => {
              setCanvasHeight(px);
              setDirty(true);
            }}
            overlays={overlays}
            onMoveOverlay={moveOverlay}
            renderOverlay={renderBlock}
            renderInlineExercise={renderBlock}
            getBlockSize={getBlockSize}
            getBlockStyle={getBlockStyle}
            onResizeBlock={resizeBlock}
            uploadImage={uploadImage}
            marking={marking}
            markColor={markColor}
            markThickness={markThickness}
            selectedId={selectedId}
            onSelect={(id) => {
              setSelectedId(id);
              // Chọn một khối KHÔNG phải ô bài tập thì bỏ chọn ô bài tập cũ,
              // nếu không thanh "Chữ trong ô bài tập" cứ nằm lại và áp nhầm
              // vào một ô đang không được chọn.
              const n = content.nodes.find((x) => x.id === id);
              if (!n || n.kind !== "exercise") setSelectedBlockId(null);
            }}
            selectedBlockId={selectedBlockId}
            onSelectBlock={setSelectedBlockId}
          />
        )}
      </section>

      {/* ───────── Cột phải: công cụ ───────── */}
      <aside className="cp-scroll cp-panel w-[280px] shrink-0 overflow-y-auto border-l border-[var(--cp-border)] p-3">
        {/* ───────── Thông tin sách ───────── */}
        <Group title="Thông tin sách">
          <label className="mb-1 block text-[11px]">Tên giáo trình</label>
          <input
            value={info.title}
            onChange={(e) => setInfo({ ...info, title: e.target.value })}
            onBlur={saveInfo}
            placeholder="Giáo trình mới"
            className="cp-input mb-2 w-full text-xs"
          />

          <div className="mb-2 grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px]">Số bài</label>
              <input
                type="number"
                min={0}
                value={info.lessonCount ?? ""}
                onChange={(e) =>
                  setInfo({
                    ...info,
                    lessonCount:
                      e.target.value === "" ? null : Number(e.target.value),
                  })
                }
                onBlur={saveInfo}
                className="cp-input w-full text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px]">Ngày thêm</label>
              <input
                type="date"
                value={info.createdAt}
                onChange={(e) =>
                  setInfo({ ...info, createdAt: e.target.value })
                }
                onBlur={saveInfo}
                className="cp-input w-full text-xs"
              />
            </div>
          </div>

          <p className="text-[11px] text-[var(--cp-text-muted)]">
            {infoSaving
              ? "đang lưu…"
              : infoSaved
                ? "đã lưu thông tin sách"
                : "tự lưu khi rời khỏi ô"}
          </p>
        </Group>

        <button
          type="button"
          onClick={savePage}
          disabled={saving || entryId == null}
          className="cp-btn cp-btn-primary mb-1 w-full text-sm"
        >
          {saving ? "Đang lưu…" : dirty ? "Lưu trang •" : "Lưu trang"}
        </button>
        <p className="mb-3 text-center text-[11px] text-[var(--cp-text-muted)]">
          Ctrl + S cũng lưu
        </p>

        {error && (
          <div className="mb-3 rounded-md bg-[var(--cp-danger-soft)] px-2.5 py-2 text-xs text-[var(--cp-danger)]">
            {error}
          </div>
        )}
        {message && (
          <div className="mb-3 rounded-md bg-[var(--cp-success-soft)] px-2.5 py-2 text-xs text-[var(--cp-success)]">
            {message}
          </div>
        )}

        <Group title="Thêm vào trang">
          <div className="grid grid-cols-3 gap-1.5">
            <Tool onClick={() => addNode(makeTextNode())}>Đoạn văn</Tool>
            <Tool onClick={() => addNode(makeTableNode(3, 3))}>Bảng</Tool>
            <Tool onClick={() => addNode(makeSpacerNode())}>Khoảng trắng</Tool>
          </div>
        </Group>

        <Group title="Bôi màu lên trang">
          <button
            type="button"
            onClick={() => setMarking((v) => !v)}
            className={
              marking
                ? "cp-btn cp-btn-primary w-full text-xs"
                : "cp-btn cp-btn-ghost w-full text-xs"
            }
          >
            {marking ? "Đang bôi — bấm để dừng" : "Bôi màu"}
          </button>

          <div className="mt-2 flex flex-wrap gap-1.5">
            {MARK_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                title={c.label}
                onClick={() => setMarkColor(c.value)}
                style={{ background: c.value }}
                className={[
                  "h-6 w-6 rounded-full border-2 transition",
                  markColor === c.value
                    ? "scale-110 border-[var(--cp-text)]"
                    : "border-white",
                ].join(" ")}
              />
            ))}
          </div>

          <label className="mb-1 mt-3 block text-[11px]">
            Độ dày dải màu: {markThickness}px
          </label>
          <input
            type="range"
            min={MIN_MARK_THICKNESS_PX}
            max={MAX_MARK_THICKNESS_PX}
            step={2}
            value={markThickness}
            onChange={(e) => setMarkThickness(Number(e.target.value))}
            className="cp-range w-full"
          />

          <p className="mt-1.5 text-[10px] leading-relaxed text-[var(--cp-text-muted)]">
            Bôi bao nhiêu vệt cũng được, bấm lại nút trên để dừng. Vệt nằm dưới
            chữ nên chữ vẫn đọc được, và hai vệt chồng nhau không đậm thêm. Rê
            chuột lên một vệt để hiện nút xóa và tay nắm đổi độ dày.
          </p>
        </Group>

        {/* ───────── Định dạng khối đang chọn ───────── */}
        {selected && (selected.kind === "text" || selected.kind === "table") && (
          <Group title="Định dạng">
            <div className="mb-2 flex gap-1">
              <Fmt onClick={() => applyInline("bold")} label="B" bold />
              <Fmt onClick={() => applyInline("italic")} label="I" italic />
              <Fmt onClick={() => applyInline("underline")} label="U" underline />
              <Fmt
                onClick={() => applyInline("strikeThrough")}
                label="S"
                strike
              />
              <input
                type="color"
                title="Màu chữ"
                onMouseDown={(e) => e.stopPropagation()}
                onChange={(e) => applyInline("foreColor", e.target.value)}
                className="h-7 w-9 cursor-pointer rounded border border-[var(--cp-border-strong)] bg-white"
              />
            </div>

            <p className="mb-2 rounded-md bg-[#faf3e3] px-2 py-1 text-[10px] leading-relaxed text-[var(--cp-text-muted)]">
              Bôi đen một đoạn rồi đổi phông, cỡ chữ hay màu thì chỉ đoạn đó
              đổi. Không bôi gì thì đổi cả khối.
            </p>

            <label className="mb-1 block text-[11px]">Phông chữ</label>
            <select
              value={selected.font}
              onChange={(e) => {
                const key = e.target.value as FontKey;
                // Đang bôi đen thì chỉ đổi đúng phần đó; không bôi gì thì đổi
                // cả khối. Người dùng không phải học hai nút cho một việc.
                if (applySpanStyle(`font-family: ${fontCss(key)}`)) return;
                patchSelected({ font: key } as Partial<PageNode>);
              }}
              className="cp-input mb-2 w-full text-xs"
            >
              {FONTS.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>

            <label className="mb-1 block text-[11px]">Cỡ chữ</label>
            <select
              value={selected.size}
              onChange={(e) => {
                const px = Number(e.target.value);
                if (applySpanStyle(`font-size: ${px}px`)) return;
                patchSelected({ size: px } as Partial<PageNode>);
              }}
              className="cp-input mb-2 w-full text-xs"
            >
              {FONT_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s}px
                </option>
              ))}
            </select>

            {selected.kind === "text" && (
              <>
                <label className="mb-1 block text-[11px]">Căn lề</label>
                <div className="mb-2 grid grid-cols-4 gap-1">
                  {(["left", "center", "right", "justify"] as Align[]).map((a) => (
                    <button
                      key={a}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => patchSelected({ align: a } as Partial<PageNode>)}
                      className={[
                        "rounded border py-1 text-[11px]",
                        selected.align === a
                          ? "border-[var(--cp-primary)] bg-[var(--cp-primary-soft)] text-[var(--cp-primary)]"
                          : "border-[var(--cp-border-strong)]",
                      ].join(" ")}
                    >
                      {a === "left"
                        ? "Trái"
                        : a === "center"
                          ? "Giữa"
                          : a === "right"
                            ? "Phải"
                            : "Đều"}
                    </button>
                  ))}
                </div>
              </>
            )}

            {selected.kind === "text" && (
              <>
                <label className="mb-1 block text-[11px]">Màu nền khối</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={selected.bg ?? "#fdf6e6"}
                    onChange={(e) =>
                      patchSelected({ bg: e.target.value } as Partial<PageNode>)
                    }
                    className="h-7 w-10 cursor-pointer rounded border border-[var(--cp-border-strong)] bg-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      patchSelected({ bg: undefined } as Partial<PageNode>)
                    }
                    className="text-[11px] text-[var(--cp-text-muted)] underline-offset-2 hover:text-[var(--cp-primary)] hover:underline"
                  >
                    bỏ nền
                  </button>
                </div>
              </>
            )}

            {selected.kind === "table" && (
              <TableTools node={selected} onPatch={patchSelected} />
            )}

            {/* Kích thước khối: kéo thẳng mép khối trên trang là chính, hai
                nút này chỉ để quay về mặc định khi lỡ tay kéo hỏng. */}
            <label className="mb-1 mt-3 block text-[11px]">
              Kích thước khối
            </label>
            <div className="grid grid-cols-2 gap-1">
              <Tool
                onClick={() =>
                  patchSelected({
                    widthPct: 100,
                    offsetPct: 0,
                  } as Partial<PageNode>)
                }
              >
                Kín trang
              </Tool>
              <Tool
                onClick={() =>
                  patchSelected({ heightPx: null } as Partial<PageNode>)
                }
              >
                Cao tự động
              </Tool>
            </div>
            <p className="mt-1 text-[10px] leading-snug text-[var(--cp-text-muted)]">
              Kéo mép phải / mép dưới / góc của khối để đổi kích thước, kéo nút
              ↔ ở giữa mép trên để đẩy khối sang trái phải.
            </p>
          </Group>
        )}

        {selected && selected.kind === "image" && (
          <Group title="Ảnh">
            <label className="mb-1 block text-[11px]">
              Bề rộng: {selected.widthPct}%
            </label>
            <input
              type="range"
              min={10}
              max={100}
              value={selected.widthPct}
              onChange={(e) =>
                patchSelected({
                  widthPct: Number(e.target.value),
                } as Partial<PageNode>)
              }
              className="cp-range mb-2 w-full"
            />
            <div className="grid grid-cols-3 gap-1">
              {(["left", "center", "right"] as Align[]).map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => patchSelected({ align: a } as Partial<PageNode>)}
                  className={[
                    "rounded border py-1 text-[11px]",
                    selected.align === a
                      ? "border-[var(--cp-primary)] bg-[var(--cp-primary-soft)] text-[var(--cp-primary)]"
                      : "border-[var(--cp-border-strong)]",
                  ].join(" ")}
                >
                  {a === "left" ? "Trái" : a === "center" ? "Giữa" : "Phải"}
                </button>
              ))}
            </div>
          </Group>
        )}

        {selectedBlockId != null && (
          <ExerciseStyleGroup
            block={blockById.get(selectedBlockId)}
            onChange={(patch) => styleBlock(selectedBlockId, patch)}
          />
        )}

        {selected && selected.kind === "spacer" && (
          <Group title="Khoảng trắng">
            <label className="mb-1 block text-[11px]">
              Cao: {selected.heightPx}px
            </label>
            <input
              type="range"
              min={8}
              max={400}
              step={4}
              value={selected.heightPx}
              onChange={(e) =>
                patchSelected({
                  heightPx: Number(e.target.value),
                } as Partial<PageNode>)
              }
              className="cp-range w-full"
            />
          </Group>
        )}

        {/* ───────── Ô bài tập ───────── */}
        <Group title="Thêm ô bài tập / ảnh / âm thanh">
          <p className="mb-2 text-[11px] leading-relaxed text-[var(--cp-text-muted)]">
            <b>Chèn</b> — ô nằm giữa nội dung, gõ thêm chữ ở trên thì nó tự
            đẩy xuống.
            <br />
            <b>Đè</b> — ô nổi lên trên trang, kéo thả tự do.
          </p>

          <div className="mb-2 flex flex-col gap-1 border-b border-[var(--cp-border)] pb-2">
            {MEDIA_TYPES.map((t) => (
              <div key={t} className="flex items-center gap-1">
                <span className="min-w-0 flex-1 truncate text-[11px] font-medium">
                  {t === 9 ? "Đoạn âm thanh" : "Ảnh"}
                </span>
                <button
                  type="button"
                  onClick={() => addExercise(t, "chen")}
                  disabled={entryId == null}
                  className="rounded border border-[var(--cp-border-strong)] px-1.5 py-0.5 text-[11px] hover:border-[var(--cp-primary)]"
                >
                  chèn
                </button>
                <button
                  type="button"
                  onClick={() => addExercise(t, "de")}
                  disabled={entryId == null}
                  className="rounded border border-[var(--cp-border-strong)] px-1.5 py-0.5 text-[11px] hover:border-[var(--cp-primary)]"
                >
                  đè
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-1">
            {BLOCK_TYPES.map((t) => (
              <div key={t} className="flex items-center gap-1">
                <span className="min-w-0 flex-1 truncate text-[11px]">
                  {t}. {BLOCK_TYPE_NAMES[t]}
                </span>
                <button
                  type="button"
                  onClick={() => addExercise(t, "chen")}
                  disabled={entryId == null}
                  className="rounded border border-[var(--cp-border-strong)] px-1.5 py-0.5 text-[11px] hover:border-[var(--cp-primary)]"
                >
                  chèn
                </button>
                <button
                  type="button"
                  onClick={() => addExercise(t, "de")}
                  disabled={entryId == null}
                  className="rounded border border-[var(--cp-border-strong)] px-1.5 py-0.5 text-[11px] hover:border-[var(--cp-primary)]"
                >
                  đè
                </button>
              </div>
            ))}
          </div>
        </Group>

        <Group title="Khác">
          <button
            type="button"
            onClick={finishAndLeave}
            disabled={saving}
            className="cp-btn cp-btn-ghost w-full text-xs"
          >
            {saving ? "Đang lưu…" : "Lưu giáo trình và thoát"}
          </button>
        </Group>
      </aside>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────

function TableTools({
  node,
  onPatch,
}: {
  node: { rows: string[][]; headerRow: boolean };
  onPatch: (patch: Partial<PageNode>) => void;
}) {
  const cols = node.rows[0]?.length ?? 0;

  return (
    <div className="mt-2 border-t border-[var(--cp-border)] pt-2">
      <label className="mb-1 flex items-center gap-2 text-[11px]">
        <input
          type="checkbox"
          checked={node.headerRow}
          onChange={(e) =>
            onPatch({ headerRow: e.target.checked } as Partial<PageNode>)
          }
        />
        Hàng đầu là tiêu đề
      </label>

      {/* Gõ thẳng số hàng số cột. Bấm cộng trừ từng cái một để dựng bảng
          10×6 là hai chục lần bấm. */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-[11px]">Số hàng</label>
          <input
            type="number"
            min={1}
            max={200}
            value={node.rows.length}
            onChange={(e) => onPatch(resize(node, Number(e.target.value), cols))}
            className="cp-input w-full text-xs"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px]">Số cột</label>
          <input
            type="number"
            min={1}
            max={12}
            value={cols}
            onChange={(e) =>
              onPatch(resize(node, node.rows.length, Number(e.target.value)))
            }
            className="cp-input w-full text-xs"
          />
        </div>
      </div>
    </div>
  );
}

/**
 * Đổi số hàng số cột của bảng mà GIỮ NGUYÊN chữ đã gõ.
 *
 * Thu nhỏ bảng thì phần bị cắt mất luôn — đúng như người dùng vừa yêu cầu,
 * nhưng vì vậy không tự ý làm gì khác ngoài đúng con số họ gõ.
 */
function resize(
  node: { rows: string[][] },
  rows: number,
  cols: number,
): Partial<PageNode> {
  const r = Math.max(1, Math.min(200, rows || 1));
  const c = Math.max(1, Math.min(12, cols || 1));

  const next = Array.from({ length: r }, (_, i) =>
    Array.from({ length: c }, (_, j) => node.rows[i]?.[j] ?? ""),
  );

  return { rows: next } as Partial<PageNode>;
}

/**
 * Định dạng chữ cho CẢ MỘT Ô BÀI TẬP.
 *
 * Không bôi lẻ từng chữ được, vì các ô nhập bên trong ô bài tập là ô nhập
 * trơn — trình duyệt không cho nửa dòng một kiểu chữ. Áp cho cả ô đã đủ dùng
 * cho việc thường gặp nhất: cho ô này chữ Hán to hơn.
 */
function ExerciseStyleGroup({
  block,
  onChange,
}: {
  block: BlockDto | undefined;
  onChange: (patch: {
    fontKey?: string | null;
    fontSize?: number | null;
    textColor?: string | null;
    textAlign?: string | null;
    textFlags?: string | null;
  }) => void;
}) {
  if (!block) return null;

  const flags = new Set((block.textFlags ?? "").split(",").filter(Boolean));
  const toggleFlag = (f: string) => {
    const next = new Set(flags);
    if (next.has(f)) next.delete(f);
    else next.add(f);
    onChange({ textFlags: next.size > 0 ? [...next].join(",") : null });
  };

  const FLAGS: Array<{ key: string; label: string; css: string }> = [
    { key: "b", label: "B", css: "font-bold" },
    { key: "i", label: "I", css: "italic" },
    { key: "u", label: "U", css: "underline" },
    { key: "s", label: "S", css: "line-through" },
  ];

  return (
    <Group title="Chữ trong ô bài tập">
      <div className="mb-2 flex gap-1">
        {FLAGS.map((f) => (
          <button
            key={f.key}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => toggleFlag(f.key)}
            className={[
              "h-7 w-8 rounded border text-xs",
              f.css,
              flags.has(f.key)
                ? "border-[var(--cp-primary)] bg-[var(--cp-primary-soft)] text-[var(--cp-primary)]"
                : "border-[var(--cp-border-strong)]",
            ].join(" ")}
          >
            {f.label}
          </button>
        ))}
      </div>

      <label className="mb-1 block text-[11px]">Phông chữ</label>
      <select
        value={block.fontKey ?? ""}
        onChange={(e) =>
          onChange({ fontKey: e.target.value === "" ? null : e.target.value })
        }
        className="cp-input mb-2 w-full text-xs"
      >
        <option value="">Theo mặc định</option>
        {FONTS.map((f) => (
          <option key={f.key} value={f.key}>
            {f.label}
          </option>
        ))}
      </select>

      <label className="mb-1 block text-[11px]">Cỡ chữ</label>
      <select
        value={block.fontSize ?? ""}
        onChange={(e) =>
          onChange({
            fontSize: e.target.value === "" ? null : Number(e.target.value),
          })
        }
        className="cp-input mb-2 w-full text-xs"
      >
        <option value="">Theo mặc định</option>
        {FONT_SIZES.map((s) => (
          <option key={s} value={s}>
            {s}px
          </option>
        ))}
      </select>

      <label className="mb-1 block text-[11px]">Màu chữ</label>
      <div className="mb-2 flex items-center gap-2">
        <input
          type="color"
          value={block.textColor ?? "#3a2e1c"}
          onChange={(e) => onChange({ textColor: e.target.value })}
          className="h-7 w-10 cursor-pointer rounded border border-[var(--cp-border-strong)] bg-white"
        />
        <button
          type="button"
          onClick={() => onChange({ textColor: null })}
          className="text-[11px] text-[var(--cp-text-muted)] underline-offset-2 hover:text-[var(--cp-primary)] hover:underline"
        >
          bỏ màu riêng
        </button>
      </div>

      <label className="mb-1 block text-[11px]">Căn lề chữ nhập vào</label>
      <div className="grid grid-cols-3 gap-1">
        {(
          [
            ["left", "Trái"],
            ["center", "Giữa"],
            ["right", "Phải"],
          ] as const
        ).map(([value, label]) => {
          const on = block.textAlign === value;
          return (
            <button
              key={value}
              type="button"
              // Bấm lại đúng nút đang bật = bỏ căn lề riêng, trả về mặc định
              onClick={() => onChange({ textAlign: on ? null : value })}
              className={[
                "rounded border py-1 text-[11px]",
                on
                  ? "border-[var(--cp-primary)] bg-[var(--cp-primary-soft)] text-[var(--cp-primary)]"
                  : "border-[var(--cp-border-strong)]",
              ].join(" ")}
            >
              {label}
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-[10px] leading-relaxed text-[var(--cp-text-muted)]">
        Áp cho mọi ô gõ chữ trong ô bài tập này — cả lúc bạn nhập đề bài lẫn
        lúc học viên làm bài — chứ không đổi nhãn hay nút bấm của ô. Cả ô một
        kiểu chứ không bôi lẻ từng chữ: ô nhập của trình duyệt không cho nửa
        dòng một kiểu chữ.
      </p>
    </Group>
  );
}

function TocRow({
  node,
  depth,
  currentId,
  onOpen,
  onAddChild,
  onRename,
  onRemove,
}: {
  node: TocNode;
  depth: number;
  currentId: number | null;
  onOpen: (id: number) => void;
  onAddChild: (parentId: number) => void;
  onRename: (id: number, title: string) => void;
  onRemove: (id: number, title: string) => void;
}) {
  return (
    <li>
      <div
        className={[
          "group/toc flex items-center gap-1 rounded-md py-1 pr-1 transition",
          currentId === node.id
            ? "bg-[var(--cp-primary-soft)] text-[var(--cp-primary)]"
            : "hover:bg-[#faf3e3]",
        ].join(" ")}
        style={{ paddingLeft: 6 + depth * 14 }}
      >
        <button
          type="button"
          onClick={() => onOpen(node.id)}
          className="min-w-0 flex-1 truncate text-left"
          title={node.hasContent ? undefined : "Trang còn trắng"}
        >
          <span className={node.hasContent ? "" : "text-[#c9b791]"}>
            {node.title}
          </span>
        </button>

        <span className="flex shrink-0 gap-0.5 opacity-0 transition group-hover/toc:opacity-100">
          {depth < 2 && (
            <MiniIcon label="+" title="Thêm đầu mục con" onClick={() => onAddChild(node.id)} />
          )}
          <MiniIcon label="✎" title="Đổi tên" onClick={() => onRename(node.id, node.title)} />
          <MiniIcon label="×" title="Xóa" onClick={() => onRemove(node.id, node.title)} />
        </span>
      </div>

      {node.children.length > 0 && (
        <ul>
          {node.children.map((c) => (
            <TocRow
              key={c.id}
              node={c}
              depth={depth + 1}
              currentId={currentId}
              onOpen={onOpen}
              onAddChild={onAddChild}
              onRename={onRename}
              onRemove={onRemove}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function MiniIcon({
  label,
  title,
  onClick,
}: {
  label: string;
  title: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className="flex h-4 w-4 items-center justify-center rounded border border-[var(--cp-border-strong)] bg-white text-[10px]"
    >
      {label}
    </button>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-4">
      <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--cp-text-muted)]">
        {title}
      </h3>
      {children}
    </section>
  );
}

function Tool({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="rounded border border-[var(--cp-border-strong)] px-2 py-1 text-[11px] transition hover:border-[var(--cp-primary)] hover:text-[var(--cp-primary)]"
    >
      {children}
    </button>
  );
}

function Fmt({
  onClick,
  label,
  bold,
  italic,
  underline,
  strike,
}: {
  onClick: () => void;
  label: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
}) {
  return (
    <button
      type="button"
      // Giữ nguyên vùng chữ đang bôi đen: bấm nút mà không chặn thì trình
      // duyệt lấy mất con trỏ, và lệnh định dạng không còn gì để áp vào.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={[
        "h-7 w-7 rounded border border-[var(--cp-border-strong)] bg-white text-xs hover:border-[var(--cp-primary)]",
        bold ? "font-bold" : "",
        italic ? "italic" : "",
        underline ? "underline" : "",
        strike ? "line-through" : "",
      ].join(" ")}
    >
      {label}
    </button>
  );
}

export { EditableHtml };
