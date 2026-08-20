// Chi tiết một đợt giao bài: ai làm được bao nhiêu, và bài họ đã làm ra sao.

import "server-only";

import { readFrozen } from "./assignments";
import { db } from "./db";
import { gradeBlock } from "./grading";
import { parseJson } from "./json";
import { BlockAnswers, BlockContent, BlockType } from "./types";

export interface AttemptDetail {
  attemptId: number;
  groupBlockId: number;
  blockType: BlockType;
  /** Ô gốc trong giáo trình — null nếu admin đã xóa nó */
  sourceBlockId: number | null;

  submittedAt: string | null;
  durationSeconds: number | null;
  /** 'submit' | 'timeout' | 'abandoned' | 'reset' */
  endReason: string | null;

  correct: number;
  total: number;

  /** Đề bài đã đóng băng lúc giao — KHÔNG kèm đáp án */
  content: BlockContent;
  /** Bài làm của học viên */
  answers: BlockAnswers;
  /** Đúng/sai từng câu */
  perQuestion: boolean[];
}

export interface StudentDetail {
  studentId: number;
  username: string;
  /** Số ô trong đợt này mà học viên đã làm ít nhất một lượt */
  doneBlocks: number;
  totalBlocks: number;
  correctSum: number;
  totalSum: number;
  attempts: AttemptDetail[];
}

export interface AssignmentDetail {
  id: number;
  classId: number;
  className: string;
  title: string;
  bookTitle: string;
  assignedAt: string;
  deadline: string | null;
  createdByName: string;
  /** Người giao đã bị xóa → không ai được xem thống kê của đợt này */
  statsLocked: boolean;

  blockCount: number;
  timeLimitSeconds: number | null;
  maxAttempts: number | null;
  /** Nhóm trong đợt đặt giới hạn khác nhau thì không gộp thành một con số */
  mixedLimits: boolean;

  doneStudents: number;
  totalStudents: number;
  students: StudentDetail[];
}

/**
 * Dựng toàn bộ màn hình chi tiết trong một lần đọc.
 *
 * Trả về null nếu không có đợt giao đó. Trả về statsLocked = true (và danh
 * sách học viên rỗng) nếu người giao đã bị xóa — quy tắc khóa thống kê.
 * Cố ý KHÔNG ném lỗi ở trường hợp khóa: màn hình cần hiện được phần đầu để
 * giải thích vì sao trống, chứ không phải một trang lỗi trơ trọi.
 */
export async function getAssignmentDetail(
  assignmentId: number,
): Promise<AssignmentDetail | null> {
  const a = await db.assignment.findUnique({
    where: { id: assignmentId },
    include: {
      class: { select: { id: true, name: true } },
      book: { select: { title: true } },
      createdBy: { select: { username: true, deletedAt: true } },
      targets: {
        include: {
          student: { select: { id: true, username: true } },
        },
      },
      groups: {
        orderBy: { sortOrder: "asc" },
        include: {
          blocks: {
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              blockType: true,
              frozenContentJson: true,
              frozenAnswerKeyJson: true,
              sourceBlockId: true,
            },
          },
        },
      },
    },
  });

  if (!a) return null;

  const limits = a.groups.map((g) => ({
    time: g.timeLimitSeconds,
    max: g.maxAttempts,
  }));
  const mixedLimits =
    limits.length > 1 &&
    limits.some(
      (l) => l.time !== limits[0].time || l.max !== limits[0].max,
    );

  const blockCount = a.groups.reduce((s, g) => s + g.blocks.length, 0);

  const base: AssignmentDetail = {
    id: a.id,
    classId: a.class.id,
    className: a.class.name,
    title: a.title,
    bookTitle: a.book.title,
    assignedAt: a.assignedAt.toISOString(),
    deadline: a.deadline ? a.deadline.toISOString() : null,
    createdByName: a.createdBy.username,
    statsLocked: a.createdBy.deletedAt != null,
    blockCount,
    timeLimitSeconds: limits[0]?.time ?? null,
    maxAttempts: limits[0]?.max ?? null,
    mixedLimits,
    doneStudents: 0,
    totalStudents: a.targets.length,
    students: [],
  };

  if (base.statsLocked) return base;

  // Tra nhanh đề bài đã đóng băng theo mã ô
  const frozenById = new Map(
    a.groups.flatMap((g) =>
      g.blocks.map((b) => [b.id, b] as const),
    ),
  );

  const groupIds = a.groups.map((g) => g.id);

  const attempts =
    groupIds.length === 0
      ? []
      : await db.attempt.findMany({
          where: {
            groupId: { in: groupIds },
            submittedAt: { not: null },
          },
          orderBy: { submittedAt: "asc" },
          include: {
            blocks: {
              select: {
                groupBlockId: true,
                answersJson: true,
                correctCount: true,
                totalCount: true,
              },
            },
          },
        });

  const byStudent = new Map<number, StudentDetail>(
    a.targets.map((t) => [
      t.student.id,
      {
        studentId: t.student.id,
        username: t.student.username,
        doneBlocks: 0,
        totalBlocks: blockCount,
        correctSum: 0,
        totalSum: 0,
        attempts: [],
      },
    ]),
  );

  const blocksTouched = new Map<number, Set<number>>();

  for (const at of attempts) {
    const s = byStudent.get(at.studentId);
    // Học viên đã bị gỡ khỏi lớp hay khỏi đợt giao thì không hiện nữa
    if (!s) continue;

    for (const ab of at.blocks) {
      if (ab.groupBlockId == null) continue;
      const gb = frozenById.get(ab.groupBlockId);
      if (!gb) continue;

      const frozen = readFrozen(gb);
      const blockType = gb.blockType as BlockType;
      const answers = parseJson<BlockAnswers>(ab.answersJson, []);

      // Chấm lại để biết ĐÚNG SAI TỪNG CÂU. Bảng kết quả chỉ lưu tổng số câu
      // đúng, mà giáo viên mở ra là để xem học viên sai ở câu nào — lưu thêm
      // một cột nữa chỉ để phục vụ màn hình này thì không đáng, chấm lại từ
      // bài làm đã lưu cho ra đúng kết quả cũ.
      const regraded = gradeBlock(
        blockType,
        frozen.content,
        frozen.answerKey,
        answers,
      );

      s.attempts.push({
        attemptId: at.id,
        groupBlockId: ab.groupBlockId,
        blockType,
        sourceBlockId: gb.sourceBlockId,
        submittedAt: at.submittedAt ? at.submittedAt.toISOString() : null,
        durationSeconds: at.durationSeconds,
        endReason: at.endReason,
        correct: ab.correctCount ?? regraded.correct,
        total: ab.totalCount ?? regraded.total,
        content: frozen.content,
        answers,
        perQuestion: regraded.perQuestion,
      });

      s.correctSum += ab.correctCount ?? 0;
      s.totalSum += ab.totalCount ?? 0;

      let set = blocksTouched.get(at.studentId);
      if (!set) {
        set = new Set<number>();
        blocksTouched.set(at.studentId, set);
      }
      set.add(ab.groupBlockId);
    }
  }

  for (const [studentId, set] of blocksTouched) {
    const s = byStudent.get(studentId);
    if (s) s.doneBlocks = set.size;
  }

  const students = [...byStudent.values()].sort((x, y) =>
    x.username.localeCompare(y.username, "vi"),
  );

  return {
    ...base,
    doneStudents: students.filter((s) => s.attempts.length > 0).length,
    students,
  };
}
