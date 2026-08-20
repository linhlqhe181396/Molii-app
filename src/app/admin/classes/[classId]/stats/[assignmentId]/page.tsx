import Link from "next/link";
import { notFound } from "next/navigation";
import AppHeader from "@/components/AppHeader";
import { sweepAbandonedAttempts } from "@/lib/assignedAttempts";
import { getAssignmentDetail } from "@/lib/assignmentDetail";
import { requireAdmin } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/roles";
import AssignmentDetailView from "./AssignmentDetailView";

export const metadata = { title: "Chi tiết bài giao — Chinese Practice" };

export default async function AssignmentDetailPage({
  params,
}: {
  params: Promise<{ classId: string; assignmentId: string }>;
}) {
  const session = await requireAdmin();
  const { classId, assignmentId } = await params;

  const cid = Number(classId);
  const aid = Number(assignmentId);
  if (!Number.isInteger(cid) || !Number.isInteger(aid)) notFound();

  // Chấm nốt lượt bỏ dở trước khi đọc, để con số vừa mở ra đã là con số đúng
  await sweepAbandonedAttempts();

  const detail = await getAssignmentDetail(aid);
  if (!detail || detail.classId !== cid) notFound();

  return (
    <>
      <AppHeader
        trail={[
          { label: "home", href: "/admin" },
          { label: detail.className, href: `/admin/classes/${cid}` },
          { label: "Thống kê", href: `/admin/classes/${cid}/stats` },
          { label: "Chi tiết" },
        ]}
        username={session.username}
        roleLabel={ROLE_LABELS[session.role]}
      />

      <main className="mx-auto max-w-[900px] space-y-5 px-6 py-8">
        <AssignmentDetailView detail={detail} />

        <Link
          href={`/admin/classes/${cid}/stats`}
          className="cp-btn cp-btn-ghost text-sm"
        >
          ← Về thống kê lớp
        </Link>
      </main>
    </>
  );
}
