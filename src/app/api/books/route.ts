import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { isValidBookFolder, looksLikePdfFile } from "@/lib/upload";

export const runtime = "nodejs";

/**
 * Gợi ý hiện ra khi yêu cầu gửi lên không đúng dạng.
 *
 * Gần như luôn là do trình duyệt còn giữ bản mã nguồn cũ trong bộ nhớ đệm:
 * mã cũ gửi cả file PDF kèm thông tin sách trong một yêu cầu multipart, còn
 * máy chủ mới thì chờ thông tin sách nằm trên đường dẫn.
 */
const STALE_HINT =
  "Trình duyệt đang gửi dữ liệu theo cách cũ, nghĩa là trang web vẫn chạy " +
  "mã nguồn cũ còn lưu trong bộ nhớ đệm. Cách sửa: tắt npm run dev, xóa thư " +
  "mục .next trong dự án, chạy lại npm run dev, rồi mở lại trang và nhấn " +
  "Ctrl+Shift+R.";

const CreateSchema = z.object({
  /** Thư mục do /api/books/file sinh ra ở bước gửi file */
  folder: z.string(),
  pdfPath: z.string(),
  coverPath: z.string().nullable(),
  title: z.string().trim().min(1).max(300),
  pageCount: z.number().int().min(1),
  lessonCount: z.number().int().min(0).nullable(),
  publisher: z.string().trim().max(300).nullable(),
  isbn: z.string().trim().max(100).nullable(),
  /** Chuỗi ngày dạng yyyy-mm-dd, hoặc null */
  publishedAt: z.string().nullable(),
});

/** Đọc một số từ tham số đường dẫn; rỗng thì trả về null. */
function num(value: string | null): number | null {
  if (value === null) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

/** Đọc một chuỗi; rỗng thì trả về null. */
function str(value: string | null): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed : null;
}

/**
 * Tạo giáo trình mới.
 *
 * File PDF và ảnh bìa đã được gửi lên trước đó qua /api/books/file, nên ở
 * đây chỉ còn ghi thông tin sách. Thông tin đó đi trên ĐƯỜNG DẪN chứ không
 * nằm trong phần thân yêu cầu — vài trăm ký tự thì đường dẫn thừa sức chứa,
 * mà đổi lại không còn khâu đọc và phân tích phần thân, tức là không còn chỗ
 * nào để hỏng.
 *
 * Số trang và ảnh bìa do TRÌNH DUYỆT tính rồi gửi lên, không phải máy chủ tự
 * đọc file PDF. Lý do: trình duyệt đã mở file bằng pdf.js để xem trước rồi.
 * Chỉ admin gọi được, và số trang sai cũng không gây hại gì ngoài việc hiển
 * thị nhầm.
 */
export async function POST(request: NextRequest) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const q = request.nextUrl.searchParams;

  if (!q.get("folder")) {
    return NextResponse.json({ error: STALE_HINT }, { status: 400 });
  }

  const parsed = CreateSchema.safeParse({
    folder: q.get("folder") ?? "",
    pdfPath: q.get("pdfPath") ?? "",
    coverPath: str(q.get("coverPath")),
    title: q.get("title") ?? "",
    pageCount: num(q.get("pageCount")) ?? 0,
    lessonCount: num(q.get("lessonCount")),
    publisher: str(q.get("publisher")),
    isbn: str(q.get("isbn")),
    publishedAt: str(q.get("publishedAt")),
  });

  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: `Thông tin giáo trình không hợp lệ — ${first?.path.join(".") || "dữ liệu"}: ${first?.message}`,
      },
      { status: 400 },
    );
  }

  const d = parsed.data;

  // Chỉ chấp nhận đường dẫn do chính hệ thống vừa sinh ra ở bước gửi file
  if (!isValidBookFolder(d.folder) || d.pdfPath !== `${d.folder}/source.pdf`) {
    return NextResponse.json(
      { error: "Đường dẫn file không hợp lệ. Tải lại trang và thử lại." },
      { status: 400 },
    );
  }
  if (!(await looksLikePdfFile(d.pdfPath))) {
    return NextResponse.json(
      { error: "Không tìm thấy file PDF vừa tải lên. Thử lại từ đầu." },
      { status: 400 },
    );
  }

  try {
    let coverAssetId: number | null = null;

    if (d.coverPath === `${d.folder}/cover.png`) {
      const asset = await db.mediaAsset.create({
        data: {
          kind: "cover",
          filePath: d.coverPath,
          originalName: "cover.png",
          mimeType: "image/png",
        },
      });
      coverAssetId = asset.id;
    }

    const book = await db.book.create({
      data: {
        title: d.title,
        pdfPath: d.pdfPath,
        pageCount: d.pageCount,
        coverAssetId,
        publisher: d.publisher,
        isbn: d.isbn,
        lessonCount: d.lessonCount,
        publishedAt: d.publishedAt ? new Date(d.publishedAt) : null,
      },
    });

    // Gắn file vào giáo trình để sau này xóa giáo trình thì dọn được luôn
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
      {
        error:
          "Không lưu được giáo trình: " +
          (e instanceof Error ? e.message : "lỗi không rõ"),
      },
      { status: 500 },
    );
  }
}
