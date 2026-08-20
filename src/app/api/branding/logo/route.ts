import { createReadStream } from "node:fs";
import { mkdir, readdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextRequest, NextResponse } from "next/server";
import { getApiManager } from "@/lib/auth";
import { resolveUploadPath, saveUploadedFile } from "@/lib/upload";

const BRANDING_DIR = "branding";
const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2MB là quá đủ cho một cái logo

const CONTENT_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

/**
 * Tìm file logo hiện tại.
 *
 * Không lưu đường dẫn logo vào cơ sở dữ liệu — chỉ có đúng một cái logo cho
 * cả hệ thống, thêm một bảng chỉ để giữ một dòng là không đáng. Thay vào đó
 * quy ước: file tên "logo.<đuôi>" trong thư mục branding.
 */
async function findLogo(): Promise<{ full: string; ext: string } | null> {
  const dir = resolveUploadPath(BRANDING_DIR);
  if (!dir) return null;

  try {
    const files = await readdir(/* turbopackIgnore: true */ dir);
    const match = files.find((f) => f.startsWith("logo."));
    if (!match) return null;
    return { full: path.join(dir, match), ext: path.extname(match).toLowerCase() };
  } catch {
    return null;
  }
}

export async function GET() {
  const logo = await findLogo();
  if (!logo) {
    return NextResponse.json({ error: "Chưa có logo" }, { status: 404 });
  }

  const fileStat = await stat(/* turbopackIgnore: true */ logo.full).catch(() => null);
  if (!fileStat?.isFile()) {
    return NextResponse.json({ error: "Chưa có logo" }, { status: 404 });
  }

  const stream = createReadStream(/* turbopackIgnore: true */ logo.full);
  return new NextResponse(
    Readable.toWeb(stream) as unknown as ReadableStream,
    {
      status: 200,
      headers: {
        "Content-Type": CONTENT_TYPES[logo.ext] ?? "application/octet-stream",
        "Content-Length": String(fileStat.size),
        // Logo đổi lúc nào không biết trước, nên bắt trình duyệt hỏi lại mỗi
        // lần. File chỉ vài chục KB nên không đáng ngại về tốc độ.
        "Cache-Control": "no-cache",
      },
    },
  );
}

/** Đổi logo. Chỉ admin. */
export async function POST(request: NextRequest) {
  // Đổi logo là việc của quản lý, không phải của quản trị viên
  const manager = await getApiManager();
  if (!manager) {
    return NextResponse.json(
      { error: "Chỉ tài khoản quản lý mới đổi được logo" },
      { status: 403 },
    );
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Chưa chọn file" }, { status: 400 });
  }

  const ext = path.extname(file.name).toLowerCase();
  if (!CONTENT_TYPES[ext]) {
    return NextResponse.json(
      { error: "Chỉ nhận file PNG, JPG, WEBP hoặc SVG" },
      { status: 400 },
    );
  }
  if (file.size > MAX_LOGO_BYTES) {
    return NextResponse.json(
      { error: "Ảnh quá lớn. Giới hạn 2MB" },
      { status: 400 },
    );
  }

  const dir = resolveUploadPath(BRANDING_DIR);
  if (!dir) {
    return NextResponse.json({ error: "Đường dẫn không hợp lệ" }, { status: 500 });
  }
  await mkdir(/* turbopackIgnore: true */ dir, { recursive: true });

  // Xóa logo cũ trước, kể cả khi nó có đuôi khác — nếu không sẽ còn cả
  // logo.png lẫn logo.svg và không biết cái nào được dùng.
  try {
    const files = await readdir(/* turbopackIgnore: true */ dir);
    await Promise.all(
      files
        .filter((f) => f.startsWith("logo."))
        .map((f) => unlink(/* turbopackIgnore: true */ path.join(dir, f)).catch(() => {})),
    );
  } catch {
    // Thư mục chưa tồn tại — không sao
  }

  await saveUploadedFile(file, `${BRANDING_DIR}/logo${ext}`);

  return NextResponse.json({ ok: true });
}

/** Bỏ logo, quay về chữ 中 mặc định. */
export async function DELETE() {
  // Đổi logo là việc của quản lý, không phải của quản trị viên
  const manager = await getApiManager();
  if (!manager) {
    return NextResponse.json(
      { error: "Chỉ tài khoản quản lý mới đổi được logo" },
      { status: 403 },
    );
  }

  const logo = await findLogo();
  if (logo) await unlink(/* turbopackIgnore: true */ logo.full).catch(() => {});

  return NextResponse.json({ ok: true });
}
