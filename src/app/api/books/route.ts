import { NextRequest, NextResponse } from "next/server";
import { getApiAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  MAX_PDF_BYTES,
  isPdf,
  newBookFolder,
  saveUploadedFile,
} from "@/lib/upload";

/**
 * Tạo giáo trình mới từ file PDF.
 *
 * Số trang và ảnh bìa do TRÌNH DUYỆT tính rồi gửi lên, không phải máy chủ
 * tự đọc file PDF. Lý do: trình duyệt đã mở file bằng pdf.js để xem trước
 * rồi, nên lấy sẵn luôn; nếu để máy chủ tự đọc thì phải cài thêm một thư
 * viện đọc PDF cho Node chỉ để làm đúng hai việc này.
 *
 * Chỉ admin gọi được, và số trang sai cũng không gây hại gì ngoài việc
 * hiển thị nhầm, nên tin dữ liệu từ trình duyệt ở đây là chấp nhận được.
 */
export async function POST(request: NextRequest) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const pdf = form.get("pdf");
  const cover = form.get("cover");
  const title = String(form.get("title") ?? "").trim();
  const pageCount = Number(form.get("pageCount") ?? 0);

  if (!(pdf instanceof File)) {
    return NextResponse.json({ error: "Chưa chọn file PDF" }, { status: 400 });
  }
  if (!isPdf(pdf)) {
    return NextResponse.json(
      { error: "Chỉ nhận file PDF" },
      { status: 400 },
    );
  }
  if (pdf.size > MAX_PDF_BYTES) {
    return NextResponse.json(
      { error: `File quá lớn. Giới hạn ${MAX_PDF_BYTES / 1024 / 1024}MB` },
      { status: 400 },
    );
  }
  if (!title) {
    return NextResponse.json(
      { error: "Chưa nhập tên giáo trình" },
      { status: 400 },
    );
  }
  if (!Number.isInteger(pageCount) || pageCount < 1) {
    return NextResponse.json({ error: "Số trang không hợp lệ" }, { status: 400 });
  }

  const folder = newBookFolder();

  try {
    const pdfPath = await saveUploadedFile(pdf, `${folder}/source.pdf`);

    let coverAssetId: number | null = null;
    if (cover instanceof File && cover.size > 0) {
      const coverPath = await saveUploadedFile(cover, `${folder}/cover.png`);
      const asset = await db.mediaAsset.create({
        data: {
          kind: "cover",
          filePath: coverPath,
          originalName: "cover.png",
          mimeType: "image/png",
          bytes: cover.size,
        },
      });
      coverAssetId = asset.id;
    }

    const publishedAtRaw = String(form.get("publishedAt") ?? "").trim();
    const lessonCountRaw = String(form.get("lessonCount") ?? "").trim();

    const book = await db.book.create({
      data: {
        title,
        pdfPath,
        pageCount,
        coverAssetId,
        publisher: String(form.get("publisher") ?? "").trim() || null,
        isbn: String(form.get("isbn") ?? "").trim() || null,
        lessonCount: lessonCountRaw ? Number(lessonCountRaw) : null,
        publishedAt: publishedAtRaw ? new Date(publishedAtRaw) : null,
      },
    });

    // Gắn các file vào giáo trình để sau này xóa giáo trình thì dọn được luôn
    if (coverAssetId) {
      await db.mediaAsset.update({
        where: { id: coverAssetId },
        data: { bookId: book.id },
      });
    }

    return NextResponse.json({ ok: true, bookId: book.id });
  } catch (e) {
    console.error("[POST /api/books] Lỗi khi tạo giáo trình:", e);
    return NextResponse.json(
      { error: "Không lưu được giáo trình. Xem chi tiết trong Terminal." },
      { status: 500 },
    );
  }
}
