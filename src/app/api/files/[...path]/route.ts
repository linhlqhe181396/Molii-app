// Phục vụ file giáo trình, âm thanh, ảnh cho người đã đăng nhập.
//
// Mọi yêu cầu đều đi qua proxy.ts trước nên người chưa đăng nhập không tới
// được đây. Vẫn kiểm tra lại lần nữa cho chắc — không bao giờ dựa vào một
// lớp bảo vệ duy nhất.

import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextRequest, NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { resolveUploadPath } from "@/lib/upload";

const CONTENT_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const { path: segments } = await params;
  const relativePath = segments.join("/");

  const full = resolveUploadPath(relativePath);
  if (!full) {
    return NextResponse.json({ error: "Đường dẫn không hợp lệ" }, { status: 400 });
  }

  let fileStat;
  try {
    fileStat = await stat(full);
    if (!fileStat.isFile()) throw new Error("not a file");
  } catch {
    return NextResponse.json({ error: "Không tìm thấy file" }, { status: 404 });
  }

  const ext = path.extname(full).toLowerCase();
  const contentType = CONTENT_TYPES[ext] ?? "application/octet-stream";

  const headers = new Headers({
    "Content-Type": contentType,
    "Content-Length": String(fileStat.size),
    // File đã tải lên thì không bao giờ đổi nội dung (giáo trình không cho
    // thay file PDF gốc), nên cho trình duyệt nhớ lâu để đỡ tải lại.
    "Cache-Control": "private, max-age=31536000, immutable",
  });

  // Trình phát âm thanh và trình đọc PDF cần tua tới giữa file, việc đó
  // dựa vào cơ chế tải từng đoạn. Báo cho trình duyệt biết là được phép.
  headers.set("Accept-Ranges", "bytes");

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

      const stream = createReadStream(full, { start, end });
      headers.set("Content-Range", `bytes ${start}-${end}/${fileStat.size}`);
      headers.set("Content-Length", String(end - start + 1));

      return new NextResponse(
        Readable.toWeb(stream) as unknown as ReadableStream,
        { status: 206, headers },
      );
    }
  }

  const stream = createReadStream(full);
  return new NextResponse(
    Readable.toWeb(stream) as unknown as ReadableStream,
    { status: 200, headers },
  );
}
