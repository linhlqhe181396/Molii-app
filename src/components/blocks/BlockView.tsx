"use client";

import { fileUrlFromId } from "./assetUrl";
import AudioPlayer from "../media/AudioPlayer";
import ImageZoom from "../media/ImageZoom";
import ExerciseCard from "./ExerciseCard";
import AssignedExerciseCard from "./AssignedExerciseCard";
import type { BlockDto, Type9Content, Type10Content } from "@/lib/types";

/**
 * Hiển thị một ô cho HỌC VIÊN xem.
 *
 * Loại 9 và 10 chỉ là nội dung — nghe và xem. Loại 1 đến 8 là ô bài tập, có
 * chấm điểm và tự động lưu, giao cho ExerciseCard lo.
 *
 * Dữ liệu vào đây KHÔNG BAO GIỜ chứa đáp án: máy chủ chỉ gửi kèm đáp án khi
 * người gọi là admin.
 */
export default function BlockView({
  block,
  assignedItemId,
}: {
  block: BlockDto;
  /** Khác null = ô này đang được làm ở chế độ ĐƯỢC GIAO, có đồng hồ và số lần */
  assignedItemId?: number | null;
}) {
  if (block.blockType === 9) {
    const c = block.content as Type9Content;
    if (!c.audioAssetId) return null;

    return (
      <div className="my-3">
        {c.caption && (
          <div className="mb-1.5 text-sm font-medium">{c.caption}</div>
        )}
        <AudioPlayer src={fileUrlFromId(c.audioAssetId)} />
      </div>
    );
  }

  if (block.blockType === 10) {
    const c = block.content as Type10Content;
    if (!c.imageAssetId) return null;

    return (
      <figure className="my-3">
        <ImageZoom
          src={fileUrlFromId(c.imageAssetId)}
          alt={c.caption || "Ảnh trong giáo trình"}
        />
        {c.caption && (
          <figcaption className="mt-1.5 text-center text-xs text-[var(--cp-text-muted)]">
            {c.caption}
          </figcaption>
        )}
      </figure>
    );
  }

  if (assignedItemId != null) {
    return <AssignedExerciseCard block={block} itemId={assignedItemId} />;
  }

  return <ExerciseCard block={block} />;
}
