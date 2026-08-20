// Đọc một file đã tải lên từ ổ đĩa rồi trả về cho trình duyệt.
//
// VÌ SAO TÁCH RA THÀNH FILE RIÊNG: có hai đường dẫn cùng cần phục vụ file —
// /api/files/... (biết sẵn đường dẫn) và /api/assets/:id (tra mã ra đường
// dẫn). Trước đây đường thứ hai xử lý bằng cách CHUYỂN HƯỚNG sang đường thứ
// nhất, và đó là một lỗi chỉ lộ ra khi chạy trong mạng nội bộ:
//
//   Chuyển hướng bắt buộc phải ghi ra một địa chỉ đầy đủ có tên máy chủ, mà
//   tên máy chủ thì máy chủ tự đoán từ yêu cầu. Đoán sai thành "localhost" là
//   máy học viên sẽ đi tìm file trên CHÍNH MÁY NÓ — nơi không có gì cả. Trên
//   máy admin thì localhost đúng là máy chủ nên chẳng ai phát hiện ra.
//
// Trả thẳng nội dung file, không chuyển hướng, thì không còn chỗ nào phải
// đoán tên máy chủ nữa. Bớt được một vòng gọi qua lại.

import "server-only";

import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextRequest, NextResponse } from "next/server";
import { resolveUploadPath } from "./upload";

const CONTENT_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".mp4": "audio/mp4",
  ".aac": "audio/aac",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".oga": "audio/ogg",
  ".opus": "audio/ogg",
  ".weba": "audio/webm",
  ".webm": "audio/webm",
  ".flac": "audio/flac",
};

/**
 * Tìm file thật trên ổ đĩa.
 *
 * Thử hai cách viết đường dẫn: đúng như nhận được, và bản đã giải mã địa chỉ.
 * Tên file có dấu tiếng Việt hoặc khoảng trắng đi qua thanh địa chỉ sẽ thành
 * dạng %C3%A1, %20…; tùy chỗ gọi mà Next.js có giải mã sẵn hay không. Thử cả
 * hai thì không phải đoán.
 */
async function locate(
  relativePath: string,
): Promise<{ full: string; size: number } | null | "badPath"> {
  const candidates = [relativePath];
  try {
    const decoded = decodeURIComponent(relativePath);
    if (decoded !== relativePath) candidates.push(decoded);
  } catch {
    // Đường dẫn có dấu % lạc lõng — bỏ qua, dùng bản gốc
  }

  let sawValidPath = false;

  for (const candidate of candidates) {
    const full = resolveUploadPath(candidate);
    if (!full) continue;
    sawValidPath = true;

    try {
      const s = await stat(/* turbopackIgnore: true */ full);
      if (s.isFile()) return { full, size: s.size };
    } catch {
      // Thử cách viết tiếp theo
    }
  }

  return sawValidPath ? null : "badPath";
}

/**
 * Trả nội dung một file đã tải lên.
 *
 * Có hỗ trợ tải từng đoạn (Range) vì trình phát âm thanh và trình đọc PDF
 * đều cần tua tới giữa file mà không phải tải lại từ đầu.
 */
export async function serveUploadedFile(
  request: NextRequest,
  relativePath: string,
): Promise<NextResponse> {
  const found = await locate(relativePath);

  if (found === "badPath") {
    return NextResponse.json(
      { error: "Đường dẫn không hợp lệ" },
      { status: 400 },
    );
  }

  if (!found) {
    console.warn(`[files] không có file trên ổ đĩa: ${relativePath}`);
    return NextResponse.json({ error: "Không tìm thấy file" }, { status: 404 });
  }

  const { full, size: fileSize } = found;
  const fileStat = { size: fileSize };

  const ext = path.extname(full).toLowerCase();
  const contentType = CONTENT_TYPES[ext] ?? "application/octet-stream";

  const headers = new Headers({
    "Content-Type": contentType,
    "Content-Length": String(fileStat.size),
    // File đã tải lên thì không bao giờ đổi nội dung (không cho thay file PDF
    // gốc), nên cho trình duyệt nhớ lâu để đỡ tải lại.
    "Cache-Control": "private, max-age=31536000, immutable",
    "Accept-Ranges": "bytes",
  });

  const range = request.headers.get("range");
  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (match) {
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? parseInt(match[2], 10) : fileStat.size - 1;

      if (start >= fileStat.size || end >= fileStat.size || start > end) {
        return new NextResponse(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${fileStat.size}` },
        });
      }

      const stream = createReadStream(/* turbopackIgnore: true */ full, { start, end });
      headers.set("Content-Range", `bytes ${start}-${end}/${fileStat.size}`);
      headers.set("Content-Length", String(end - start + 1));

      return new NextResponse(
        Readable.toWeb(stream) as unknown as ReadableStream,
        { status: 206, headers },
      );
    }
  }

  const stream = createReadStream(/* turbopackIgnore: true */ full);
  return new NextResponse(
    Readable.toWeb(stream) as unknown as ReadableStream,
    { status: 200, headers },
  );
}
