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
    orderBy: [{ anchorPage: "asc" }, { flowOrder: "asc" }, { id: "asc" }],
  });

  return rows.map((r) => toDto(r, includeAnswers));
}

type BlockRow = {
  id: number;
  blockType: number;
  heading: string | null;
  placement: string;
  anchorPage: number;
  flowOrder: number | null;
  posXPct: number | null;
  posYPct: number | null;
  widthPct: number | null;
  heightPx: number | null;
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
    anchorPage: row.anchorPage,
    flowOrder: row.flowOrder,
    posXPct: row.posXPct,
    posYPct: row.posYPct,
    widthPct: row.widthPct,
    heightPx: row.heightPx,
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
  anchorPage: number;
  flowOrder?: number | null;
  posXPct?: number | null;
  posYPct?: number | null;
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
      anchorPage: input.anchorPage,
      flowOrder: input.flowOrder ?? null,
      posXPct: input.posXPct ?? null,
      posYPct: input.posYPct ?? null,
      widthPct: input.widthPct ?? null,
      contentJson: stringifyJson(content),
      answerKeyJson: answerKey === null ? null : stringifyJson(answerKey),
    },
  });

  return created.id;
}

/** Số thứ tự tiếp theo cho ô bài tập chèn sau một trang. */
export async function nextFlowOrder(
  tocEntryId: number,
  anchorPage: number,
): Promise<number> {
  const last = await db.exerciseBlock.findFirst({
    where: { tocEntryId, anchorPage, placement: "chen" },
    orderBy: { flowOrder: "desc" },
    select: { flowOrder: true },
  });
  return (last?.flowOrder ?? -1) + 1;
}
