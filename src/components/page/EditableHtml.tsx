"use client";

import { useEffect, useRef } from "react";

/**
 * Một vùng gõ chữ có định dạng.
 *
 * ĐIỂM MẤU CHỐT: vùng này KHÔNG được vẽ lại từ dữ liệu bên ngoài trong lúc
 * người ta đang gõ. Nội dung chỉ được nạp đúng một lần lúc dựng, còn về sau
 * trình duyệt tự giữ. Nếu cứ mỗi phím gõ lại đặt lại innerHTML thì con trỏ
 * nhảy về đầu dòng sau mỗi ký tự — lỗi kinh điển của mọi ô soạn thảo tự viết.
 *
 * Vì vậy `value` chỉ đóng vai trò GIÁ TRỊ BAN ĐẦU. Muốn nạp nội dung khác thì
 * đổi `resetKey` — dùng khi chuyển sang soạn một đầu mục khác.
 */
export default function EditableHtml({
  value,
  onChange,
  onFocus,
  resetKey,
  className,
  style,
  placeholder,
  onImagePaste,
}: {
  value: string;
  onChange: (html: string) => void;
  onFocus?: () => void;
  resetKey?: string | number;
  className?: string;
  style?: React.CSSProperties;
  placeholder?: string;
  /** Dán ảnh từ bộ nhớ tạm — trả về true nếu đã xử lý xong */
  onImagePaste?: (file: File) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.innerHTML !== value) el.innerHTML = value;
    // Cố ý chỉ phụ thuộc resetKey — xem giải thích ở đầu file.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  return (
    <div
      ref={ref}
      contentEditable
      suppressContentEditableWarning
      data-placeholder={placeholder}
      onFocus={onFocus}
      onInput={(e) => onChange((e.target as HTMLDivElement).innerHTML)}
      onBlur={(e) => onChange((e.target as HTMLDivElement).innerHTML)}
      onKeyDown={(e) => {
        // Enter và Shift+Enter đều xuống một dòng THẬT, tạo ra khoảng trắng
        // ngay tại chỗ.
        //
        // Mặc định trình duyệt sinh ra <div> lồng nhau cho phím Enter, và
        // đống <div> đó bị bộ lọc HTML ở máy chủ vứt đi — gõ xong lưu lại là
        // mọi dòng dính hết vào nhau. Chèn thẳng <br> thì cái nhìn thấy lúc
        // gõ đúng bằng cái lưu xuống.
        if (e.key === "Enter") {
          e.preventDefault();
          document.execCommand("insertLineBreak");
        }
      }}
      onPaste={(e) => {
        // Dán ẢNH: chụp màn hình rồi Ctrl+V, hoặc sao chép một tấm ảnh từ chỗ
        // khác. Ảnh không nhét vào đoạn văn được — nó phải thành một khối
        // riêng — nên giao ra ngoài cho trang xử lý.
        const img = Array.from(e.clipboardData.files).find((f) =>
          f.type.startsWith("image/"),
        );
        if (img && onImagePaste) {
          e.preventDefault();
          onImagePaste(img);
          return;
        }

        // Dán CHỮ. Dán từ Word hay từ web mang theo cả một rừng thẻ và kiểu
        // chữ. Chỉ lấy chữ trần, để định dạng do khối quyết định chứ không
        // phải do chỗ người ta vừa sao chép.
        e.preventDefault();
        const text = e.clipboardData.getData("text/plain");
        document.execCommand("insertText", false, text);
      }}
      className={[
        "outline-none focus:ring-2 focus:ring-[var(--cp-primary)] focus:ring-offset-2 rounded-sm",
        "empty:before:text-[var(--cp-text-muted)] empty:before:content-[attr(data-placeholder)]",
        className ?? "",
      ].join(" ")}
      style={style}
    />
  );
}
