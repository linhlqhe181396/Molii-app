import AppHeader from "@/components/AppHeader";
import { requireAdmin } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/roles";
import { db } from "@/lib/db";
import AdminsView from "./AdminsView";

export const metadata = { title: "Quản trị viên — Chinese Practice" };

export default async function AdminsPage() {
  const session = await requireAdmin();

  const admins = await db.user.findMany({
    where: { role: "admin", deletedAt: null },
    orderBy: { username: "asc" },
    select: { id: true, username: true, createdAt: true },
  });

  return (
    <>
      <AppHeader
        trail={[{ label: "home", href: "/admin" }, { label: "Quản trị viên" }]}
        username={session.username}
        roleLabel={ROLE_LABELS[session.role]}
      />

      <main className="mx-auto max-w-[720px] px-6 py-8">
        <AdminsView
          admins={admins.map((a) => ({
            id: a.id,
            username: a.username,
            createdAt: a.createdAt.toISOString(),
          }))}
          currentUsername={session.username}
        />
      </main>
    </>
  );
}
