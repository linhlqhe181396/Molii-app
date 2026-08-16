import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Chinese Practice",
  description: "Hệ thống luyện tập tiếng Trung",
};

// Hệ thống chỉ dùng trên máy tính (quy tắc số 1), nên đặt chiều rộng
// tối thiểu để giao diện không bị vỡ khi cửa sổ trình duyệt bị thu hẹp.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <body className="min-w-[1024px]">{children}</body>
    </html>
  );
}
