import AppHeader from "@/components/AppHeader";
import { requireAdmin } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/roles";
import NewClassForm from "./NewClassForm";

export const metadata = { title: "Thêm lớp — Chinese Practice" };

export default async function NewClassPage() {
  const session = await requireAdmin();

  return (
    <>
      <AppHeader
        trail={[{ label: "home", href: "/admin" }, { label: "Thêm lớp" }]}
        username={session.username}
        roleLabel={ROLE_LABELS[session.role]}
      />
      <main className="mx-auto max-w-[560px] px-6 py-10">
        <NewClassForm />
      </main>
    </>
  );
}
