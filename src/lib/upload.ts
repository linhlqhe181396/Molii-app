// Lưu file do admin tải lên.
//
// File KHÔNG để trong thư mục public. Nếu để đó, Next.js sẽ phục vụ chúng
// như file tĩnh và bất kỳ ai đoán đúng đường dẫn cũng tải được giáo trình
// về mà không cần đăng nhập. Thay vào đó file nằm ở thư mục data/uploads
// bên ngoài, và chỉ đọc được qua đường dẫn /api/files/... có kiểm tra phiên
// đăng nhập.

import "server-only";

import { createWriteStream } from "node:fs";
import { mkdir, open, rm, unlink } from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { randomUUID } from "node:crypto";

/**
 * Thư mục gốc chứa file tải lên.
 *
 * Ghi chú `turbopackIgnore`: lúc dựng bản thật, Turbopack thấy một đường dẫn
 * ghép từ biến nên không đoán được nó trỏ đi đâu, và để cho chắc nó gói LUÔN
 * TOÀN BỘ dự án — kể cả thư mục public và mã nguồn — vào phần chạy trên máy
 * chủ. Bản dựng phình ra vô ích. Ghi chú này bảo nó bỏ qua: đường dẫn ở đây
 * chỉ dùng lúc chạy để đọc/ghi file, không có file nào cần gói sẵn.
 */
export function uploadRoot(): string {
  const dir = process.env.UPLOAD_DIR ?? "./data/uploads";
  return path.resolve(/* turbopackIgnore: true */ process.cwd(), dir);
}

/**
 * Chuyển đường dẫn tương đối (lưu trong cơ sở dữ liệu) thành đường dẫn thật
 * trên ổ đĩa, đồng thời chặn kiểu tấn công đi ngược thư mục.
 *
 * Nếu không kiểm tra, một đường dẫn như "../../../../etc/passwd" sẽ đọc
 * được file bất kỳ trên máy chủ.
 */
export function resolveUploadPath(relativePath: string): string | null {
  const root = uploadRoot();
  const full = path.resolve(/* turbopackIgnore: true */ root, relativePath);
  // path.resolve đã rút gọn hết ".." — nếu kết quả vẫn nằm trong root thì an toàn
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  return full;
}

/** Sinh một thư mục riêng cho mỗi giáo trình, tên ngẫu nhiên. */
export function newBookFolder(): string {
  return `books/${randomUUID()}`;
}

/**
 * Ghi một file tải lên xuống ổ đĩa theo kiểu dòng chảy.
 *
 * Không dùng file.arrayBuffer() vì cách đó nạp toàn bộ file vào bộ nhớ —
 * một giáo trình 200MB sẽ chiếm 200MB RAM cùng lúc. Cách này ghi từng
 * mẩu nhỏ, bộ nhớ gần như không tăng.
 *
 * @param relativePath ví dụ: "books/abc-123/source.pdf"
 * @returns đường dẫn tương đối vừa ghi
 */
export async function saveUploadedFile(
  file: File,
  relativePath: string,
): Promise<string> {
  const full = resolveUploadPath(relativePath);
  if (!full) throw new Error("Đường dẫn không hợp lệ");

  await mkdir(/* turbopackIgnore: true */ path.dirname(full), { recursive: true });

  await pipeline(
    Readable.fromWeb(file.stream() as Parameters<typeof Readable.fromWeb>[0]),
    createWriteStream(/* turbopackIgnore: true */ full),
  );

  return relativePath;
}

/**
 * Ghi thẳng phần thân của một yêu cầu HTTP xuống ổ đĩa.
 *
 * Dùng cho file giáo trình. File lớn KHÔNG đi qua request.formData() nữa:
 * hàm đó phải phân tích định dạng multipart, và với file vài chục MB thì
 * nó hỏng giữa chừng, trả về đúng một câu "dữ liệu không hợp lệ" mà không
 * nói được hỏng ở đâu. Gửi thẳng byte thô rồi đổ vào file thì không có gì
 * để hỏng, và thanh tiến độ vẫn chạy như cũ.
 *
 * @returns số byte đã ghi
 */
export async function saveRequestBodyToFile(
  body: ReadableStream<Uint8Array>,
  relativePath: string,
): Promise<number> {
  const full = resolveUploadPath(relativePath);
  if (!full) throw new Error("Đường dẫn không hợp lệ");

  await mkdir(/* turbopackIgnore: true */ path.dirname(full), { recursive: true });

  let bytes = 0;
  const counter = new Transform({
    transform(chunk, _enc, cb) {
      bytes += chunk.length;
      cb(null, chunk);
    },
  });

  await pipeline(
    Readable.fromWeb(body as Parameters<typeof Readable.fromWeb>[0]),
    counter,
    createWriteStream(/* turbopackIgnore: true */ full),
  );

  return bytes;
}

/**
 * Kiểm tra file vừa ghi có đúng là PDF NGUYÊN VẸN không.
 *
 * Kiểm hai đầu:
 *   • 5 byte đầu phải là "%PDF-" — đúng loại file. Đuôi file và kiểu MIME do
 *     trình duyệt khai báo nên đổi được dễ dàng, còn 5 byte này nằm trong
 *     chính nội dung file.
 *   • Gần cuối file phải có "%%EOF" — đủ độ dài. Một file bị cắt cụt giữa
 *     chừng vẫn có "%PDF-" ở đầu, nên nếu chỉ kiểm đầu thì file hỏng vẫn lọt
 *     qua, và mãi tới lúc mở giáo trình mới phát hiện ra.
 */
export async function checkPdfFile(
  relativePath: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const full = resolveUploadPath(relativePath);
  if (!full) return { ok: false, reason: "đường dẫn không hợp lệ" };

  let handle;
  try {
    handle = await open(/* turbopackIgnore: true */ full, "r");
  } catch {
    return { ok: false, reason: "không tìm thấy file trên ổ đĩa" };
  }

  try {
    const { size } = await handle.stat();
    if (size < 100) return { ok: false, reason: "file rỗng hoặc quá nhỏ" };

    const head = Buffer.alloc(5);
    await handle.read(head, 0, 5, 0);
    if (head.toString("latin1") !== "%PDF-") {
      return { ok: false, reason: "không phải file PDF" };
    }

    // Dấu kết thúc nằm ở cuối, nhưng có thể có vài byte rác phía sau nên
    // đọc rộng ra 2KB cuối cho chắc.
    const tailLength = Math.min(2048, size);
    const tail = Buffer.alloc(tailLength);
    await handle.read(tail, 0, tailLength, size - tailLength);
    if (!tail.toString("latin1").includes("%%EOF")) {
      return {
        ok: false,
        reason: "file bị thiếu phần cuối, tức là chưa tải lên xong",
      };
    }

    return { ok: true };
  } finally {
    await handle.close();
  }
}

/** Bản rút gọn, dùng ở chỗ chỉ cần biết đúng hay sai. */
export async function looksLikePdfFile(relativePath: string): Promise<boolean> {
  return (await checkPdfFile(relativePath)).ok;
}

/** Thư mục của một giáo trình có đúng dạng do hệ thống sinh ra không. */
export function isValidBookFolder(folder: string): boolean {
  return /^books\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(
    folder,
  );
}

/** Xóa file, bỏ qua nếu file không tồn tại. */
export async function deleteUploadedFile(relativePath: string): Promise<void> {
  const full = resolveUploadPath(relativePath);
  if (!full) return;
  try {
    await unlink(/* turbopackIgnore: true */ full);
  } catch {
    // File đã bị xóa từ trước — không phải lỗi
  }
}

/**
 * Xóa cả một thư mục cùng mọi thứ bên trong.
 *
 * Dùng khi xóa hẳn một giáo trình: file PDF, ảnh bìa, ảnh và âm thanh của
 * các ô bài tập đều nằm chung trong thư mục của giáo trình đó, nên xóa
 * thư mục là dọn sạch một lượt.
 */
export async function deleteUploadedFolder(
  relativeFolder: string,
): Promise<void> {
  const full = resolveUploadPath(relativeFolder);
  // Chặn trường hợp đường dẫn rỗng làm xóa nhầm cả thư mục gốc
  if (!full || full === uploadRoot()) return;
  await rm(/* turbopackIgnore: true */ full, { recursive: true, force: true });
}

/** Đường dẫn để trình duyệt tải file về. */
export function fileUrl(relativePath: string): string {
  return `/api/files/${relativePath}`;
}

/** Kiểm tra phần mở rộng và dung lượng. */
export const MAX_PDF_BYTES = 300 * 1024 * 1024; // 300MB
export const MAX_MEDIA_BYTES = 30 * 1024 * 1024; // 30MB cho ảnh và âm thanh

export function isPdf(file: File): boolean {
  return (
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf")
  );
}
