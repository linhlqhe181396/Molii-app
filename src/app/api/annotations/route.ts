import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiUser } from "@/lib/auth";
import { db } from "@/lib/db";

const CreateSchema = z.object({
  bookId: z.number().int(),
  tocEntryId: z.number().int(),
  kind: z.enum(["note", "highlight"]),
  /** Ngang theo phần trăm bề rộng trang, dọc theo điểm ảnh từ mép trên */
  anchor: z.object({
    xPct: z.number().min(0).max(100),
    yPx: z.number().min(0).max(50_000),
    widthPct: z.number().min(0).max(100).optional(),
    heightPx: z.number().min(0).max(2000).optional(),
  }),
  body: z.string().max(4000).nullable().optional(),
  color: z.string().max(20).nullable().optional(),
});

/**
 * Tạo một ghi chú hoặc một vệt bôi.
 *
 * Ghi chú thuộc về NGƯỜI ĐANG ĐĂNG NHẬP, không nhận studentId từ trình
 * duyệt. Nhận từ trình duyệt thì ai cũng ghi chú được vào sổ của người khác.
 */
export async function POST(request: NextRequest) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const parsed = CreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const d = parsed.data;

  const created = await db.annotation.create({
    data: {
      studentId: user.userId,
      bookId: d.bookId,
      tocEntryId: d.tocEntryId,
      kind: d.kind,
      anchorJson: JSON.stringify(d.anchor),
      body: d.body ?? null,
      color: d.color ?? null,
    },
  });

  return NextResponse.json({
    ok: true,
    annotation: {
      id: created.id,
      kind: created.kind,
      tocEntryId: created.tocEntryId,
      anchor: d.anchor,
      body: created.body,
      color: created.color,
      createdAt: created.createdAt.toISOString(),
    },
  });
}
