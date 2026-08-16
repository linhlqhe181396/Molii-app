// Làm bài, chấm điểm và tự động lưu — phía máy chủ.

import "server-only";

import { db } from "./db";
import { gradeBlock } from "./grading";
import { parseJson, stringifyJson } from "./json";
import {
  BlockAnswerKey,
  BlockAnswers,
  BlockContent,
  BlockType,
  GradeResult,
  emptyAnswerKey,
  emptyContent,
} from "./types";

/** Bản nháp của bài làm tự do dùng khóa 0 (xem chú thích trong schema). */
const FREE_ATTEMPT_KEY = 0;

export interface BlockState {
  /** Bài làm đang dở, đã tự động lưu */
  draft: BlockAnswers | null;
  /** Số lần đã bấm chấm điểm ở ô này */
  attemptCount: number;
  /** Điểm cao nhất từ trước tới nay, gộp cả chế độ giao lẫn tự do */
  best: { correct: number; total: number } | null;
}

/**
 * Đọc trạng thái của một ô bài tập với một học viên cụ thể.
 *
 * Gọi khi học viên mở trang, để khôi phục lại bài đang làm dở và hiện điểm
 * cao nhất. KHÔNG trả về đáp án.
 */
export async function getBlockState(
  studentId: number,
  blockId: number,
): Promise<BlockState> {
  const [draftRow, attemptBlocks] = await Promise.all([
    db.answerDraft.findUnique({
      where: {
        studentId_exerciseBlockId_attemptKey: {
          studentId,
          exerciseBlockId: blockId,
          attemptKey: FREE_ATTEMPT_KEY,
        },
      },
    }),
    db.attemptBlock.findMany({
      where: { exerciseBlockId: blockId, attempt: { studentId } },
      select: { correctCount: true, totalCount: true },
    }),
  ]);

  let best: { correct: number; total: number } | null = null;
  for (const ab of attemptBlocks) {
    if (ab.correctCount == null || !ab.totalCount) continue;
    const ratio = ab.correctCount / ab.totalCount;
    if (!best || ratio > best.correct / best.total) {
      best = { correct: ab.correctCount, total: ab.totalCount };
    }
  }

  return {
    draft: draftRow ? parseJson<BlockAnswers>(draftRow.answersJson, []) : null,
    attemptCount: attemptBlocks.length,
    best,
  };
}

/** Ghi bản nháp. Gọi mỗi phút một lần trong lúc học viên đang làm. */
export async function saveDraft(
  studentId: number,
  blockId: number,
  answers: BlockAnswers,
): Promise<void> {
  await db.answerDraft.upsert({
    where: {
      studentId_exerciseBlockId_attemptKey: {
        studentId,
        exerciseBlockId: blockId,
        attemptKey: FREE_ATTEMPT_KEY,
      },
    },
    create: {
      studentId,
      exerciseBlockId: blockId,
      attemptKey: FREE_ATTEMPT_KEY,
      answersJson: stringifyJson(answers),
    },
    update: { answersJson: stringifyJson(answers) },
  });
}

/** Xóa bản nháp — học viên bấm nút Làm lại. */
export async function clearDraft(
  studentId: number,
  blockId: number,
): Promise<void> {
  await db.answerDraft.deleteMany({
    where: {
      studentId,
      exerciseBlockId: blockId,
      attemptKey: FREE_ATTEMPT_KEY,
    },
  });
}

export interface GradeOutcome extends GradeResult {
  best: { correct: number; total: number };
  attemptCount: number;
}

/**
 * Chấm một ô bài tập ở chế độ TỰ DO.
 *
 * Đáp án lấy từ cơ sở dữ liệu, không bao giờ lấy từ dữ liệu trình duyệt gửi
 * lên. Trình duyệt chỉ được gửi bài làm.
 *
 * Kết quả có được ghi lại thành một lượt làm, nhưng đánh dấu countsToStats
 * = false: bài làm tự do KHÔNG vào thống kê của giáo viên (quy tắc số 18).
 * Vẫn ghi lại vì cần nó để tính "điểm số cao nhất" (quy tắc số 19).
 */
export async function gradeFreeAttempt(
  studentId: number,
  blockId: number,
  answers: BlockAnswers,
): Promise<GradeOutcome | null> {
  const block = await db.exerciseBlock.findUnique({
    where: { id: blockId },
    select: {
      id: true,
      blockType: true,
      contentJson: true,
      answerKeyJson: true,
    },
  });
  if (!block) return null;

  const blockType = block.blockType as BlockType;
  const content = parseJson<BlockContent>(
    block.contentJson,
    emptyContent(blockType),
  );
  const answerKey = parseJson<BlockAnswerKey>(
    block.answerKeyJson,
    emptyAnswerKey(blockType),
  );

  const result = gradeBlock(blockType, content, answerKey, answers);

  // Ghi lại lượt làm. Bọc trong một giao dịch để không bao giờ có lượt làm
  // mà thiếu kết quả kèm theo.
  await db.$transaction(async (tx) => {
    const attempt = await tx.attempt.create({
      data: {
        studentId,
        mode: "free",
        submittedAt: new Date(),
        endReason: "submit",
        countsToStats: false,
      },
    });

    await tx.attemptBlock.create({
      data: {
        attemptId: attempt.id,
        exerciseBlockId: blockId,
        answersJson: stringifyJson(answers),
        correctCount: result.correct,
        totalCount: result.total,
        gradedAt: new Date(),
      },
    });
  });

  const state = await getBlockState(studentId, blockId);

  return {
    ...result,
    best: state.best ?? { correct: result.correct, total: result.total },
    attemptCount: state.attemptCount,
  };
}
