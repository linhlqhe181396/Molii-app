import { NextRequest, NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { pageSignature } from "@/lib/pageSignature";

export const runtime = "nodejs";

/**
 * Trạng thái của trang giáo trình học viên đang mở.
 *
 * Học viên có thể ngồi trong một trang cả tiếng đồng hồ, trong lúc đó admin
 * vẫn sửa giáo trình. Trang đang mở là một tấm ảnh chụp lúc tải — không có
 * cách nào tự biết là nó đã cũ. Đường dẫn này để trang tự hỏi lại vài giây
 * một lần: "những thứ tôi đang hiển thị còn đúng không?"
 *
 * Cách tính dấu vân tay nằm trong src/lib/pageSignature.ts và ĐƯỢC DÙNG CHUNG
 * với lúc dựng trang cho học viên. Đó là điểm mấu chốt: mốc so sánh của trang
 * phải sinh ra từ đúng hàm này, nếu không sẽ có lúc hai bên tính khác nhau và
 * học viên bị báo "giáo trình vừa đổi" trong khi chẳng ai sửa gì.
 */
export async function GET(request: NextRequest) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const sp = request.nextUrl.searchParams;
  const bookId = Number(sp.get("bookId"));
  const tocEntryId = Number(sp.get("toc"));

  if (!Number.isInteger(bookId) || !Number.isInteger(tocEntryId)) {
    return NextResponse.json({ error: "Tham số sai" }, { status: 400 });
  }

  return NextResponse.json(await pageSignature(bookId, tocEntryId));
}
