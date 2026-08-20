import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authenticate } from "@/lib/auth";
import { homeFor } from "@/lib/roles";
import { createSessionCookie } from "@/lib/session";

const LoginSchema = z.object({
  username: z.string().min(1).max(100),
  password: z.string().min(1).max(200),
});

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    // Không nói rõ trường nào sai — thông báo giống hệt trường hợp
    // sai mật khẩu, để người ngoài không dò được thông tin.
    return NextResponse.json(
      { error: "Tài khoản hoặc mật khẩu không đúng" },
      { status: 401 },
    );
  }

  const session = await authenticate(parsed.data.username, parsed.data.password);

  if (!session) {
    return NextResponse.json(
      { error: "Tài khoản hoặc mật khẩu không đúng" },
      { status: 401 },
    );
  }

  await createSessionCookie(session);

  return NextResponse.json({
    ok: true,
    role: session.role,
    redirectTo: homeFor(session.role),
  });
}
