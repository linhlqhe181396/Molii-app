// Xóa sạch dấu vết làm bài của một ô bài tập.
//
// Gọi khi admin SỬA NỘI DUNG hoặc XÓA một ô. Lý do: điểm số chỉ có nghĩa khi
// gắn với đúng đề bài sinh ra nó. Đề đổi rồi mà vẫn giữ điểm cũ thì bảng
// thống kê trông vẫn đầy đủ nhưng các con số nói về một đề bài không còn tồn
// tại — sai theo kiểu không ai nhìn ra.
//
// CỐ Ý KHÔNG gọi khi admin chỉ kéo ô sang chỗ khác, đổi kích thước hay đổi
// tiêu đề. Những thứ đó không đụng tới đề bài, xóa điểm của học viên vì một
// cú kéo chuột là quá đắt.

import "server-only";

import { db } from "./db";

export interface WipeSummary {
  attemptBlocks: number;
  attempts: number;
  drafts: number;
  assignedItems: number;
}

/**
 * Xóa mọi kết quả, bài làm dở và số lần đã làm liên quan tới một ô bài tập.
 *
 * Bọc trong một giao dịch: nửa chừng mà hỏng thì thà không xóa gì còn hơn để
 * lại một lượt làm không còn kết quả kèm theo.
 */
export async function wipeBlockResults(blockId: number): Promise<WipeSummary> {
  return db.$transaction(async (tx) => {
    // ── 1. Kết quả đã chấm ──
    const graded = await tx.attemptBlock.findMany({
      where: { exerciseBlockId: blockId },
      select: { attemptId: true },
    });
    const touchedAttemptIds = [...new Set(graded.map((g) => g.attemptId))];

    const removedBlocks = await tx.attemptBlock.deleteMany({
      where: { exerciseBlockId: blockId },
    });

    // Lượt làm nào không còn ô nào thì xóa nốt — một lượt rỗng chỉ làm sai
    // các phép đếm "số lượt đã nộp".
    let removedAttempts = 0;
    if (touchedAttemptIds.length > 0) {
      const survivors = await tx.attemptBlock.findMany({
        where: { attemptId: { in: touchedAttemptIds } },
        select: { attemptId: true },
        distinct: ["attemptId"],
      });
      const keep = new Set(survivors.map((s) => s.attemptId));
      const dead = touchedAttemptIds.filter((id) => !keep.has(id));
      if (dead.length > 0) {
        removedAttempts = (
          await tx.attempt.deleteMany({ where: { id: { in: dead } } })
        ).count;
      }
    }

    // ── 2. Bài đang làm dở ──
    const removedDrafts = await tx.answerDraft.deleteMany({
      where: { exerciseBlockId: blockId },
    });

    // ── 3. Dòng trong danh sách bài được giao ──
    const groupBlocks = await tx.assignmentGroupBlock.findMany({
      where: { sourceBlockId: blockId },
      select: { id: true },
    });
    const gbIds = groupBlocks.map((g) => g.id);

    let resetItems = 0;
    if (gbIds.length > 0) {
      const items = await tx.studentAssignedItem.findMany({
        where: { groupBlockId: { in: gbIds } },
        select: { id: true, removedReason: true },
      });

      // Lượt đang mở của những dòng này cũng phải biến mất, nếu không đồng hồ
      // vẫn chạy cho một ô bài tập không còn nội dung cũ nữa.
      if (items.length > 0) {
        await tx.attempt.deleteMany({
          where: { assignedItemId: { in: items.map((i) => i.id) } },
        });
      }

      resetItems = (
        await tx.studentAssignedItem.updateMany({
          where: { groupBlockId: { in: gbIds } },
          data: { attemptsUsed: 0, completedAt: null },
        })
      ).count;

      // Dòng nào đã rơi ra vì HẾT SỐ LẦN thì cho quay lại danh sách: số lần
      // vừa được đưa về 0 nên lý do đó không còn đúng nữa. Dòng rơi ra vì đủ
      // 30 dòng thì để yên — lý do đó không liên quan gì tới ô bài tập.
      const backIds = items
        .filter((i) => i.removedReason === "max_attempts")
        .map((i) => i.id);
      if (backIds.length > 0) {
        await tx.studentAssignedItem.updateMany({
          where: { id: { in: backIds } },
          data: { removedAt: null, removedReason: null },
        });
      }
    }

    return {
      attemptBlocks: removedBlocks.count,
      attempts: removedAttempts,
      drafts: removedDrafts.count,
      assignedItems: resetItems,
    };
  });
}
