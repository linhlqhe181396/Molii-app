import { redirect } from "next/navigation";
import { homeFor } from "@/lib/roles";
import { getSession } from "@/lib/session";

// Trang gốc không hiển thị gì, chỉ đưa người dùng tới đúng nơi.
export default async function RootPage() {
  const session = await getSession();

  if (!session) redirect("/login");
  redirect(homeFor(session.role));
}
