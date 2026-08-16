import path from "node:path";
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getApiAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { MAX_MEDIA_BYTES, fileUrl, saveUploadedFile } from "@/lib/upload";

const ALLOWED: Record<string, string[]> = {
  image: [".png", ".jpg", ".jpeg", ".webp", ".gif"],
  audio: [".mp3", ".m4a", ".wav", ".ogg"],
};

/** Tải lên một file ảnh hoặc âm thanh dùng cho ô bài tập. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ bookId: string }> },
) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const { bookId } = await params;
  const id = Number(bookId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Mã giáo trình sai" }, { status: 400 });
  }

  const book = await db.book.findUnique({
    where: { id },
    select: { pdfPath: true },
  });
  if (!book) {
    return NextResponse.json({ error: "Không tìm thấy giáo trình" }, { status: 404 });
  }

  const form = await request.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const file = form.get("file");
  const kind = String(form.get("kind") ?? "");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Chưa chọn file" }, { status: 400 });
  }
  if (kind !== "image" && kind !== "audio") {
    return NextResponse.json({ error: "Loại file không hợp lệ" }, { status: 400 });
  }

  const ext = path.extname(file.name).toLowerCase();
  if (!ALLOWED[kind].includes(ext)) {
    return NextResponse.json(
      { error: `Chỉ nhận file ${ALLOWED[kind].join(", ")}` },
      { status: 400 },
    );
  }
  if (file.size > MAX_MEDIA_BYTES) {
    return NextResponse.json(
      { error: `File quá lớn. Giới hạn ${MAX_MEDIA_BYTES / 1024 / 1024}MB` },
      { status: 400 },
    );
  }

  // Để file cùng thư mục với giáo trình, để xóa giáo trình là dọn được hết
  const folder = path.posix.dirname(book.pdfPath);
  const relativePath = `${folder}/assets/${randomUUID()}${ext}`;

  await saveUploadedFile(file, relativePath);

  const asset = await db.mediaAsset.create({
    data: {
      kind,
      filePath: relativePath,
      originalName: file.name,
      mimeType: file.type || null,
      bytes: file.size,
      bookId: id,
    },
  });

  return NextResponse.json({
    ok: true,
    assetId: asset.id,
    url: fileUrl(asset.filePath),
    name: asset.originalName,
  });
}
