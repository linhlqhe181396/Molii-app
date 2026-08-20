import { NextRequest, NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { serveUploadedFile } from "@/lib/serveFile";

export const runtime = "nodejs";

/**
 * Tải một file đính kèm theo mã của nó.
 *
 * Trình duyệt chỉ giữ MÃ file trong nội dung ô bài tập, không giữ đường dẫn
 * thật. Nhờ vậy sau này đổi chỗ lưu file thì dữ liệu đã lưu không phải sửa.
 *
 * TRẢ THẲNG NỘI DUNG FILE, KHÔNG CHUYỂN HƯỚNG. Bản trước chuyển hướng sang
 * /api/files/..., và đó là một lỗi chỉ lộ ra khi chạy trong mạng nội bộ: câu
 * lệnh chuyển hướng bắt buộc phải ghi ra địa chỉ đầy đủ có tên máy chủ, mà
 * tên đó do máy chủ tự đoán từ yêu cầu. Đoán thành "localhost" là máy học
 * viên đi tìm file trên chính máy nó — nơi không có gì cả, nên ảnh và âm
 * thanh biến mất. Trên máy admin thì "localhost" đúng là máy chủ nên không
 * ai phát hiện ra.
 *
 * File giáo trình PDF và ảnh bìa không dính lỗi này vì chúng dùng đường dẫn
 * tương đối /api/files/... ngay từ đầu, không qua bước chuyển hướng nào.
 */
export async function GET(
  request: NextRequest,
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
    console.warn(`[assets] không có file mang mã ${id} trong cơ sở dữ liệu`);
    return NextResponse.json({ error: "Không tìm thấy file" }, { status: 404 });
  }

  return serveUploadedFile(request, asset.filePath);
}
