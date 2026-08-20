"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import BlockView from "@/components/blocks/BlockView";
import PdfPageFlow, { type SplitItem } from "@/components/pdf/PdfPageFlow";
import { snapOutOfCuts } from "@/components/pdf/cutRanges";
import { BLOCK_TYPE_NAMES, type BlockDto, type BlockType } from "@/lib/types";

interface NodeDto {
  id: number;
  title: string;
  pageFrom: number | null;
  pageTo: number | null;
  pageCount: number;
  children: NodeDto[];
}

interface Group {
  blockIds: number[];
  timeLimitSeconds: number | null;
  maxAttempts: number | null;
}

interface Props {
  classId: number;
  classNameText: string;
  bookId: number;
  bookTitle: string;
  pdfUrl: string;
  tree: NodeDto[];
  /** Những dải admin đã cắt bỏ khỏi trang */
  cuts: { pageNumber: number; fromPct: number; toPct: number }[];
  /** Ô bài tập của cả giáo trình, gom theo đầu mục */
  blocksByEntry: Record<number, BlockDto[]>;
  initialEntryId: number | null;
  students: { id: number; username: string }[];
  preselectedStudentIds: number[];
}

/** Loại 9 và 10 là âm thanh và ảnh — nội dung để nghe/xem, không giao được. */
function isAssignable(type: BlockType): boolean {
  return type <= 8;
}

function fmtLimit(g: Group): string {
  const time =
    g.timeLimitSeconds === null
      ? "không giới hạn giờ"
      : `${Math.round(g.timeLimitSeconds / 60)} phút`;
  const tries =
    g.maxAttempts === null ? "làm lại thoải mái" : `tối đa ${g.maxAttempts} lần`;
  return `${time} · ${tries}`;
}

/** Đầu mục cha không có trang riêng thì mở đầu mục con đầu tiên. */
function findNode(tree: NodeDto[], id: number): NodeDto | null {
  for (const n of tree) {
    if (n.id === id) return n;
    const found = findNode(n.children, id);
    if (found) return found;
  }
  return null;
}

function firstWithPages(tree: NodeDto[]): NodeDto | null {
  for (const n of tree) {
    if (n.pageCount > 0) return n;
    const found = firstWithPages(n.children);
    if (found) return found;
  }
  return null;
}

function resolveOpen(tree: NodeDto[], id: number | null): NodeDto | null {
  if (id == null) return null;
  const node = findNode(tree, id);
  if (!node) return null;
  if (node.pageCount > 0) return node;
  return firstWithPages(node.children);
}

export default function AssignEditor({
  classId,
  classNameText,
  bookId,
  bookTitle,
  pdfUrl,
  tree,
  cuts,
  blocksByEntry,
  initialEntryId,
  students,
  preselectedStudentIds,
}: Props) {
  const router = useRouter();

  const [entryId, setEntryId] = useState<number | null>(initialEntryId);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [groups, setGroups] = useState<Group[]>([]);

  const [limitTime, setLimitTime] = useState(false);
  const [minutes, setMinutes] = useState(15);
  const [limitAttempts, setLimitAttempts] = useState(false);
  const [attempts, setAttempts] = useState(1);

  const [title, setTitle] = useState(bookTitle);
  const [deadline, setDeadline] = useState("");
  const [studentIds, setStudentIds] = useState<Set<number>>(
    new Set(preselectedStudentIds),
  );

  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const current = useMemo(() => resolveOpen(tree, entryId), [tree, entryId]);
  const blocks: BlockDto[] = current ? (blocksByEntry[current.id] ?? []) : [];

  /** Ô bài tập đã nằm trong một nhóm → nhóm số mấy */
  const groupOfBlock = useMemo(() => {
    const map = new Map<number, number>();
    groups.forEach((g, i) => g.blockIds.forEach((id) => map.set(id, i + 1)));
    return map;
  }, [groups]);

  /** Số ô đã chọn và tổng số ô giao được, theo từng đầu mục */
  const perEntry = useMemo(() => {
    const map = new Map<number, { picked: number; total: number }>();
    for (const [key, list] of Object.entries(blocksByEntry)) {
      const id = Number(key);
      const assignable = list.filter((b) => isAssignable(b.blockType));
      map.set(id, {
        total: assignable.length,
        picked: assignable.filter(
          (b) => checked.has(b.id) || groupOfBlock.has(b.id),
        ).length,
      });
    }
    return map;
  }, [blocksByEntry, checked, groupOfBlock]);

  function toggleBlock(id: number) {
    if (groupOfBlock.has(id)) return;
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /** Tích hoặc bỏ tích tất cả ô của đầu mục đang mở. */
  function toggleCurrentEntry() {
    const selectable = blocks
      .filter((b) => isAssignable(b.blockType) && !groupOfBlock.has(b.id))
      .map((b) => b.id);
    if (selectable.length === 0) return;

    const allOn = selectable.every((id) => checked.has(id));
    setChecked((prev) => {
      const next = new Set(prev);
      for (const id of selectable) {
        if (allOn) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

  function currentSettings(): Group {
    return {
      blockIds: [...checked],
      timeLimitSeconds: limitTime ? Math.round(minutes * 60) : null,
      maxAttempts: limitAttempts ? attempts : null,
    };
  }

  function addGroup() {
    if (checked.size === 0) return;
    setGroups((g) => [...g, currentSettings()]);
    setChecked(new Set());
    setError(null);
  }

  function removeGroup(index: number) {
    setGroups((g) => g.filter((_, i) => i !== index));
  }

  /**
   * Các nhóm sẽ được gửi đi.
   *
   * Nếu admin đã tích một số ô mà quên bấm "Thêm bài", vẫn tính chúng thành
   * một nhóm cuối — quên một cú bấm mà mất cả lượt chọn thì rất ức chế.
   */
  const pendingGroups: Group[] =
    checked.size > 0 ? [...groups, currentSettings()] : groups;
  const pendingBlockCount = pendingGroups.reduce(
    (s, g) => s + g.blockIds.length,
    0,
  );

  function toggleStudent(id: number) {
    setStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function save() {
    if (busy) return;
    setBusy(true);
    setError(null);

    try {
      const res = await fetch("/api/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classId,
          bookId,
          title: title.trim(),
          // datetime-local cho ra giờ theo múi giờ máy; new Date đọc đúng
          // rồi đổi sang chuẩn quốc tế để máy chủ không hiểu lệch giờ.
          deadline: deadline ? new Date(deadline).toISOString() : null,
          studentIds: [...studentIds],
          groups: pendingGroups,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error ?? "Không giao được bài");
        setConfirming(false);
        return;
      }

      router.push(`/admin/classes/${classId}`);
      router.refresh();
    } catch {
      setError("Mất kết nối tới máy chủ");
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  const canSave =
    pendingBlockCount > 0 && studentIds.size > 0 && title.trim().length > 0;

  // ───────── Ô bài tập vẽ chồng lên trang giáo trình ─────────

  const frameFor = (b: BlockDto) => (
    <PickFrame
      block={b}
      group={groupOfBlock.get(b.id)}
      selected={checked.has(b.id)}
      onToggle={() => toggleBlock(b.id)}
    />
  );

  const cutsForPage = (page: number) =>
    cuts.filter((c) => c.pageNumber === page);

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
            <div style={{ width: `${b.widthPct ?? 100}%` }}>{frameFor(b)}</div>
          </div>
        ),
      }));

  /** Ô kiểu "đè" nằm trên trang, định vị theo phần trăm. */
  const renderSegmentOverlay = (
    page: number,
    segFrom: number,
    segTo: number,
    isLastOfPage: boolean,
  ) => {
    const segHeight = Math.max(0.01, segTo - segFrom);
    const pageCuts = cutsForPage(page);

    return blocks
      .filter((b) => {
        if (b.placement !== "de" || b.anchorPage !== page) return false;
        const y = snapOutOfCuts(b.posYPct ?? 0, pageCuts);
        return y >= segFrom && (y < segTo || isLastOfPage);
      })
      .map((b) => {
        const widthPct = b.widthPct ?? 60;
        const y = snapOutOfCuts(b.posYPct ?? 10, pageCuts);
        return (
          <div
            key={b.id}
            data-overlay-block="1"
            className="absolute z-10"
            style={{
              left: `${Math.min(b.posXPct ?? 10, Math.max(0, 100 - widthPct))}%`,
              top: `${((y - segFrom) / segHeight) * 100}%`,
              width: `${widthPct}%`,
            }}
          >
            {frameFor(b)}
          </div>
        );
      });
  };

  const assignableHere = blocks.filter((b) => isAssignable(b.blockType));

  return (
    <div className="flex min-h-0 flex-1">
      {/* ═════════ Cột trái: mục lục ═════════ */}
      <aside className="cp-scroll cp-panel w-[250px] shrink-0 overflow-y-auto border-r border-[var(--cp-border)] p-4">
        <h2 className="mb-3 text-sm font-semibold">Mục lục</h2>

        <ul className="text-sm">
          {tree.map((node) => (
            <TocBranch
              key={node.id}
              node={node}
              depth={0}
              activeId={current?.id ?? null}
              counts={perEntry}
              onPick={setEntryId}
            />
          ))}
        </ul>
      </aside>

      {/* ═════════ Cột giữa: trang giáo trình ═════════ */}
      <section className="cp-scroll min-w-0 flex-1 overflow-y-auto px-8 py-6">
        <div className="mx-auto max-w-[860px]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold">
                {current?.title ?? "Chọn bài để giao"}
              </h1>
              <p className="text-xs text-[var(--cp-text-muted)]">
                {bookTitle} · {assignableHere.length} ô bài tập ở đầu mục này
              </p>
            </div>

            {assignableHere.length > 0 && (
              <button
                type="button"
                onClick={toggleCurrentEntry}
                className="cp-btn cp-btn-ghost text-sm"
              >
                Chọn cả đầu mục
              </button>
            )}
          </div>

          {current ? (
            <PdfPageFlow
              pdfUrl={pdfUrl}
              pageFrom={current.pageFrom!}
              pageTo={current.pageTo!}
              splitsForPage={splitsForPage}
              cutsForPage={cutsForPage}
              renderSegmentOverlay={renderSegmentOverlay}
            />
          ) : (
            <div className="cp-card px-5 py-10 text-center text-sm text-[var(--cp-text-muted)]">
              Giáo trình này chưa có đầu mục nào có trang.
            </div>
          )}
        </div>
      </section>

      {/* ═════════ Cột phải: cài đặt ═════════ */}
      <aside className="cp-scroll cp-panel w-[320px] shrink-0 space-y-4 overflow-y-auto border-l border-[var(--cp-border)] p-4">
        <section className="cp-card px-4 py-4">
          <h2 className="mb-1 text-sm font-semibold">
            Đang chọn {checked.size} ô
          </h2>
          <p className="mb-3 text-xs text-[var(--cp-text-muted)]">
            Tích thẳng lên ô bài tập trong trang giáo trình. Chọn được ở nhiều
            đầu mục, phần đã tích không mất khi đổi đầu mục.
          </p>

          <label className="mb-2 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={limitTime}
              onChange={(e) => setLimitTime(e.target.checked)}
              className="h-4 w-4 accent-[var(--cp-primary)]"
            />
            Giới hạn thời gian
          </label>

          {limitTime && (
            <div className="mb-3 flex items-center gap-2 pl-6">
              <input
                type="number"
                min={1}
                max={600}
                value={minutes}
                onChange={(e) => setMinutes(Number(e.target.value))}
                className="cp-input w-20"
              />
              <span className="text-sm text-[var(--cp-text-muted)]">phút</span>
            </div>
          )}

          <label className="mb-2 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={limitAttempts}
              onChange={(e) => setLimitAttempts(e.target.checked)}
              className="h-4 w-4 accent-[var(--cp-primary)]"
            />
            Giới hạn số lần làm
          </label>

          {limitAttempts && (
            <div className="mb-3 flex items-center gap-2 pl-6">
              <input
                type="number"
                min={1}
                max={99}
                value={attempts}
                onChange={(e) => setAttempts(Number(e.target.value))}
                className="cp-input w-20"
              />
              <span className="text-sm text-[var(--cp-text-muted)]">lần</span>
            </div>
          )}

          <p className="mb-3 text-xs text-[var(--cp-text-muted)]">
            Không tích hai ô trên nghĩa là không giới hạn. Các ô trong cùng một
            nhóm dùng chung một đồng hồ đếm ngược.
          </p>

          <button
            type="button"
            onClick={addGroup}
            disabled={checked.size === 0}
            className="cp-btn cp-btn-ghost w-full text-sm"
          >
            + Thêm bài
          </button>
        </section>

        {groups.length > 0 && (
          <section className="cp-card overflow-hidden">
            <div className="border-b border-[var(--cp-border)] px-4 py-2.5 text-sm font-semibold">
              Đã thêm {groups.length} nhóm
            </div>
            <ul>
              {groups.map((g, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 border-b border-[var(--cp-border)] px-4 py-2.5 text-sm last:border-b-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">
                      Nhóm {i + 1} — {g.blockIds.length} ô
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--cp-text-muted)]">
                      {fmtLimit(g)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeGroup(i)}
                    className="shrink-0 text-[var(--cp-text-muted)] hover:text-[var(--cp-danger)]"
                    aria-label="Bỏ nhóm này"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="cp-card px-4 py-4">
          <label className="mb-1.5 block text-sm font-medium">
            Tên đợt giao
          </label>
          <input
            className="cp-input mb-3 w-full"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Bài tập tuần 3"
          />

          <label className="mb-1.5 block text-sm font-medium">
            Hạn nộp{" "}
            <span className="font-normal text-[var(--cp-text-muted)]">
              (không bắt buộc)
            </span>
          </label>
          <input
            type="datetime-local"
            className="cp-input w-full"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
          <p className="mt-1.5 text-xs text-[var(--cp-text-muted)]">
            Quá hạn, bài sẽ tự biến mất khỏi danh sách của học viên.
          </p>
        </section>

        <section className="cp-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--cp-border)] px-4 py-2.5">
            <span className="text-sm font-semibold">
              Giao cho {studentIds.size}/{students.length}
            </span>
            <button
              type="button"
              className="text-xs text-[var(--cp-primary)] hover:underline"
              onClick={() =>
                setStudentIds(
                  studentIds.size === students.length
                    ? new Set()
                    : new Set(students.map((s) => s.id)),
                )
              }
            >
              {studentIds.size === students.length ? "Bỏ chọn hết" : "Chọn hết"}
            </button>
          </div>
          <ul className="cp-scroll max-h-[180px] overflow-y-auto">
            {students.map((s) => (
              <li key={s.id}>
                <label className="flex cursor-pointer items-center gap-2.5 px-4 py-1.5 text-sm hover:bg-[var(--cp-primary-soft)]">
                  <input
                    type="checkbox"
                    checked={studentIds.has(s.id)}
                    onChange={() => toggleStudent(s.id)}
                    className="h-4 w-4 accent-[var(--cp-primary)]"
                  />
                  {s.username}
                </label>
              </li>
            ))}
          </ul>
        </section>

        {error && (
          <div className="rounded-md bg-[var(--cp-danger-soft)] px-3 py-2 text-sm text-[var(--cp-danger)]">
            {error}
          </div>
        )}

        <button
          type="button"
          className="cp-btn cp-btn-primary w-full"
          disabled={!canSave || busy}
          onClick={() => setConfirming(true)}
        >
          Lưu
        </button>
      </aside>

      {/* ═════════ Xác nhận ═════════ */}
      {confirming && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-4"
          onClick={() => !busy && setConfirming(false)}
        >
          <div
            className="cp-card w-full max-w-[440px] px-6 py-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="mb-3 text-base font-semibold">
              Giao bài tập cho lớp này?
            </h3>

            <ul className="mb-4 space-y-1 text-sm">
              <li>
                Lớp <strong>{classNameText}</strong> — {studentIds.size} học
                viên
              </li>
              <li>
                {pendingBlockCount} ô bài tập, chia {pendingGroups.length} nhóm
              </li>
              {deadline && (
                <li>
                  Hạn nộp:{" "}
                  {new Date(deadline).toLocaleString("vi-VN", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </li>
              )}
            </ul>

            <p className="mb-5 text-sm text-[var(--cp-text-muted)]">
              Đề bài và đáp án được chụp lại ngay lúc này. Sau đó bạn có sửa hay
              xóa ô bài tập gốc trong giáo trình thì bài đã giao vẫn giữ nguyên,
              học viên đang làm không bị ảnh hưởng.
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                className="cp-btn cp-btn-primary"
                disabled={busy}
                onClick={save}
              >
                {busy ? "Đang giao…" : "Giao bài"}
              </button>
              <button
                type="button"
                className="cp-btn cp-btn-ghost"
                disabled={busy}
                onClick={() => setConfirming(false)}
              >
                Quay lại
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Khung bao quanh một ô bài tập trên trang giáo trình, kèm ô tích để chọn.
 *
 * Phần ruột được khóa không cho bấm: giáo viên đang CHỌN bài chứ không phải
 * đang làm bài, bấm nhầm vào đáp án trong lúc chọn chỉ gây rối.
 */
function PickFrame({
  block,
  group,
  selected,
  onToggle,
}: {
  block: BlockDto;
  group: number | undefined;
  selected: boolean;
  onToggle: () => void;
}) {
  const assignable = isAssignable(block.blockType);
  const on = selected || group != null;

  return (
    <div
      className={[
        "overflow-hidden rounded-lg border-2 bg-white transition",
        on
          ? "border-[var(--cp-primary)] shadow-sm"
          : "border-[var(--cp-border)]",
      ].join(" ")}
    >
      <label
        className={[
          "flex items-center gap-2 border-b px-3 py-1.5 text-xs",
          on
            ? "border-[var(--cp-primary)] bg-[var(--cp-primary-soft)] text-[var(--cp-primary)]"
            : "border-[var(--cp-border)] bg-[#faf3e3] text-[var(--cp-text-muted)]",
          assignable && group == null ? "cursor-pointer" : "cursor-default",
        ].join(" ")}
      >
        {assignable && (
          <input
            type="checkbox"
            checked={on}
            disabled={group != null}
            onChange={onToggle}
            className="h-4 w-4 accent-[var(--cp-primary)]"
          />
        )}

        <span className="min-w-0 flex-1 truncate font-medium">
          {BLOCK_TYPE_NAMES[block.blockType]}
        </span>

        {group != null && (
          <span className="shrink-0 rounded-full bg-white px-2 py-0.5">
            Nhóm {group}
          </span>
        )}
        {!assignable && (
          <span className="shrink-0">nội dung, không giao được</span>
        )}
      </label>

      {/* Khóa mọi thao tác bên trong — đây là bản xem, không phải bài làm */}
      <div className="pointer-events-none select-none">
        <BlockView block={block} />
      </div>
    </div>
  );
}

/** Một đầu mục và toàn bộ nhánh dưới nó — mục lục sâu tối đa 3 tầng. */
function TocBranch({
  node,
  depth,
  activeId,
  counts,
  onPick,
}: {
  node: NodeDto;
  depth: number;
  activeId: number | null;
  counts: Map<number, { picked: number; total: number }>;
  onPick: (id: number) => void;
}) {
  return (
    <li className={depth === 0 ? "mb-0.5" : undefined}>
      <TocButton
        node={node}
        depth={depth}
        activeId={activeId}
        counts={counts}
        onPick={onPick}
      />
      {node.children.length > 0 && (
        <ul>
          {node.children.map((child) => (
            <TocBranch
              key={child.id}
              node={child}
              depth={depth + 1}
              activeId={activeId}
              counts={counts}
              onPick={onPick}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function TocButton({
  node,
  depth,
  activeId,
  counts,
  onPick,
}: {
  node: NodeDto;
  depth: number;
  activeId: number | null;
  counts: Map<number, { picked: number; total: number }>;
  onPick: (id: number) => void;
}) {
  const openable =
    node.pageCount > 0 || node.children.some((c) => c.pageCount > 0);
  const active = node.id === activeId;
  const c = counts.get(node.id);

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
    <button
      type="button"
      onClick={() => onPick(node.id)}
      style={{ paddingLeft: 8 + depth * 16 }}
      className={[
        "flex w-full items-center gap-2 rounded-md py-1.5 pr-2 text-left transition",
        active
          ? "bg-[var(--cp-primary-soft)] font-medium text-[var(--cp-primary)]"
          : depth === 0
            ? "font-medium hover:bg-[#faf3e3]"
            : depth === 1
              ? "hover:bg-[#faf3e3]"
              : "text-[var(--cp-text-muted)] hover:bg-[#faf3e3]",
      ].join(" ")}
    >
      <span className="min-w-0 flex-1 truncate">{node.title}</span>
      {c && c.total > 0 && (
        <span
          className={[
            "shrink-0 rounded-full px-1.5 text-[11px]",
            c.picked > 0
              ? "bg-[var(--cp-primary)] text-white"
              : "text-[var(--cp-text-muted)]",
          ].join(" ")}
        >
          {c.picked > 0 ? `${c.picked}/${c.total}` : c.total}
        </span>
      )}
    </button>
  );
}
