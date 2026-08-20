// Chế độ LÀM BÀI ĐƯỢC GIAO.
//
// Khác chế độ tự do ở bốn điểm, và cả bốn đều phải do MÁY CHỦ giữ:
//
//   1. Có đồng hồ đếm ngược. Đồng hồ chạy theo giờ máy chủ, không theo giờ
//      trình duyệt — nếu tin trình duyệt thì chỉnh lại đồng hồ máy tính là
//      xong bài.
//   2. Có giới hạn số lần làm.
//   3. Kết quả vào thống kê của giáo viên.
//   4. Đề bài lấy từ BẢN ĐÃ ĐÓNG BĂNG lúc giao, không lấy ô bài tập hiện tại.
//      Admin sửa hay xóa ô gốc về sau cũng không ảnh hưởng bài đang làm.
//
// MỘT LƯỢT KẾT THÚC KHI NÀO — đúng ba trường hợp đã thống nhất:
//
//   • Học viên bấm "Chấm điểm"            → endReason 'submit'
//   • Hết giờ                              → endReason 'timeout'
//   • Thoát ra / mất mạng / đóng trình duyệt → endReason 'abandoned'
//
// Trường hợp thứ ba không có tín hiệu nào đáng tin từ trình duyệt (đóng máy
// đột ngột thì chẳng gửi được gì), nên xử lý bằng cách QUÉT LẠI: mỗi lần có
// ai đó đọc dữ liệu liên quan, những lượt đã quá hạn hoặc nằm im quá lâu sẽ
// được chấm nốt dựa trên bản nháp gần nhất. Không cần tác vụ nền.
//
// CHUYỂN SANG Ô KHÁC KHÔNG LÀM DỪNG LƯỢT CŨ. Học viên mở ô B trong lúc ô A
// còn dở thì cả hai lượt cùng chạy, mỗi lượt một đồng hồ riêng. Đây là lý do
// mỗi lượt phải gắn với MỘT DÒNG trong danh sách bài được giao chứ không phải
// với cả nhóm.

import "server-only";

import { readFrozen } from "./assignments";
import { db } from "./db";
import { gradeBlock } from "./grading";
import { parseJson, stringifyJson } from "./json";
import { BlockAnswers, BlockType, GradeResult } from "./types";

/**
 * Nằm im bao lâu thì coi như đã thoát.
 *
 * Chỉ dùng cho lượt KHÔNG giới hạn thời gian — có giới hạn thì cứ hết giờ là
 * chốt. Ba mươi phút đủ rộng để học viên suy nghĩ hay đi uống nước mà chưa bị
 * tính là bỏ dở, và đủ hẹp để giáo viên không phải chờ tới hôm sau mới thấy
 * kết quả của người đã tắt máy.
 */
const IDLE_LIMIT_MS = 30 * 60 * 1000;

export interface AssignedState {
  itemId: number;
  /** Ô bài tập gốc trong giáo trình — null nếu đã bị admin xóa */
  sourceBlockId: number | null;
  blockType: BlockType;

  attemptsUsed: number;
  maxAttempts: number | null;
  timeLimitSeconds: number | null;

  /** Lượt đang mở, nếu có */
  attemptId: number | null;
  /** Số giây còn lại của lượt đang mở. null = không giới hạn thời gian */
  remainingSeconds: number | null;
  /** Bài làm dở của lượt đang mở */
  draft: BlockAnswers | null;

  /** Hết lượt rồi thì không mở lượt mới được nữa */
  outOfAttempts: boolean;
  /** Đã quá hạn nộp của cả đợt giao */
  pastDeadline: boolean;

  /** Kết quả của lượt gần nhất đã chấm */
  lastResult: { correct: number; total: number } | null;
}

type ItemWithEverything = NonNullable<
  Awaited<ReturnType<typeof loadItem>>
>;

async function loadItem(studentId: number, itemId: number) {
  return db.studentAssignedItem.findFirst({
    // studentId nằm trong điều kiện tìm, không phải kiểm tra sau: học viên
    // đoán đúng số của người khác cũng không đọc được gì.
    where: { id: itemId, studentId },
    include: {
      groupBlock: {
        include: {
          group: { include: { assignment: true } },
          sourceBlock: { select: { id: true } },
        },
      },
    },
  });
}

/** Lượt đang mở của một dòng bài được giao, nếu có. */
async function openAttempt(itemId: number) {
  return db.attempt.findFirst({
    where: { assignedItemId: itemId, submittedAt: null },
    orderBy: { startedAt: "desc" },
  });
}

function remainingSeconds(expiresAt: Date | null): number | null {
  if (!expiresAt) return null;
  return Math.max(0, Math.round((expiresAt.getTime() - Date.now()) / 1000));
}

// ─────────────────────────────────────────────────────────────
// Chấm và chốt một lượt
// ─────────────────────────────────────────────────────────────

/**
 * Chấm bài rồi đóng lượt lại.
 *
 * Gọi được nhiều lần mà không sợ hỏng: lượt đã đóng thì lần gọi sau không làm
 * gì. Cần vậy vì hai đường có thể cùng chốt một lượt — học viên bấm Chấm điểm
 * đúng lúc đồng hồ chạy hết.
 *
 * `answers` để trống thì lấy bản nháp đã tự động lưu. Đó chính là cách những
 * lượt bị bỏ dở được chấm.
 */
export async function finishAttempt(
  attemptId: number,
  endReason: "submit" | "timeout" | "abandoned",
  answers?: BlockAnswers,
): Promise<GradeResult | null> {
  const attempt = await db.attempt.findUnique({
    where: { id: attemptId },
    include: {
      assignedItem: {
        include: {
          groupBlock: {
            include: { group: true, sourceBlock: { select: { id: true } } },
          },
        },
      },
    },
  });

  if (!attempt || attempt.submittedAt || !attempt.assignedItem) return null;

  const item = attempt.assignedItem;
  const gb = item.groupBlock;

  // Đề bài và đáp án lấy từ BẢN ĐÓNG BĂNG lúc giao (quy tắc số 21)
  const frozen = readFrozen(gb);
  const blockType = gb.blockType as BlockType;

  let finalAnswers = answers;
  if (!finalAnswers) {
    const draft = await db.answerDraft.findFirst({
      where: { studentId: attempt.studentId, attemptKey: attempt.id },
    });
    finalAnswers = draft
      ? parseJson<BlockAnswers>(draft.answersJson, [])
      : [];
  }

  const result = gradeBlock(
    blockType,
    frozen.content,
    frozen.answerKey,
    finalAnswers,
  );

  const now = new Date();
  const durationSeconds = Math.max(
    0,
    Math.round((now.getTime() - attempt.startedAt.getTime()) / 1000),
  );

  const attemptsUsed = item.attemptsUsed + 1;
  const max = gb.group.maxAttempts;
  const usedUp = max != null && attemptsUsed >= max;

  await db.$transaction(async (tx) => {
    // Khóa lại bằng chính điều kiện submittedAt: nếu một đường khác vừa chốt
    // xong lượt này thì updateMany đụng 0 dòng và ta dừng ở đây.
    const closed = await tx.attempt.updateMany({
      where: { id: attempt.id, submittedAt: null },
      data: { submittedAt: now, endReason, durationSeconds },
    });
    if (closed.count === 0) return;

    await tx.attemptBlock.create({
      data: {
        attemptId: attempt.id,
        // Cả hai cùng điền: sourceBlockId để gộp chung "điểm cao nhất" với
        // bài tự do, groupBlockId để thống kê biết thuộc đợt giao nào.
        exerciseBlockId: gb.sourceBlock?.id ?? null,
        groupBlockId: gb.id,
        answersJson: stringifyJson(finalAnswers),
        correctCount: result.correct,
        totalCount: result.total,
        gradedAt: now,
      },
    });

    await tx.studentAssignedItem.update({
      where: { id: item.id },
      data: {
        attemptsUsed,
        completedAt: now,
        // Hết số lần cho phép thì dòng này rời khỏi danh sách của học viên,
        // và ô bài tập trong giáo trình quay về chế độ tự do (quy tắc số 16).
        ...(usedUp
          ? { removedAt: now, removedReason: "max_attempts" }
          : {}),
      },
    });

    await tx.answerDraft.deleteMany({
      where: { studentId: attempt.studentId, attemptKey: attempt.id },
    });
  });

  return result;
}

// ─────────────────────────────────────────────────────────────
// Quét những lượt bỏ dở
// ─────────────────────────────────────────────────────────────

/**
 * Chốt những lượt đã hết giờ hoặc nằm im quá lâu.
 *
 * Gọi ở đầu mọi chỗ có đọc dữ liệu lượt làm: trang chủ học viên, trạng thái ô
 * bài tập, màn hình thống kê. Nhờ vậy chưa cần tác vụ nền vẫn đúng — chậm
 * nhất là tới lúc có người mở màn hình liên quan.
 *
 * @param studentId chỉ quét của một học viên; bỏ trống thì quét tất cả
 */
export async function sweepAbandonedAttempts(
  studentId?: number,
): Promise<number> {
  const now = new Date();
  const idleBefore = new Date(now.getTime() - IDLE_LIMIT_MS);

  const stale = await db.attempt.findMany({
    where: {
      mode: "assigned",
      submittedAt: null,
      ...(studentId ? { studentId } : {}),
      OR: [
        // Hết giờ
        { expiresAt: { not: null, lte: now } },
        // Không giới hạn giờ, nhưng đã nằm im quá lâu
        { expiresAt: null, startedAt: { lte: idleBefore } },
      ],
    },
    select: { id: true, expiresAt: true },
  });

  let done = 0;
  for (const a of stale) {
    const reason = a.expiresAt ? "timeout" : "abandoned";
    const r = await finishAttempt(a.id, reason);
    if (r) done++;
  }

  if (done > 0) {
    console.log(`[bài giao] đã chấm nốt ${done} lượt bỏ dở`);
  }

  return done;
}

// ─────────────────────────────────────────────────────────────
// Mở lượt và đọc trạng thái
// ─────────────────────────────────────────────────────────────

function buildState(
  item: ItemWithEverything,
  attempt: { id: number; expiresAt: Date | null } | null,
  draft: BlockAnswers | null,
  lastResult: { correct: number; total: number } | null,
): AssignedState {
  const group = item.groupBlock.group;
  const deadline = group.assignment.deadline;

  return {
    itemId: item.id,
    sourceBlockId: item.groupBlock.sourceBlock?.id ?? null,
    blockType: item.groupBlock.blockType as BlockType,
    attemptsUsed: item.attemptsUsed,
    maxAttempts: group.maxAttempts,
    timeLimitSeconds: group.timeLimitSeconds,
    attemptId: attempt?.id ?? null,
    remainingSeconds: attempt ? remainingSeconds(attempt.expiresAt) : null,
    draft,
    outOfAttempts:
      group.maxAttempts != null && item.attemptsUsed >= group.maxAttempts,
    pastDeadline: deadline != null && deadline.getTime() <= Date.now(),
    lastResult,
  };
}

async function lastResultOf(
  itemId: number,
): Promise<{ correct: number; total: number } | null> {
  const row = await db.attemptBlock.findFirst({
    where: { attempt: { assignedItemId: itemId, submittedAt: { not: null } } },
    orderBy: { id: "desc" },
    select: { correctCount: true, totalCount: true },
  });
  if (!row || row.correctCount == null || row.totalCount == null) return null;
  return { correct: row.correctCount, total: row.totalCount };
}

/** Đọc trạng thái mà KHÔNG mở lượt mới. */
export async function getAssignedState(
  studentId: number,
  itemId: number,
): Promise<AssignedState | null> {
  await sweepAbandonedAttempts(studentId);

  const item = await loadItem(studentId, itemId);
  if (!item) return null;

  const attempt = await openAttempt(itemId);
  const draft = attempt
    ? await db.answerDraft.findFirst({
        where: { studentId, attemptKey: attempt.id },
      })
    : null;

  return buildState(
    item,
    attempt,
    draft ? parseJson<BlockAnswers>(draft.answersJson, []) : null,
    await lastResultOf(itemId),
  );
}

export type StartResult =
  | { ok: true; state: AssignedState }
  | { ok: false; error: string; state: AssignedState | null };

/**
 * Bắt đầu một lượt làm bài được giao.
 *
 * ĐANG CÓ LƯỢT MỞ THÌ TRẢ VỀ ĐÚNG LƯỢT ĐÓ, không mở lượt mới và không gia hạn
 * đồng hồ. Học viên thoát ra vào lại, hay mở hai thẻ trình duyệt, đều phải
 * thấy cùng một đồng hồ đang chạy tiếp — nếu mỗi lần mở trang lại cấp thêm
 * thời gian thì giới hạn thời gian thành vô nghĩa.
 *
 * MỞ LƯỢT MỚI THÌ XÓA SẠCH BÀI LÀM CŨ của ô đó, kể cả bài đã làm ở chế độ tự
 * do trước đây (quy tắc ở mục 4.4 của bản đặc tả). Học viên vào làm bài được
 * giao là bắt đầu từ tờ giấy trắng.
 */
export async function startAssignedAttempt(
  studentId: number,
  itemId: number,
): Promise<StartResult> {
  await sweepAbandonedAttempts(studentId);

  const item = await loadItem(studentId, itemId);
  if (!item) {
    return { ok: false, error: "Không tìm thấy bài được giao này", state: null };
  }

  const group = item.groupBlock.group;
  const existing = await openAttempt(itemId);

  if (existing) {
    const draft = await db.answerDraft.findFirst({
      where: { studentId, attemptKey: existing.id },
    });
    return {
      ok: true,
      state: buildState(
        item,
        existing,
        draft ? parseJson<BlockAnswers>(draft.answersJson, []) : null,
        await lastResultOf(itemId),
      ),
    };
  }

  const base = buildState(item, null, null, await lastResultOf(itemId));

  if (base.pastDeadline) {
    return { ok: false, error: "Đã quá hạn nộp bài này", state: base };
  }
  if (base.outOfAttempts) {
    return {
      ok: false,
      error: "Đã hết số lần làm cho phép",
      state: base,
    };
  }
  if (item.removedAt) {
    return {
      ok: false,
      error: "Bài này không còn trong danh sách được giao",
      state: base,
    };
  }

  const startedAt = new Date();
  const expiresAt =
    group.timeLimitSeconds != null
      ? new Date(startedAt.getTime() + group.timeLimitSeconds * 1000)
      : null;

  const attempt = await db.$transaction(async (tx) => {
    const created = await tx.attempt.create({
      data: {
        studentId,
        mode: "assigned",
        groupId: group.id,
        assignedItemId: item.id,
        startedAt,
        expiresAt,
        countsToStats: true,
      },
    });

    // Xóa bài làm cũ của ô này ở chế độ TỰ DO (khóa 0), để ô hiện ra trắng
    // tinh. Cố ý chỉ xóa khóa 0: bản nháp của các lượt giao khác đang mở —
    // hiếm, nhưng có thể xảy ra khi hai đợt giao cùng chứa một ô — phải để
    // yên, xóa nhầm là làm mất bài người ta đang làm dở.
    const sourceId = item.groupBlock.sourceBlock?.id;
    if (sourceId) {
      await tx.answerDraft.deleteMany({
        where: { studentId, exerciseBlockId: sourceId, attemptKey: 0 },
      });
    }

    return created;
  });

  return {
    ok: true,
    state: buildState(item, attempt, null, base.lastResult),
  };
}

/** Ghi bản nháp của lượt đang mở. Một phút một lần. */
export async function saveAssignedDraft(
  studentId: number,
  itemId: number,
  answers: BlockAnswers,
): Promise<boolean> {
  const item = await loadItem(studentId, itemId);
  if (!item) return false;

  const attempt = await openAttempt(itemId);
  if (!attempt) return false;

  const sourceId = item.groupBlock.sourceBlock?.id;
  if (!sourceId) return false;

  await db.answerDraft.upsert({
    where: {
      studentId_exerciseBlockId_attemptKey: {
        studentId,
        exerciseBlockId: sourceId,
        attemptKey: attempt.id,
      },
    },
    create: {
      studentId,
      exerciseBlockId: sourceId,
      attemptKey: attempt.id,
      answersJson: stringifyJson(answers),
    },
    update: { answersJson: stringifyJson(answers) },
  });

  return true;
}

export type SubmitResult =
  | { ok: true; result: GradeResult; state: AssignedState }
  | { ok: false; error: string };

/** Học viên bấm "Chấm điểm". */
export async function submitAssignedAttempt(
  studentId: number,
  itemId: number,
  answers: BlockAnswers,
): Promise<SubmitResult> {
  const item = await loadItem(studentId, itemId);
  if (!item) return { ok: false, error: "Không tìm thấy bài được giao này" };

  const attempt = await openAttempt(itemId);
  if (!attempt) {
    return {
      ok: false,
      error: "Lượt làm này đã kết thúc. Tải lại trang để xem kết quả.",
    };
  }

  // Hết giờ rồi mới bấm thì vẫn chấm, nhưng ghi đúng lý do kết thúc là hết
  // giờ chứ không phải nộp bài — và bài làm lấy từ bản nháp lúc còn giờ.
  const overtime =
    attempt.expiresAt != null && attempt.expiresAt.getTime() <= Date.now();

  const result = await finishAttempt(
    attempt.id,
    overtime ? "timeout" : "submit",
    overtime ? undefined : answers,
  );

  if (!result) {
    return {
      ok: false,
      error: "Lượt làm này vừa được chấm bằng đường khác. Tải lại trang.",
    };
  }

  const state = await getAssignedState(studentId, itemId);
  if (!state) return { ok: false, error: "Không đọc được trạng thái" };

  return { ok: true, result, state };
}
