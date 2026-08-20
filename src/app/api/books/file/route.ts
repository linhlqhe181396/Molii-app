import { NextRequest, NextResponse } from "next/server";
import { getApiAdmin } from "@/lib/auth";
import {
  MAX_MEDIA_BYTES,
  MAX_PDF_BYTES,
  deleteUploadedFile,
  checkPdfFile,
  isValidBookFolder,
  newBookFolder,
  saveRequestBodyToFile,
} from "@/lib/upload";

// Bắt buộc chạy trên Node để dùng được luồng ghi file.
export const runtime = "nodejs";

/**
 * Nhận file giáo trình gửi lên dưới dạng byte thô.
 *
 * KHÔNG dùng multipart (request.formData()). File giáo trình vài chục MB đi
 * qua bộ phân tích multipart hay hỏng, mà khi hỏng thì chỉ báo được một câu
 * chung chung. Ở đây phần thân yêu cầu chính là nội dung file, đổ thẳng
 * xuống ổ đĩa theo dòng chảy nên bộ nhớ gần như không tăng dù file lớn cỡ
 * nào.
 *
 * Hai kiểu gọi:
 *   POST /api/books/file                          → lưu source.pdf, tạo thư mục mới
 *   POST /api/books/file?folder=books/...&kind=cover → lưu cover.png vào thư mục đó
 */
export async function POST(request: NextRequest) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const kind = request.nextUrl.searchParams.get("kind") ?? "pdf";
  const folderParam = request.nextUrl.searchParams.get("folder");

  if (!request.body) {
    return NextResponse.json({ error: "Không nhận được file" }, { status: 400 });
  }

  const limit = kind === "cover" ? MAX_MEDIA_BYTES : MAX_PDF_BYTES;
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > limit) {
    return NextResponse.json(
      { error: `File quá lớn. Giới hạn ${Math.round(limit / 1024 / 1024)}MB` },
      { status: 413 },
    );
  }

  // Ảnh bìa phải nằm trong thư mục của file PDF vừa gửi lên. Kiểm tra dạng
  // thư mục để không ai ghi được file ra chỗ khác trên ổ đĩa.
  if (kind === "cover") {
    if (!folderParam || !isValidBookFolder(folderParam)) {
      return NextResponse.json(
        { error: "Thiếu thư mục của giáo trình" },
        { status: 400 },
      );
    }
  }

  const folder = kind === "cover" ? folderParam! : newBookFolder();
  const relativePath =
    kind === "cover" ? `${folder}/cover.png` : `${folder}/source.pdf`;

  try {
    const bytes = await saveRequestBodyToFile(request.body, relativePath);

    if (bytes === 0) {
      await deleteUploadedFile(relativePath);
      return NextResponse.json({ error: "File rỗng" }, { status: 400 });
    }
    if (bytes > limit) {
      await deleteUploadedFile(relativePath);
      return NextResponse.json(
        { error: `File quá lớn. Giới hạn ${Math.round(limit / 1024 / 1024)}MB` },
        { status: 413 },
      );
    }

    // Số byte nhận được phải khớp với số byte trình duyệt khai báo. Lệch
    // nhau nghĩa là đường truyền đã cắt mất một khúc ở giữa — file ghi ra
    // sẽ hỏng, và phải báo ngay chứ không để tới lúc mở giáo trình mới biết.
    if (declared > 0 && bytes !== declared) {
      await deleteUploadedFile(relativePath);
      return NextResponse.json(
        {
          error:
            `File bị đứt quãng khi tải lên: máy chủ chỉ nhận được ${bytes.toLocaleString("vi-VN")} ` +
            `trong tổng số ${declared.toLocaleString("vi-VN")} byte. Thử lại lần nữa.`,
        },
        { status: 400 },
      );
    }

    if (kind !== "cover") {
      const check = await checkPdfFile(relativePath);
      if (!check.ok) {
        await deleteUploadedFile(relativePath);
        return NextResponse.json(
          { error: `File tải lên không dùng được: ${check.reason}` },
          { status: 400 },
        );
      }
    }

    return NextResponse.json({ ok: true, folder, path: relativePath, bytes });
  } catch (e) {
    console.error("[POST /api/books/file] Ghi file thất bại:", e);
    return NextResponse.json(
      {
        error:
          "Không ghi được file xuống ổ đĩa: " +
          (e instanceof Error ? e.message : "lỗi không rõ"),
      },
      { status: 500 },
    );
  }
}
