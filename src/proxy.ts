// Chặn người chưa đăng nhập ở tầng ngoài cùng, trước khi vào bất kỳ trang nào.
//
// TÊN FILE: từ Next.js 16, file này đổi tên từ "middleware.ts" thành
// "proxy.ts" và hàm xuất ra cũng đổi từ "middleware" thành "proxy".
// Dùng tên cũ vẫn chạy được nhưng sẽ hiện cảnh báo mỗi lần khởi động.
//
// Đây chỉ là lớp bảo vệ THỨ NHẤT, cốt để người chưa đăng nhập không nhìn
// thấy giao diện. Mọi trang và API vẫn phải tự kiểm tra quyền lần nữa bằng
// requireUser / requireAdmin. Không bao giờ chỉ dựa vào file này.

import { NextRequest, NextResponse } from "next/server";
import { CAN, homeFor } from "./lib/roles";
import { SESSION_COOKIE, verifySession } from "./lib/session";

/** Những đường dẫn ai cũng vào được. */
const PUBLIC_PATHS = ["/login", "/api/auth/login"];

function isPublic(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(p + "/"),
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);

  // Đã đăng nhập mà vào trang login → đẩy về trang chủ tương ứng
  if (session && pathname === "/login") {
    return NextResponse.redirect(new URL(homeFor(session.role), request.url));
  }

  if (isPublic(pathname)) {
    return NextResponse.next();
  }

  if (!session) {
    // API trả mã lỗi, trang thì chuyển hướng
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Học viên không được vào khu vực quản trị. Quản lý thì vào được, vì quản
  // lý có mọi quyền của quản trị viên.
  if (pathname.startsWith("/admin") && !CAN.enterAdminArea(session.role)) {
    return NextResponse.redirect(new URL("/home", request.url));
  }

  // Khu vực quản lý chỉ dành cho đúng một người
  if (pathname.startsWith("/manager") && !CAN.enterManagerArea(session.role)) {
    return NextResponse.redirect(
      new URL(CAN.enterAdminArea(session.role) ? "/admin" : "/home", request.url),
    );
  }

  return NextResponse.next();
}

export const config = {
  // Bỏ qua file tĩnh của Next và file worker của trình đọc PDF.
  // Riêng thư mục /uploads VẪN đi qua đây, vì đó là tài liệu của lớp học —
  // không nên để người ngoài tải về chỉ vì đoán đúng đường dẫn.
  //
  // ĐƯỜNG DẪN TẢI FILE LÊN CŨNG PHẢI BỎ QUA. Lớp chặn này chạy trước mọi
  // yêu cầu, và với yêu cầu mang theo cả một file mấy chục MB thì nó phải
  // cầm giữ dòng dữ liệu đó để chuyển tiếp — đủ để file ghi ra bị cắt cụt
  // hoặc hỏng cấu trúc. Không có nó ở đây cũng không mất an toàn: hàm xử lý
  // trong /api/books/file vẫn tự kiểm tra quyền quản trị ngay dòng đầu tiên.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|pdf.worker.min.mjs|api/books/file).*)",
  ],
};
