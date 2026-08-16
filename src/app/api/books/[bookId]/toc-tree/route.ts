import { NextRequest, NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { getPageOwners, getTocTree } from "@/lib/toc";

/**
 * Đọc lại mục lục sau mỗi lần sửa.
 *
 * Trình soạn mục lục gọi đường dẫn này thay vì tự tính lại ở trình duyệt,
 * để những gì hiển thị luôn khớp với dữ liệu thật trong cơ sở dữ liệu.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ bookId: string }> },
) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const { bookId } = await params;
  const id = Number(bookId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã giáo trình sai" }, { status: 400 });
  }

  const [tree, owners] = await Promise.all([getTocTree(id), getPageOwners(id)]);

  return NextResponse.json({ tree, owners });
}
