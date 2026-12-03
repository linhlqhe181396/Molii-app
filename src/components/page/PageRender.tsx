"use client";

import type { ReactNode } from "react";
import { fileUrlFromId } from "@/components/blocks/assetUrl";
import {
  fontCss,
  type PageMark,
  type ImageNode,
  type PageContent,
  type PageNode,
  type TableNode,
  type TextNode,
} from "@/lib/pageContent";

/**
 * Bề rộng trang, dùng chung cho màn hình admin và màn hình học viên.
 *
 * Đây là bề rộng TỐI ĐA, không phải bề rộng cố định: trang luôn co theo chỗ
 * trống còn lại giữa hai cột hai bên, con số này chỉ chặn không cho nó rộng
 * quá trên màn hình rất lớn. Đặt 1240 để trên màn hình thường trang gần như
 * chạm hai cột — nếu muốn trang hẹp lại thì giảm số này, đổi một chỗ là cả
 * ba màn hình (soạn, giao bài, học) đổi theo.
 *
 * Đổi số này KHÔNG làm lệch giáo trình đã soạn: vị trí ngang của ô đè lưu
 * theo phần trăm nên co giãn theo trang.
 */
export const PAGE_WIDTH_PX = 1240;

/**
 * Các vệt màu admin đã bôi lên trang.
 *
 * Nằm DƯỚI chữ và dùng chế độ hoà màu nhân, nên chữ vẫn đọc được xuyên qua —
 * giống hệt bút dạ quang trên giấy. Đè lên trên thì chữ bị che mất.
 */
export function PageMarks({ marks }: { marks: PageMark[] | undefined }) {
  if (!marks || marks.length === 0) return null;
  return (
    // MỘT LỚP DUY NHẤT CHO TẤT CẢ CÁC VỆT — đây là điểm mấu chốt.
    //
    // Trước đây mỗi vệt tự hoà màu nhân với trang, nên hai vệt chồng lên nhau
    // là nhân hai lần và chỗ giao nhau đậm sì lại. Bây giờ các vệt vẽ chồng
    // lên nhau BÊN TRONG lớp này theo kiểu thường (vệt sau che vệt trước, vẫn
    // đúng màu đó), rồi cả lớp mới hoà một lần với trang. Chồng bao nhiêu vệt
    // cùng màu thì vẫn ra đúng màu ấy.
    //
    // isolation: "isolate" là thứ bắt các vệt con hoà với nhau trong lớp này
    // thay vì hoà thẳng xuống trang.
    <div
      className="pointer-events-none absolute inset-0 z-[5]"
      style={{ mixBlendMode: "multiply", isolation: "isolate" }}
    >
      {marks.map((m) => (
        <div
          key={m.id}
          className="absolute"
          style={{
            left: `${m.xPct}%`,
            top: m.yPx,
            width: `${m.widthPct}%`,
            height: m.heightPx,
            background: m.color,
            borderRadius: 3,
          }}
        />
      ))}
    </div>
  );
}

/**
 * Bề rộng, chỗ đứng và chiều cao của một khối chữ hoặc một bảng.
 *
 * Bề rộng và độ lệch tính theo PHẦN TRĂM bề rộng trang để trang co giãn thì
 * khối cũng co giãn theo; chiều cao tính theo điểm ảnh vì chiều cao do nội
 * dung quyết định chứ không do trang. Bỏ trống hết = kín trang, sát lề trái,
 * cao tùy nội dung — đúng như trước khi có các nút kéo này.
 */
export function boxStyle(node: {
  widthPct?: number;
  offsetPct?: number;
  heightPx?: number | null;
}): React.CSSProperties {
  return {
    width: `${node.widthPct ?? 100}%`,
    marginLeft: `${node.offsetPct ?? 0}%`,
    height: node.heightPx ?? undefined,
  };
}

/**
 * Vẽ nội dung một trang giáo trình, ở chế độ CHỈ ĐỌC.
 *
 * Dùng chung cho cả hai nơi: bản xem trước của admin và màn hình học của học
 * viên. Đây là điều kiện để "admin soạn thế nào, học viên thấy đúng thế ấy" —
 * hai hàm vẽ riêng thì sớm muộn cũng lệch nhau.
 *
 * Ô bài tập không vẽ ở đây mà giao ra ngoài qua renderExercise, vì admin và
 * học viên cần hai thứ khác hẳn nhau: một bên là ô sửa được kèm thanh công
 * cụ, một bên là ô làm bài có chấm điểm.
 */
export default function PageRender({
  content,
  renderExercise,
}: {
  content: PageContent;
  renderExercise: (blockId: number) => ReactNode;
}) {
  return (
    <div className="flex flex-col">
      {content.nodes.map((n) => (
        <NodeView key={n.id} node={n} renderExercise={renderExercise} />
      ))}
    </div>
  );
}

function NodeView({
  node,
  renderExercise,
}: {
  node: PageNode;
  renderExercise: (blockId: number) => ReactNode;
}) {
  switch (node.kind) {
    case "text":
      return <TextView node={node} />;
    case "image":
      return <ImageView node={node} />;
    case "table":
      return <TableView node={node} />;
    case "spacer":
      return <div style={{ height: node.heightPx }} />;
    case "exercise":
      return <div className="my-1">{renderExercise(node.blockId)}</div>;
    default:
      return null;
  }
}

export function TextView({ node }: { node: TextNode }) {
  return (
    <div
      style={{
        ...boxStyle(node),
        overflow: node.heightPx ? "auto" : undefined,
        fontFamily: fontCss(node.font),
        fontSize: node.size,
        lineHeight: node.lineHeight ?? 1.7,
        textAlign: node.align,
        background: node.bg || undefined,
        // Có nền thì chừa chút lề trong, không thì chữ dính sát mép màu
        padding: node.bg ? "6px 10px" : undefined,
        borderRadius: node.bg ? 6 : undefined,
      }}
      className="whitespace-pre-wrap break-words"
      // HTML ở đây đã được LÀM SẠCH Ở MÁY CHỦ trước khi ghi xuống cơ sở dữ
      // liệu (sanitizePage trong src/lib/pageContent.ts). Không bao giờ đưa
      // thẳng chữ người dùng gõ vào đây mà chưa qua bước đó.
      dangerouslySetInnerHTML={{ __html: node.html || "<br>" }}
    />
  );
}

export function ImageView({ node }: { node: ImageNode }) {
  const justify =
    node.align === "center"
      ? "center"
      : node.align === "right"
        ? "flex-end"
        : "flex-start";

  return (
    <figure className="my-2 flex flex-col" style={{ alignItems: justify }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={fileUrlFromId(node.assetId)}
        alt={node.caption || "Ảnh trong giáo trình"}
        style={{ width: `${node.widthPct}%` }}
        className="h-auto rounded-md"
      />
      {node.caption && (
        <figcaption className="mt-1 text-xs text-[var(--cp-text-muted)]">
          {node.caption}
        </figcaption>
      )}
    </figure>
  );
}

export function TableView({ node }: { node: TableNode }) {
  return (
    <div className="my-2 overflow-auto" style={boxStyle(node)}>
      <table
        className="w-full border-collapse"
        style={{ fontFamily: fontCss(node.font), fontSize: node.size }}
      >
        <tbody>
          {node.rows.map((row, ri) => (
            <tr key={ri}>
              {row.map((cell, ci) => {
                const isHead = node.headerRow && ri === 0;
                const Tag = isHead ? "th" : "td";
                return (
                  <Tag
                    key={ci}
                    className={[
                      "border border-[var(--cp-border-strong)] px-2.5 py-1.5 align-top",
                      isHead ? "bg-[#faf3e3] font-semibold" : "",
                    ].join(" ")}
                    dangerouslySetInnerHTML={{ __html: cell || "<br>" }}
                  />
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
