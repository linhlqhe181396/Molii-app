import { notFound } from "next/navigation";
import AppHeader from "@/components/AppHeader";
import { sweepAbandonedAttempts } from "@/lib/assignedAttempts";
import { requireAdmin } from "@/lib/auth";
import { CAN, ROLE_LABELS } from "@/lib/roles";
import { listAssignments } from "@/lib/assignments";
import { getClassWithStudents } from "@/lib/classes";
import { db } from "@/lib/db";
import ClassView from "./ClassView";

export const metadata = { title: "Lớp học — Chinese Practice" };

export default async function ClassPage({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  const session = await requireAdmin();
  const { classId } = await params;
  const id = Number(classId);
  if (!Number.isInteger(id)) notFound();

  // Chấm nốt lượt bỏ dở của mọi học viên trước khi đếm "đã làm bao nhiêu"
  await sweepAbandonedAttempts();

  const cls = await getClassWithStudents(id);
  if (!cls) notFound();

  const [otherClasses, assignments] = await Promise.all([
    db.class.findMany({
      where: { id: { not: id } },
      orderBy: { name: "asc" },
      select: { name: true },
    }),
    listAssignments(id),
  ]);

  return (
    <>
      <AppHeader
        trail={[{ label: "home", href: "/admin" }, { label: cls.name }]}
        username={session.username}
        roleLabel={ROLE_LABELS[session.role]}
      />

      <main className="mx-auto max-w-[900px] px-6 py-8">
        <ClassView
          classId={cls.id}
          className={cls.name}
          students={cls.students.map((s) => ({
            id: s.id,
            username: s.username,
            displayName: s.displayName,
            createdAt: s.createdAt.toISOString(),
          }))}
          otherClassNames={otherClasses.map((c) => c.name)}
          assignments={assignments.map((a) => ({
            ...a,
            assignedAt: a.assignedAt.toISOString(),
            deadline: a.deadline ? a.deadline.toISOString() : null,
          }))}
          canDelete={CAN.deleteClass(session.role)}
        />
      </main>
    </>
  );
}
