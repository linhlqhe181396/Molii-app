// Phục vụ file giáo trình, âm thanh, ảnh cho người đã đăng nhập.
//
// Mọi yêu cầu đều đi qua proxy.ts trước nên người chưa đăng nhập không tới
// được đây. Vẫn kiểm tra lại lần nữa cho chắc — không bao giờ dựa vào một
// lớp bảo vệ duy nhất.
//
// Phần đọc file và tải từng đoạn nằm ở src/lib/serveFile.ts, dùng chung với
// /api/assets/:id.

import { NextRequest, NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { serveUploadedFile } from "@/lib/serveFile";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const { path: segments } = await params;
  return serveUploadedFile(request, segments.join("/"));
}
