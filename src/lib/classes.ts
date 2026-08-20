// Quản lý lớp học và học viên.

import "server-only";

import { db } from "./db";
import { hashPassword } from "./auth";

export interface ClassStudent {
  id: number;
  username: string;
  displayName: string | null;
  isActive: boolean;
  createdAt: Date;
}

export async function getClassWithStudents(classId: number) {
  return db.class.findUnique({
    where: { id: classId },
    include: {
      students: {
        where: { role: "student", deletedAt: null },
        orderBy: { username: "asc" },
        select: {
          id: true,
          username: true,
          displayName: true,
          isActive: true,
          createdAt: true,
        },
      },
    },
  });
}

/**
 * Thêm học viên vào lớp.
 *
 * Username đã tồn tại thì KHÔNG tạo mới cũng không đổi mật khẩu — chỉ chuyển
 * học viên đó sang lớp này. Nếu lặng lẽ đổi mật khẩu, giáo viên gõ trùng tên
 * một học viên cũ sẽ vô tình khóa họ ra ngoài mà không ai biết.
 */
export async function addStudentToClass(
  classId: number,
  username: string,
  password: string,
  createdById: number,
): Promise<{ ok: true; created: boolean } | { ok: false; error: string }> {
  const name = username.trim();
  if (!name) return { ok: false, error: "Chưa nhập tên tài khoản" };

  const existing = await db.user.findUnique({ where: { username: name } });

  if (existing) {
    if (existing.role === "admin") {
      return {
        ok: false,
        error: `"${name}" là tài khoản quản trị, không xếp vào lớp được`,
      };
    }
    if (existing.classId === classId) {
      return { ok: false, error: `"${name}" đã có trong lớp này rồi` };
    }

    // Học viên đang ở lớp khác — chuyển lớp là thao tác xóa sạch dữ liệu cũ,
    // không được làm ngầm ở đây. Bắt giáo viên dùng đúng chức năng Chuyển lớp.
    if (existing.classId !== null) {
      const oldClass = await db.class.findUnique({
        where: { id: existing.classId },
        select: { name: true },
      });
      return {
        ok: false,
        error:
          `"${name}" đang thuộc lớp "${oldClass?.name ?? "khác"}". ` +
          "Dùng chức năng Chuyển lớp ở lớp đó, vì chuyển lớp sẽ xóa toàn bộ " +
          "bài đã giao và thống kê cũ của học viên này.",
      };
    }

    await db.user.update({ where: { id: existing.id }, data: { classId } });
    return { ok: true, created: false };
  }

  if (password.length < 4) {
    return { ok: false, error: "Mật khẩu phải từ 4 ký tự trở lên" };
  }

  await db.user.create({
    data: {
      username: name,
      passwordHash: await hashPassword(password),
      // Bản đọc được, để tra lại khi học viên quên mật khẩu
      passwordPlain: password,
      role: "student",
      displayName: name,
      classId,
      createdById,
    },
  });

  return { ok: true, created: true };
}

/** Gỡ học viên khỏi lớp. Tài khoản vẫn còn, chỉ là không thuộc lớp nào. */
export async function removeStudentsFromClass(
  studentIds: number[],
): Promise<void> {
  await db.user.updateMany({
    where: { id: { in: studentIds }, role: "student", deletedAt: null },
    data: { classId: null },
  });
}

/**
 * Chuyển học viên sang lớp khác.
 *
 * Quy tắc số 4: học viên sang lớp mới được coi như người mới — TOÀN BỘ bài
 * đã giao và thống kê ở lớp cũ bị xóa. Đây là thao tác không hoàn tác được,
 * giao diện phải cảnh báo rõ trước khi gọi.
 *
 * Ghi chú và tiến độ đọc sách KHÔNG bị xóa: chúng gắn với học viên và giáo
 * trình, không gắn với lớp.
 */
export async function moveStudentsToClass(
  studentIds: number[],
  targetClassId: number,
): Promise<void> {
  await db.$transaction(async (tx) => {
    for (const studentId of studentIds) {
      const student = await tx.user.findUnique({
        where: { id: studentId },
        select: { classId: true },
      });
      if (!student || student.classId === null) continue;
      if (student.classId === targetClassId) continue;

      const oldClassId = student.classId;

      // Các nhóm bài giao thuộc lớp cũ
      const groups = await tx.assignmentGroup.findMany({
        where: { assignment: { classId: oldClassId } },
        select: { id: true },
      });
      const groupIds = groups.map((g) => g.id);

      if (groupIds.length > 0) {
        // Xóa lượt làm — kéo theo kết quả từng ô nhờ ràng buộc xóa dây chuyền
        await tx.attempt.deleteMany({
          where: { studentId, groupId: { in: groupIds } },
        });

        const groupBlocks = await tx.assignmentGroupBlock.findMany({
          where: { groupId: { in: groupIds } },
          select: { id: true },
        });

        await tx.studentAssignedItem.deleteMany({
          where: {
            studentId,
            groupBlockId: { in: groupBlocks.map((b) => b.id) },
          },
        });
      }

      await tx.assignmentTarget.deleteMany({
        where: { studentId, assignment: { classId: oldClassId } },
      });

      await tx.user.update({
        where: { id: studentId },
        data: { classId: targetClassId },
      });
    }
  });
}
