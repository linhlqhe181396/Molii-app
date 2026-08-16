import { Suspense } from "react";
import BrandLogo from "@/components/BrandLogo";
import LoginForm from "./LoginForm";

export const metadata = { title: "Đăng nhập — Chinese Practice" };

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-[380px]">
        {/* Logo */}
        <div className="mb-8 text-center">
          <div className="mb-3 flex justify-center">
            <BrandLogo size={52} className="!rounded-xl" />
          </div>
          <h1 className="text-[1.35rem] font-semibold tracking-tight">
            Chinese Practice
          </h1>
          <p className="mt-1 text-sm text-[var(--cp-text-muted)]">
            Hệ thống luyện tập tiếng Trung
          </p>
        </div>

        {/* LoginForm đọc tham số "next" trên đường dẫn, mà việc đó chỉ làm
            được ở phía trình duyệt. Next.js bắt buộc phải bọc trong Suspense,
            nếu không lệnh "npm run build" sẽ báo lỗi. */}
        <Suspense
          fallback={<div className="cp-card h-[300px] animate-pulse" />}
        >
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
