// Xử lý mục lục: gán khoảng trang, dựng cây, tìm đầu mục trước/sau.

import "server-only";

import { db } from "./db";

export interface TocNode {
  id: number;
  title: string;
  sortOrder: number;
  pageFrom: number | null;
  pageTo: number | null;
  pageCount: number;
  children: TocNode[];
}

/**
 * Đọc toàn bộ mục lục của một giáo trình, dựng thành cây 2 tầng.
 *
 * Các trang của một đầu mục luôn LIỀN NHAU nên chỉ cần trang đầu và trang
 * cuối là đủ mô tả. Bảng trong cơ sở dữ liệu vẫn lưu từng trang một dòng —
 * đó là cách duy nhất để cơ sở dữ liệu tự chặn được việc hai đầu mục cùng
 * giành một trang. Ở đây gộp lại thành khoảng cho gọn.
 */
export async function getTocTree(bookId: number): Promise<TocNode[]> {
  const entries = await db.tocEntry.findMany({
    where: { bookId },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    include: {
      pages: { select: { pageNumber: true }, orderBy: { pageNumber: "asc" } },
    },
  });

  const toNode = (e: (typeof entries)[number]): TocNode => ({
    id: e.id,
    title: e.title,
    sortOrder: e.sortOrder,
    pageFrom: e.pages.length ? e.pages[0].pageNumber : null,
    pageTo: e.pages.length ? e.pages[e.pages.length - 1].pageNumber : null,
    pageCount: e.pages.length,
    children: [],
  });

  const byId = new Map<number, TocNode>();
  const roots: TocNode[] = [];

  for (const e of entries) byId.set(e.id, toNode(e));

  for (const e of entries) {
    const node = byId.get(e.id)!;
    if (e.parentId == null) {
      roots.push(node);
    } else {
      byId.get(e.parentId)?.children.push(node);
    }
  }

  return roots;
}

/**
 * Danh sách đầu mục con theo thứ tự phẳng.
 * Nút "Bài trước / Bài tiếp" chỉ chạy trên danh sách này (quy tắc số 9).
 */
export function flattenLeaves(tree: TocNode[]): TocNode[] {
  const out: TocNode[] = [];
  for (const parent of tree) {
    if (parent.children.length === 0) {
      // Đầu mục cha không có đầu mục con nào thì bản thân nó chính là một
      // mục để đọc. Không tính nó vào đây thì học viên sẽ không bao giờ tới
      // được nó bằng nút Bài trước / Bài tiếp.
      if (parent.pageCount > 0) out.push(parent);
    } else {
      for (const child of parent.children) {
        if (child.pageCount > 0) out.push(child);
      }
    }
  }
  return out;
}

/**
 * Tìm đầu mục sẽ mở khi học viên bấm vào một đầu mục bất kỳ.
 *
 * Quy tắc số 5: đầu mục cha không có trang riêng thì tự nhảy xuống đầu mục
 * con đầu tiên, không bao giờ hiện màn hình trống.
 */
export function resolveOpenTarget(
  tree: TocNode[],
  entryId: number,
): TocNode | null {
  for (const parent of tree) {
    if (parent.id === entryId) {
      if (parent.pageCount > 0) return parent;
      return parent.children.find((c) => c.pageCount > 0) ?? null;
    }
    const child = parent.children.find((c) => c.id === entryId);
    if (child) return child;
  }
  return null;
}

/** Đầu mục đầu tiên có trang — dùng cho nút "Bắt đầu học". */
export function firstReadableEntry(tree: TocNode[]): TocNode | null {
  for (const parent of tree) {
    if (parent.pageCount > 0) return parent;
    const child = parent.children.find((c) => c.pageCount > 0);
    if (child) return child;
  }
  return null;
}

export interface PageRangeConflict {
  pageNumber: number;
  entryTitle: string;
}

/**
 * Gán khoảng trang cho một đầu mục.
 *
 * Trả về danh sách trang bị trùng nếu khoảng này đè lên đầu mục khác.
 * Không tự giành trang của đầu mục khác — báo lỗi để admin tự quyết định,
 * vì giành ngầm sẽ làm đầu mục kia mất trang mà không ai biết.
 */
export async function setPageRange(
  entryId: number,
  bookId: number,
  pageFrom: number,
  pageTo: number,
): Promise<{ ok: true } | { ok: false; conflicts: PageRangeConflict[] }> {
  const from = Math.min(pageFrom, pageTo);
  const to = Math.max(pageFrom, pageTo);

  const taken = await db.tocEntryPage.findMany({
    where: {
      bookId,
      pageNumber: { gte: from, lte: to },
      tocEntryId: { not: entryId },
    },
    include: { tocEntry: { select: { title: true } } },
    orderBy: { pageNumber: "asc" },
  });

  if (taken.length > 0) {
    return {
      ok: false,
      conflicts: taken.map((t) => ({
        pageNumber: t.pageNumber,
        entryTitle: t.tocEntry.title,
      })),
    };
  }

  const rows = [];
  for (let p = from; p <= to; p++) {
    rows.push({
      tocEntryId: entryId,
      bookId,
      pageNumber: p,
      sortOrder: p - from,
    });
  }

  // Xóa hết rồi ghi lại — đơn giản và luôn đúng, kể cả khi khoảng mới
  // ngắn hơn khoảng cũ. Bọc trong giao dịch để không bao giờ rơi vào
  // trạng thái đã xóa nhưng chưa ghi.
  await db.$transaction([
    db.tocEntryPage.deleteMany({ where: { tocEntryId: entryId } }),
    db.tocEntryPage.createMany({ data: rows }),
  ]);

  return { ok: true };
}

/** Bỏ toàn bộ trang khỏi một đầu mục. */
export async function clearPageRange(entryId: number): Promise<void> {
  await db.tocEntryPage.deleteMany({ where: { tocEntryId: entryId } });
}

/**
 * Bản đồ trang → đầu mục đang giữ trang đó.
 * Dùng để tô màu lưới ảnh thu nhỏ, cho admin thấy trang nào đã có chủ.
 */
export async function getPageOwners(
  bookId: number,
): Promise<Record<number, { entryId: number; title: string }>> {
  const rows = await db.tocEntryPage.findMany({
    where: { bookId },
    include: { tocEntry: { select: { id: true, title: true } } },
  });

  const map: Record<number, { entryId: number; title: string }> = {};
  for (const r of rows) {
    map[r.pageNumber] = { entryId: r.tocEntry.id, title: r.tocEntry.title };
  }
  return map;
}
