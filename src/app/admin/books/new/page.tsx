import AppHeader from "@/components/AppHeader";
import { requireAdmin } from "@/lib/auth";
import UploadBookForm from "./UploadBookForm";

export const metadata = { title: "Thêm giáo trình — Chinese Practice" };

export default async function NewBookPage() {
  const session = await requireAdmin();

  return (
    <>
      <AppHeader
        trail={[
          { label: "home", href: "/admin" },
          { label: "Thêm giáo trình" },
        ]}
        username={session.username}
        roleLabel="Quản trị viên"
      />
      <main className="mx-auto max-w-[880px] px-6 py-8">
        <h1 className="mb-6 text-lg font-semibold">Thêm giáo trình</h1>
        <UploadBookForm />
      </main>
    </>
  );
}
