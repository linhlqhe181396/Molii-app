// Thống kê lớp học.
//
// Quy tắc số 18: chỉ tính những lượt làm bài ĐƯỢC GIAO. Học viên tự vào
// giáo trình luyện tập bao nhiêu cũng không lọt vào đây — cột countsToStats
// trong bảng lượt làm là chốt chặn.

import "server-only";

import { db } from "./db";

export interface StudentStat {
  studentId: number;
  username: string;
  /** Số ô bài tập còn hiện trong danh sách được giao */
  assignedCount: number;
  /** Số ô đã làm xong */
  doneCount: number;
  /** Tổng số câu đúng, cộng dồn các lượt đã nộp */
  correctSum: number;
  /** Tổng số câu, cộng dồn các lượt đã nộp */
  totalSum: number;
  /** Số lượt đã nộp */
  attemptCount: number;
  /** Thời gian làm trung bình mỗi lượt, tính bằng giây */
  avgSeconds: number | null;
}

export async function getClassStats(classId: number): Promise<StudentStat[]> {
  const students = await db.user.findMany({
    where: { classId, role: "student", deletedAt: null },
    orderBy: { username: "asc" },
    select: { id: true, username: true },
  });

  if (students.length === 0) return [];

  const studentIds = students.map((s) => s.id);

  // Đợt giao nào có người tạo đã bị xóa thì thống kê bị KHÓA — không được
  // đưa vào bất kỳ con số nào ở đây. Điều kiện này phải lặp lại ở cả hai
  // truy vấn bên dưới, vì bỏ sót một chỗ là con số hiện ra sai lệch mà nhìn
  // vẫn thấy hợp lý.
  const liveAssignment = {
    is: { classId, createdBy: { is: { deletedAt: null } } },
  };

  const [items, attempts] = await Promise.all([
    db.studentAssignedItem.findMany({
      where: {
        studentId: { in: studentIds },
        removedAt: null,
        groupBlock: { is: { group: { is: { assignment: liveAssignment } } } },
      },
      select: { studentId: true, completedAt: true },
    }),
    db.attempt.findMany({
      where: {
        studentId: { in: studentIds },
        countsToStats: true,
        submittedAt: { not: null },
        group: { is: { assignment: liveAssignment } },
      },
      select: {
        studentId: true,
        durationSeconds: true,
        blocks: { select: { correctCount: true, totalCount: true } },
      },
    }),
  ]);

  const stat = new Map<number, StudentStat>(
    students.map((s) => [
      s.id,
      {
        studentId: s.id,
        username: s.username,
        assignedCount: 0,
        doneCount: 0,
        correctSum: 0,
        totalSum: 0,
        attemptCount: 0,
        avgSeconds: null,
      },
    ]),
  );

  for (const it of items) {
    const s = stat.get(it.studentId);
    if (!s) continue;
    s.assignedCount++;
    if (it.completedAt) s.doneCount++;
  }

  // Cộng thời gian riêng để còn chia trung bình, và chỉ chia cho những lượt
  // thật sự có số giây — lượt bị bỏ dở không có thời gian, tính vào sẽ kéo
  // trung bình xuống sai.
  const durSum = new Map<number, number>();
  const durCount = new Map<number, number>();

  for (const a of attempts) {
    const s = stat.get(a.studentId);
    if (!s) continue;
    s.attemptCount++;
    for (const b of a.blocks) {
      s.correctSum += b.correctCount ?? 0;
      s.totalSum += b.totalCount ?? 0;
    }
    if (a.durationSeconds != null) {
      durSum.set(a.studentId, (durSum.get(a.studentId) ?? 0) + a.durationSeconds);
      durCount.set(a.studentId, (durCount.get(a.studentId) ?? 0) + 1);
    }
  }

  for (const s of stat.values()) {
    const n = durCount.get(s.studentId) ?? 0;
    s.avgSeconds = n > 0 ? Math.round((durSum.get(s.studentId) ?? 0) / n) : null;
  }

  return [...stat.values()];
}
