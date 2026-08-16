"use client";

import { useState } from "react";

interface Props {
  size?: number;
  className?: string;
}

/**
 * Logo của hệ thống.
 *
 * Nếu admin chưa tải logo lên thì hiện chữ 中 mặc định. Cách nhận biết:
 * thử tải ảnh, tải hỏng thì đổi sang chữ. Làm vậy đơn giản hơn hẳn việc
 * hỏi máy chủ trước xem có logo hay chưa, và không tốn thêm lượt gọi nào.
 */
export default function BrandLogo({ size = 32, className }: Props) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        className={[
          "flex shrink-0 items-center justify-center rounded-lg bg-[var(--cp-primary)] font-semibold text-white",
          className ?? "",
        ].join(" ")}
        style={{ width: size, height: size, fontSize: size * 0.46 }}
      >
        中
      </span>
    );
  }

  // Không đặt nền, không bo góc, không viền cho ảnh logo. Admin tải lên ảnh
  // PNG đã tách nền thì phần trong suốt phải nhìn xuyên qua được — thêm bất
  // kỳ nền nào ở đây cũng làm hỏng điều đó.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/api/branding/logo"
      alt="Logo"
      onError={() => setFailed(true)}
      className={["shrink-0 object-contain", className ?? ""].join(" ")}
      style={{ width: size, height: size }}
    />
  );
}
