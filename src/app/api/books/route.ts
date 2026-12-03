import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { newBookFolder } from "@/lib/upload";

export const runtime = "nodejs";

const CreateSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
});

/**
 * Tạo một giáo trình mới, RỖNG.
 *
 * Không còn bước tải file PDF lên. Bấm "Thêm giáo trình" là có ngay một cuốn
 * sách trắng cùng một đầu mục đầu tiên, rồi admin vào soạn thẳng. Làm vậy vì
 * mọi biểu mẫu hỏi trước — tên sách, nhà xuất bản, ISBN — đều là những thứ
 * sửa lúc nào cũng được, mà bắt điền xong mới cho bắt đầu thì chỉ tổ chắn
 * đường.
 */
export async function POST(request: NextRequest) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const parsed = CreateSchema.safeParse(await request.json().catch(() => ({})));
  const title = parsed.success && parsed.data.title
    ? parsed.data.title
    : "Giáo trình mới";

  const book = await db.book.create({
    data: {
      title,
      // Thư mục riêng cho ảnh và âm thanh của giáo trình này
      folder: newBookFolder(),
    },
  });

  // Một cuốn sách không có đầu mục nào thì màn hình soạn chẳng có chỗ nào để
  // gõ. Tạo sẵn đầu mục đầu tiên, admin đổi tên sau.
  const entry = await db.tocEntry.create({
    data: { bookId: book.id, title: "Bài 1", sortOrder: 0 },
  });

  return NextResponse.json({ ok: true, bookId: book.id, entryId: entry.id });
}

const UpdateListSchema = z.object({});

/** Danh sách giáo trình chưa bị xóa. */
export async function GET() {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  UpdateListSchema.parse({});

  const books = await db.book.findMany({
    where: { deletedAt: null },
    orderBy: { title: "asc" },
    select: { id: true, title: true, createdAt: true },
  });

  return NextResponse.json({ books });
}
