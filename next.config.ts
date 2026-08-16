import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // better-sqlite3 là thư viện viết bằng C++, không phải JavaScript thuần.
  // Nếu để Next.js đóng gói nó như code thường sẽ báo lỗi khi chạy.
  // Dòng này bảo Next.js để yên hai gói đó, gọi thẳng từ node_modules.
  serverExternalPackages: [
    "better-sqlite3",
    "@prisma/adapter-better-sqlite3",
  ],

  // Cho phép máy khác trong mạng nội bộ truy cập lúc đang chạy `npm run dev`.
  //
  // Mặc định Next.js chỉ chấp nhận yêu cầu từ localhost và chặn mọi nguồn
  // khác, kể cả máy trong cùng mạng LAN. Đây là biện pháp bảo vệ: máy chủ
  // phát triển mở nhiều đường riêng dùng để nạp lại code, không nên để máy
  // lạ chạm vào.
  //
  // SỬA DÒNG DƯỚI thành địa chỉ IP của máy đang chạy máy chủ. Xem IP bằng
  // lệnh `ipconfig` trên Windows, dòng "IPv4 Address".
  allowedDevOrigins: [
    "192.168.31.166",
    // Thêm địa chỉ khác vào đây nếu IP máy bạn thay đổi, ví dụ:
    // "192.168.1.10",
  ],
};

export default nextConfig;
