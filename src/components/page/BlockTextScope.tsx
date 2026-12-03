"use client";

import { useId } from "react";
import { fontCss } from "@/lib/pageContent";

/**
 * Áp phông chữ, cỡ chữ, màu chữ cho RIÊNG PHẦN NHẬP CHỮ bên trong một ô bài
 * tập — ô nhập, vùng nhập nhiều dòng — chứ không phải mọi chữ hiện trong ô.
 *
 * Vì sao không đặt thẳng kiểu chữ lên khung bao ngoài: làm vậy thì nhãn
 * "FILE ÂM THANH", "CÂU HỎI", tên dạng bài, nút bấm… cũng to lên theo. Admin
 * chỉ muốn chữ Hán học viên gõ vào to hơn, chứ không muốn phóng to cả giao
 * diện của ô.
 *
 * Cách làm: sinh một mã riêng cho ô này rồi kèm một đoạn kiểu chữ chỉ nhắm
 * vào các ô nhập nằm bên trong đúng ô đó. Không đụng tới file kiểu chữ chung,
 * nên không sợ va vào phần giao diện bạn đã tự sửa.
 */
export default function BlockTextScope({
  fontKey,
  fontSize,
  textColor,
  textAlign,
  textFlags,
  children,
}: {
  fontKey?: string | null;
  fontSize?: number | null;
  textColor?: string | null;
  textAlign?: string | null;
  /** 'b','i','u','s' ghép bằng dấu phẩy — đậm, nghiêng, gạch chân, gạch ngang */
  textFlags?: string | null;
  children: React.ReactNode;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");

  const rules: string[] = [];
  if (fontKey) rules.push(`font-family: ${fontCss(fontKey).replace(/"/g, "'")}`);
  if (fontSize) rules.push(`font-size: ${fontSize}px`);
  if (textColor) rules.push(`color: ${textColor}`);
  // Chỉ nhận đúng ba giá trị, không lấy thẳng chuỗi trong cơ sở dữ liệu ghép
  // vào đoạn kiểu chữ — dữ liệu hỏng thì cùng lắm là mất căn lề.
  if (textAlign === "left" || textAlign === "center" || textAlign === "right") {
    rules.push(`text-align: ${textAlign}`);
  }

  // Đậm / nghiêng / gạch chân — áp cho CẢ ô.
  //
  // Không bôi lẻ từng chữ được: ô nhập của trình duyệt là ô chữ trơn, nửa
  // dòng in đậm là chuyện nó không làm được. Cả ô thì luôn đoán trước được
  // kết quả, và đó cũng là thứ giáo trình cần: cho ô này chữ Hán to, đậm.
  const flags = new Set((textFlags ?? "").split(",").filter(Boolean));
  if (flags.has("b")) rules.push("font-weight: 700");
  if (flags.has("i")) rules.push("font-style: italic");
  const deco = [
    flags.has("u") ? "underline" : "",
    flags.has("s") ? "line-through" : "",
  ].filter(Boolean);
  if (deco.length > 0) rules.push(`text-decoration: ${deco.join(" ")}`);

  if (rules.length === 0) return <>{children}</>;

  const sel = `[data-blk="${id}"]`;
  const css =
    `${sel} input:not([type=file]):not([type=color]):not([type=range]),` +
    `${sel} textarea,` +
    `${sel} [contenteditable="true"]` +
    `{${rules.join(";")}}`;

  return (
    <div data-blk={id}>
      <style>{css}</style>
      {children}
    </div>
  );
}
