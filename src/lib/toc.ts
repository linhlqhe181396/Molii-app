// Xử lý mục lục: gán khoảng trang, dựng cây, tìm đầu mục trước/sau.
//
// MỤC LỤC CÓ BA TẦNG: đầu mục lớn → đầu mục con → đầu mục nhỏ.
//
// QUY TẮC TRANG (quy tắc số 6, bản sửa):
//   • Hai đầu mục LỚN không được giành nhau một trang.
//   • Trong cùng một đầu mục lớn, các tầng dưới được dùng chung trang với
//     nhau và với đầu mục lớn. Ví dụ "Bài 1" giữ trang 1–10, trong đó
//     "1.1 Ngữ âm" giữ trang 1–3 và "1.1.1 Thanh điệu" giữ trang 2–3.
//
// Vì vậy mọi phép kiểm tra trùng trang đều quy về việc so ĐẦU MỤC LỚN gốc
// của hai bên, chứ không so từng đầu mục một.

import "server-only";

import { db } from "./db";

/** Mục lục sâu tối đa 3 tầng. */
export const MAX_TOC_DEPTH = 3;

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
 * Đọc toàn bộ mục lục của một giáo trình, dựng thành cây.
 *
 * Các trang của một đầu mục luôn LIỀN NHAU nên chỉ cần trang đầu và trang
 * cuối là đủ mô tả. Bảng trong cơ sở dữ liệu vẫn lưu từng trang một dòng —
 * nhờ vậy mới hỏi nhanh được "trang này thuộc những đầu mục nào". Ở đây gộp
 * lại thành khoảng cho gọn.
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

  // Vòng lặp này đúng với cây sâu bao nhiêu tầng cũng được: mỗi nút chỉ cần
  // tìm đúng nút cha của nó rồi tự xếp vào.
  for (const e of entries) {
    const node = byId.get(e.id)!;
    if (e.parentId == null) roots.push(node);
    else byId.get(e.parentId)?.children.push(node);
  }

  return roots;
}

/**
 * Danh sách đầu mục đọc được, theo đúng thứ tự nhìn thấy trong mục lục.
 * Nút "Bài trước / Bài tiếp" chạy trên danh sách này (quy tắc số 9).
 *
 * Đi theo chiều sâu: đầu mục lớn trước, rồi tới các đầu mục con và nhỏ của
 * nó, xong mới sang đầu mục lớn kế tiếp — đúng thứ tự mắt người đọc mục lục.
 */
export function flattenLeaves(tree: TocNode[]): TocNode[] {
  const out: TocNode[] = [];

  const walk = (nodes: TocNode[]) => {
    for (const n of nodes) {
      if (n.pageCount > 0) out.push(n);
      if (n.children.length > 0) walk(n.children);
    }
  };

  walk(tree);
  return out;
}

/** Tìm một đầu mục bất kỳ trong cây, sâu bao nhiêu tầng cũng được. */
export function findNode(tree: TocNode[], entryId: number): TocNode | null {
  for (const n of tree) {
    if (n.id === entryId) return n;
    const found = findNode(n.children, entryId);
    if (found) return found;
  }
  return null;
}

/** Đầu mục đầu tiên có trang, tính theo chiều sâu. */
export function firstReadableEntry(tree: TocNode[]): TocNode | null {
  for (const n of tree) {
    if (n.pageCount > 0) return n;
    const found = firstReadableEntry(n.children);
    if (found) return found;
  }
  return null;
}

/**
 * Tìm đầu mục sẽ mở khi người dùng bấm vào một đầu mục bất kỳ.
 *
 * Quy tắc số 5: đầu mục không có trang riêng thì tự nhảy xuống đầu mục con
 * đầu tiên có trang, không bao giờ hiện màn hình trống.
 */
export function resolveOpenTarget(
  tree: TocNode[],
  entryId: number,
): TocNode | null {
  const node = findNode(tree, entryId);
  if (!node) return null;
  if (node.pageCount > 0) return node;
  return firstReadableEntry(node.children);
}

// ─────────────────────────────────────────────────────────────
// Gán trang
// ─────────────────────────────────────────────────────────────

/**
 * Bản đồ: đầu mục nào thuộc đầu mục LỚN nào.
 * Đầu mục lớn thì gốc của nó là chính nó.
 */
async function getRootMap(bookId: number): Promise<Map<number, number>> {
  const entries = await db.tocEntry.findMany({
    where: { bookId },
    select: { id: true, parentId: true },
  });

  const parentOf = new Map<number, number | null>(
    entries.map((e) => [e.id, e.parentId]),
  );

  const rootOf = new Map<number, number>();

  for (const e of entries) {
    let cur = e.id;
    // Đi ngược lên tới đầu mục lớn. Chặn số vòng lặp để một dữ liệu hỏng
    // (cha trỏ vòng lại con) không làm treo cả máy chủ.
    for (let i = 0; i < 10; i++) {
      const p = parentOf.get(cur);
      if (p == null) break;
      cur = p;
    }
    rootOf.set(e.id, cur);
  }

  return rootOf;
}

/** Độ sâu của một đầu mục: 1 là đầu mục lớn. */
export async function getEntryDepth(entryId: number): Promise<number> {
  let depth = 1;
  let cur: number | null = entryId;

  for (let i = 0; i < MAX_TOC_DEPTH + 2; i++) {
    const row: { parentId: number | null } | null =
      await db.tocEntry.findUnique({
        where: { id: cur! },
        select: { parentId: true },
      });
    if (!row || row.parentId == null) break;
    depth++;
    cur = row.parentId;
  }

  return depth;
}

export interface PageRangeConflict {
  pageNumber: number;
  entryTitle: string;
}

/**
 * Gán khoảng trang cho một đầu mục.
 *
 * Trả về danh sách trang bị trùng nếu khoảng này lấn sang một đầu mục LỚN
 * khác. Trùng với đầu mục cùng nhánh (cha, con, anh em ruột) thì không sao —
 * đó chính là cách chia nhỏ một bài học thành nhiều phần.
 *
 * Không tự giành trang của nhánh khác — báo lỗi để admin tự quyết định, vì
 * giành ngầm sẽ làm đầu mục kia mất trang mà không ai biết.
 */
export async function setPageRange(
  entryId: number,
  bookId: number,
  pageFrom: number,
  pageTo: number,
): Promise<{ ok: true } | { ok: false; conflicts: PageRangeConflict[] }> {
  const from = Math.min(pageFrom, pageTo);
  const to = Math.max(pageFrom, pageTo);

  const rootOf = await getRootMap(bookId);
  const myRoot = rootOf.get(entryId) ?? entryId;

  const taken = await db.tocEntryPage.findMany({
    where: {
      bookId,
      pageNumber: { gte: from, lte: to },
      tocEntryId: { not: entryId },
    },
    include: { tocEntry: { select: { id: true, title: true } } },
    orderBy: { pageNumber: "asc" },
  });

  const conflicts = taken.filter(
    (t) => (rootOf.get(t.tocEntry.id) ?? t.tocEntry.id) !== myRoot,
  );

  if (conflicts.length > 0) {
    return {
      ok: false,
      conflicts: conflicts.map((t) => ({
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

export interface PageOwner {
  /** Đầu mục LỚN đang giữ trang này */
  rootId: number;
  rootTitle: string;
  /** Mọi đầu mục đang dùng trang này, kể cả các tầng dưới */
  entryIds: number[];
}

/**
 * Bản đồ trang → đầu mục lớn đang giữ trang đó.
 *
 * Dùng để tô màu lưới ảnh thu nhỏ. Chỉ cần biết ĐẦU MỤC LỚN, vì đó mới là
 * thứ quyết định trang có bị coi là "đã có chủ" hay không.
 */
export async function getPageOwners(
  bookId: number,
): Promise<Record<number, PageOwner>> {
  const [rows, rootMap] = await Promise.all([
    db.tocEntryPage.findMany({
      where: { bookId },
      include: { tocEntry: { select: { id: true, title: true } } },
    }),
    getRootMap(bookId),
  ]);

  const titleOf = new Map<number, string>();
  for (const r of rows) titleOf.set(r.tocEntry.id, r.tocEntry.title);

  // Đầu mục lớn có thể chưa được gán trang nào mà vẫn là gốc của một đầu mục
  // con đã có trang, nên phải lấy tên từ bảng chính chứ không suy từ rows.
  const rootIds = new Set([...rootMap.values()]);
  const rootRows = await db.tocEntry.findMany({
    where: { id: { in: [...rootIds] } },
    select: { id: true, title: true },
  });
  for (const r of rootRows) titleOf.set(r.id, r.title);

  const map: Record<number, PageOwner> = {};

  for (const r of rows) {
    const rootId = rootMap.get(r.tocEntry.id) ?? r.tocEntry.id;
    const existing = map[r.pageNumber];
    if (existing) {
      if (!existing.entryIds.includes(r.tocEntry.id)) {
        existing.entryIds.push(r.tocEntry.id);
      }
    } else {
      map[r.pageNumber] = {
        rootId,
        rootTitle: titleOf.get(rootId) ?? "đầu mục khác",
        entryIds: [r.tocEntry.id],
      };
    }
  }

  return map;
}

/** Đầu mục lớn chứa một đầu mục bất kỳ. Dùng ở giao diện chọn trang. */
export async function getRootEntryId(
  bookId: number,
  entryId: number,
): Promise<number> {
  const rootOf = await getRootMap(bookId);
  return rootOf.get(entryId) ?? entryId;
}
