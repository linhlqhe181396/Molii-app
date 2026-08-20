import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

const CreateSchema = z.object({
  name: z.string().trim().min(1).max(100),
});

/** Tạo lớp học mới. */
export async function POST(request: NextRequest) {
  const admin = await getApiAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const parsed = CreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Chưa nhập tên lớp" }, { status: 400 });
  }

  const existing = await db.class.findUnique({
    where: { name: parsed.data.name },
  });
  if (existing) {
    return NextResponse.json(
      { error: `Đã có lớp tên "${parsed.data.name}"` },
      { status: 409 },
    );
  }

  const created = await db.class.create({ data: { name: parsed.data.name } });
  return NextResponse.json({ ok: true, classId: created.id });
}
