// Lưu file do admin tải lên.
//
// File KHÔNG để trong thư mục public. Nếu để đó, Next.js sẽ phục vụ chúng
// như file tĩnh và bất kỳ ai đoán đúng đường dẫn cũng tải được giáo trình
// về mà không cần đăng nhập. Thay vào đó file nằm ở thư mục data/uploads
// bên ngoài, và chỉ đọc được qua đường dẫn /api/files/... có kiểm tra phiên
// đăng nhập.

import "server-only";

import { createWriteStream } from "node:fs";
import { mkdir, rm, unlink } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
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

/** Giới hạn dung lượng ảnh và âm thanh đính kèm. */
export const MAX_MEDIA_BYTES = 30 * 1024 * 1024;
