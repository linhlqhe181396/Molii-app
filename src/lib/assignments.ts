// Giao bài tập cho học viên.

import "server-only";

import { db } from "./db";
import { parseJson, stringifyJson } from "./json";
import {
  BlockAnswerKey,
  BlockContent,
  BlockType,
  emptyAnswerKey,
  emptyContent,
} from "./types";

/** Danh sách bài được giao của một học viên tối đa 30 dòng (quy tắc số 11). */
const ASSIGNED_LIST_LIMIT = 30;

export interface AssignmentGroupInput {
  /** Mã các ô bài tập trong nhóm này */
  blockIds: number[];
  /** null = không giới hạn thời gian (không phải 0) */
  timeLimitSeconds: number | null;
  /** null = làm bao nhiêu lần cũng được */
  maxAttempts: number | null;
}

export interface CreateAssignmentInput {
  classId: number;
  bookId: number;
  title: string;
  deadline: Date | null;
  studentIds: number[];
  groups: AssignmentGroupInput[];
  createdById: number;
}

/**
 * Tạo một đợt giao bài.
 *
 * ĐIỂM QUAN TRỌNG NHẤT: đề bài và đáp án được CHỤP LẠI vào bảng riêng ngay
 * tại thời điểm này (quy tắc số 21). Sau đó admin có sửa hay xóa ô bài tập
 * gốc thì bài đã giao vẫn giữ nguyên đề cũ, học viên đang làm không bị ảnh
 * hưởng, và thống kê cũ vẫn hiển thị đúng cái mà học viên đã thấy.
 */
export async function createAssignment(
  input: CreateAssignmentInput,
): Promise<{ ok: true; assignmentId: number } | { ok: false; error: string }> {
  const allBlockIds = input.groups.flatMap((g) => g.blockIds);

  if (allBlockIds.length === 0) {
    return { ok: false, error: "Chưa chọn ô bài tập nào" };
  }
  if (input.studentIds.length === 0) {
    return { ok: false, error: "Chưa chọn học viên nào" };
  }

  // Một ô bài tập chỉ được nằm trong một nhóm của cùng đợt giao. Nếu không,
  // học viên sẽ thấy cùng một bài hai lần với hai giới hạn thời gian khác nhau.
  const seen = new Set<number>();
  for (const id of allBlockIds) {
    if (seen.has(id)) {
      return {
        ok: false,
        error: "Có ô bài tập bị chọn ở hai nhóm khác nhau trong cùng đợt giao",
      };
    }
    seen.add(id);
  }

  const blocks = await db.exerciseBlock.findMany({
    where: { id: { in: allBlockIds }, bookId: input.bookId },
  });

  if (blocks.length !== allBlockIds.length) {
    return { ok: false, error: "Có ô bài tập không còn tồn tại" };
  }

  const blockById = new Map(blocks.map((b) => [b.id, b]));

  const assignmentId = await db.$transaction(async (tx) => {
    const assignment = await tx.assignment.create({
      data: {
        classId: input.classId,
        bookId: input.bookId,
        title: input.title,
        deadline: input.deadline,
        createdById: input.createdById,
      },
    });

    await tx.assignmentTarget.createMany({
      data: input.studentIds.map((studentId) => ({
        assignmentId: assignment.id,
        studentId,
      })),
    });

    for (let gi = 0; gi < input.groups.length; gi++) {
      const g = input.groups[gi];

      const group = await tx.assignmentGroup.create({
        data: {
          assignmentId: assignment.id,
          timeLimitSeconds: g.timeLimitSeconds,
          maxAttempts: g.maxAttempts,
          sortOrder: gi,
        },
      });

      for (let bi = 0; bi < g.blockIds.length; bi++) {
        const src = blockById.get(g.blockIds[bi])!;

        const groupBlock = await tx.assignmentGroupBlock.create({
          data: {
            groupId: group.id,
            sourceBlockId: src.id,
            blockType: src.blockType,
            // Chụp lại nguyên văn đề bài và đáp án
            frozenContentJson: src.contentJson,
            frozenAnswerKeyJson: src.answerKeyJson,
            sortOrder: bi,
          },
        });

        // Mỗi học viên nhận một dòng trong danh sách bài được giao
        await tx.studentAssignedItem.createMany({
          data: input.studentIds.map((studentId) => ({
            studentId,
            groupBlockId: groupBlock.id,
          })),
        });
      }
    }

    return assignment.id;
  });

  // Cắt bớt danh sách của từng học viên xuống còn 30 dòng
  await Promise.all(input.studentIds.map(pruneAssignedList));

  return { ok: true, assignmentId };
}

/**
 * Giữ danh sách bài được giao của một học viên ở mức tối đa 30 dòng.
 *
 * Dòng cũ bị ĐÁNH DẤU gỡ chứ không xóa, để thống kê của giáo viên còn nguyên
 * (quy tắc số 12).
 */
export async function pruneAssignedList(studentId: number): Promise<void> {
  const visible = await db.studentAssignedItem.findMany({
    where: { studentId, removedAt: null },
    orderBy: { addedAt: "desc" },
    select: { id: true },
  });

  const overflow = visible.slice(ASSIGNED_LIST_LIMIT);
  if (overflow.length === 0) return;

  await db.studentAssignedItem.updateMany({
    where: { id: { in: overflow.map((o) => o.id) } },
    data: { removedAt: new Date(), removedReason: "cap30" },
  });
}

/** Danh sách các đợt đã giao của một lớp, kèm số học viên đã làm. */
export async function listAssignments(classId: number) {
  const assignments = await db.assignment.findMany({
    where: { classId },
    orderBy: { assignedAt: "desc" },
    include: {
      book: { select: { title: true } },
      // Người tạo đã bị xóa thì thống kê của đợt này bị khóa
      createdBy: { select: { username: true, deletedAt: true } },
      _count: { select: { targets: true } },
      groups: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          timeLimitSeconds: true,
          maxAttempts: true,
          _count: { select: { blocks: true } },
          blocks: {
            orderBy: { sortOrder: "asc" },
            select: { blockType: true },
          },
        },
      },
    },
  });

  // Đếm số học viên đã nộp ít nhất một lượt, theo từng đợt giao
  const result = [];
  for (const a of assignments) {
    const groupIds = a.groups.map((g) => g.id);

    const done =
      groupIds.length === 0 || a.createdBy.deletedAt != null
        ? []
        : await db.attempt.findMany({
            where: {
              groupId: { in: groupIds },
              submittedAt: { not: null },
            },
            select: { studentId: true },
            distinct: ["studentId"],
          });

    // Người tạo đợt giao này đã bị xóa → khóa thống kê. Bài vẫn chạy bình
    // thường cho học viên, chỉ phần theo dõi kết quả là đóng lại.
    const statsLocked = a.createdBy.deletedAt != null;

    result.push({
      id: a.id,
      title: a.title,
      bookTitle: a.book.title,
      assignedAt: a.assignedAt,
      deadline: a.deadline,
      createdByName: a.createdBy.username,
      statsLocked,
      totalStudents: a._count.targets,
      // Con số này cũng là thống kê. Khóa rồi thì không đưa ra nữa, chứ
      // không phải chỉ ẩn cái nút xem chi tiết.
      doneStudents: statsLocked ? null : done.length,
      blockCount: a.groups.reduce((s, g) => s + g._count.blocks, 0),
      // Tên hiển thị của một đợt giao là tên các DẠNG bài trong đó, theo
      // đúng thứ tự đã giao — giáo viên nhìn là biết ngay đã giao dạng nào.
      blockTypes: a.groups.flatMap((g) => g.blocks.map((b) => b.blockType)),
      hasTimeLimit: a.groups.some((g) => g.timeLimitSeconds !== null),
      hasAttemptLimit: a.groups.some((g) => g.maxAttempts !== null),
    });
  }

  return result;
}

/** Đề bài đã đóng băng của một ô được giao. */
export function readFrozen(row: {
  blockType: number;
  frozenContentJson: string;
  frozenAnswerKeyJson: string | null;
}): { content: BlockContent; answerKey: BlockAnswerKey } {
  const blockType = row.blockType as BlockType;
  return {
    content: parseJson<BlockContent>(
      row.frozenContentJson,
      emptyContent(blockType),
    ),
    answerKey: parseJson<BlockAnswerKey>(
      row.frozenAnswerKeyJson,
      emptyAnswerKey(blockType),
    ),
  };
}

export { stringifyJson };
