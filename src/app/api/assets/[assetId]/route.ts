import { NextRequest, NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fileUrl } from "@/lib/upload";

/**
 * Chuyển tiếp từ mã file sang đường dẫn thật.
 *
 * Trình duyệt chỉ giữ mã file trong nội dung ô bài tập, nhờ vậy nội dung ô
 * bài tập không phụ thuộc vào chỗ lưu file. Sau này đổi sang lưu trên dịch
 * vụ đám mây thì chỉ sửa hàm fileUrl, không phải sửa dữ liệu đã lưu.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ assetId: string }> },
) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const { assetId } = await params;
  const id = Number(assetId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã file sai" }, { status: 400 });
  }

  const asset = await db.mediaAsset.findUnique({
    where: { id },
    select: { filePath: true },
  });
  if (!asset) {
    return NextResponse.json({ error: "Không tìm thấy file" }, { status: 404 });
  }

  // Chuyển hướng sang đường dẫn phục vụ file thật, nơi đã xử lý sẵn việc tua
  // giữa file cho trình phát âm thanh.
  return NextResponse.redirect(new URL(fileUrl(asset.filePath), _request.url));
}
