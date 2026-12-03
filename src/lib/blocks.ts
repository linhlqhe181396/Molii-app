// Đọc và ghi ô bài tập.

import "server-only";

import { db } from "./db";
import { parseJson, stringifyJson } from "./json";
import {
  BlockAnswerKey,
  BlockContent,
  BlockDto,
  BlockType,
  Placement,
  emptyAnswerKey,
  emptyContent,
} from "./types";

/**
 * Đọc các ô bài tập của một đầu mục.
 *
 * Tham số includeAnswers là chốt chặn quan trọng nhất của cả hệ thống chấm
 * điểm. Chỉ đặt true khi người xem là ADMIN. Với học viên đang làm bài, để
 * false — nếu không, đáp án sẽ nằm trong dữ liệu gửi xuống trình duyệt và
 * chỉ cần mở công cụ nhà phát triển là xem được hết.
 */
export async function getBlocksForEntry(
  tocEntryId: number,
  includeAnswers: boolean,
): Promise<BlockDto[]> {
  const rows = await db.exerciseBlock.findMany({
    where: { tocEntryId },
    orderBy: { id: "asc" },
  });

  return rows.map((r) => toDto(r, includeAnswers));
}

type BlockRow = {
  id: number;
  blockType: number;
  heading: string | null;
  placement: string;
  posXPct: number | null;
  posYPx: number | null;
  widthPct: number | null;
  heightPx: number | null;
  fontKey: string | null;
  fontSize: number | null;
  textColor: string | null;
  textAlign: string | null;
  textFlags: string | null;
  contentJson: string;
  answerKeyJson: string | null;
};

export function toDto(row: BlockRow, includeAnswers: boolean): BlockDto {
  const blockType = row.blockType as BlockType;
  const content = parseJson<BlockContent>(
    row.contentJson,
    emptyContent(blockType),
  );

  const dto: BlockDto = {
    id: row.id,
    blockType,
    heading: row.heading,
    placement: row.placement as Placement,
    posXPct: row.posXPct,
    posYPx: row.posYPx,
    widthPct: row.widthPct,
    heightPx: row.heightPx,
    fontKey: row.fontKey,
    fontSize: row.fontSize,
    textColor: row.textColor,
    textAlign: row.textAlign,
    textFlags: row.textFlags,
    content,
  };

  if (includeAnswers) {
    dto.answerKey = parseJson<BlockAnswerKey>(
      row.answerKeyJson,
      emptyAnswerKey(blockType),
    );
  }

  return dto;
}

/** Tạo ô bài tập mới, nội dung rỗng theo đúng loại. */
export async function createBlock(input: {
  bookId: number;
  tocEntryId: number;
  blockType: BlockType;
  placement: Placement;
  posXPct?: number | null;
  posYPx?: number | null;
  widthPct?: number | null;
}): Promise<number> {
  const content = emptyContent(input.blockType);
  const answerKey = emptyAnswerKey(input.blockType);

  const created = await db.exerciseBlock.create({
    data: {
      bookId: input.bookId,
      tocEntryId: input.tocEntryId,
      blockType: input.blockType,
      placement: input.placement,
      // Chỉ ô ĐÈ mới có toạ độ. Ô CHÈN nằm trong dòng chảy nội dung, vị trí
      // của nó do chính trang quyết định.
      posXPct: input.placement === "de" ? (input.posXPct ?? 10) : null,
      posYPx: input.placement === "de" ? (input.posYPx ?? 80) : null,
      widthPct: input.widthPct ?? (input.placement === "de" ? 60 : 100),
      contentJson: stringifyJson(content),
      answerKeyJson: answerKey === null ? null : stringifyJson(answerKey),
    },
  });

  return created.id;
}
