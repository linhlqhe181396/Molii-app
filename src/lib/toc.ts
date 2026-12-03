// Mục lục: dựng cây, tìm đầu mục trước/sau.
//
// MỤC LỤC CÓ BA TẦNG: đầu mục lớn → đầu mục con → đầu mục nhỏ.
//
// TỪ BẢN SOẠN TAY, MỖI ĐẦU MỤC LÀ MỘT TRANG. Không còn chuyện gán khoảng
// trang PDF, không còn hai đầu mục giành nhau một trang, không còn đầu mục
// "rỗng vì chưa gán trang" — mọi đầu mục đều mở ra được, cùng lắm là trang
// trắng chưa soạn gì.
//
// Vì vậy toàn bộ phần xử lý xung đột trang ở bản cũ đã bỏ hẳn.

import "server-only";

import { db } from "./db";

/** Mục lục sâu tối đa 3 tầng. */
export const MAX_TOC_DEPTH = 3;

export interface TocNode {
  id: number;
  title: string;
  sortOrder: number;
  /** Trang đã có nội dung hay còn trắng — dùng để làm mờ trong mục lục admin */
  hasContent: boolean;
  children: TocNode[];
}

export async function getTocTree(bookId: number): Promise<TocNode[]> {
  const entries = await db.tocEntry.findMany({
    where: { bookId },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    select: {
      id: true,
      title: true,
      sortOrder: true,
      parentId: true,
      contentJson: true,
    },
  });

  const toNode = (e: (typeof entries)[number]): TocNode => ({
    id: e.id,
    title: e.title,
    sortOrder: e.sortOrder,
    // Đủ dùng và rẻ: chuỗi nội dung dài hơn một danh sách rỗng nghĩa là đã
    // soạn gì đó. Không cần bóc JSON chỉ để trả lời câu hỏi này.
    hasContent: !!e.contentJson && e.contentJson.length > 20,
    children: [],
  });

  const byId = new Map<number, TocNode>();
  const roots: TocNode[] = [];

  for (const e of entries) byId.set(e.id, toNode(e));

  for (const e of entries) {
    const node = byId.get(e.id)!;
    if (e.parentId == null) roots.push(node);
    else byId.get(e.parentId)?.children.push(node);
  }

  return roots;
}

/**
 * Danh sách đầu mục theo đúng thứ tự nhìn thấy trong mục lục.
 * Nút "Bài trước / Bài tiếp" chạy trên danh sách này.
 *
 * Đi theo chiều sâu: đầu mục lớn trước, rồi tới các đầu mục con và nhỏ của
 * nó, xong mới sang đầu mục lớn kế tiếp — đúng thứ tự mắt người đọc mục lục.
 */
export function flattenLeaves(tree: TocNode[]): TocNode[] {
  const out: TocNode[] = [];
  const walk = (nodes: TocNode[]) => {
    for (const n of nodes) {
      out.push(n);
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

/** Đầu mục đầu tiên trong sách. */
export function firstReadableEntry(tree: TocNode[]): TocNode | null {
  return flattenLeaves(tree)[0] ?? null;
}

/**
 * Đầu mục sẽ mở khi bấm vào một đầu mục.
 *
 * Bây giờ mọi đầu mục đều là một trang thật, nên bấm vào đâu mở đúng chỗ đó.
 * Giữ hàm này để những chỗ gọi cũ không phải sửa.
 */
export function resolveOpenTarget(
  tree: TocNode[],
  entryId: number,
): TocNode | null {
  return findNode(tree, entryId);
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
