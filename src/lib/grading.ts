// Chấm điểm — CHỈ chạy trên máy chủ.
//
// File này không bao giờ được import vào một component có "use client".
// Nếu lỡ import, đáp án sẽ bị đóng gói vào mã JavaScript gửi xuống trình
// duyệt và học viên mở công cụ nhà phát triển là xem được toàn bộ.

import "server-only";

import { labelMatches, textAnswerMatches } from "./normalize";
import {
  BlockAnswerKey,
  BlockAnswers,
  BlockContent,
  BlockType,
  GradeResult,
  Type2AnswerKey,
  Type3AnswerKey,
  Type4AnswerKey,
  Type5AnswerKey,
  Type6AnswerKey,
  Type7AnswerKey,
  Type8AnswerKey,
  countQuestions,
} from "./types";

/**
 * Chấm một ô bài tập.
 *
 * Điểm = số câu đúng / tổng số câu. Mọi câu có trọng số bằng nhau,
 * không có điểm một phần cho câu trả lời gần đúng.
 *
 * Mẫu số lấy từ ĐỀ BÀI chứ không lấy từ số câu học viên đã trả lời.
 * Nếu lấy theo số câu đã trả lời, học viên chỉ cần làm 1 câu đúng rồi
 * nộp là được 1/1 = 100%.
 */
export function gradeBlock(
  blockType: BlockType,
  content: BlockContent,
  answerKey: BlockAnswerKey,
  answers: BlockAnswers | null | undefined,
): GradeResult {
  const total = countQuestions(blockType, content);

  // Loại 1 không chấm điểm.
  if (blockType === 1 || total === 0) {
    return { correct: 0, total: 0, perQuestion: [] };
  }

  if (!answerKey) {
    return { correct: 0, total, perQuestion: new Array(total).fill(false) };
  }

  const given = Array.isArray(answers) ? answers : [];
  const perQuestion: boolean[] = [];

  for (let i = 0; i < total; i++) {
    perQuestion.push(isQuestionCorrect(blockType, answerKey, given, i));
  }

  return {
    correct: perQuestion.filter(Boolean).length,
    total,
    perQuestion,
  };
}

function isQuestionCorrect(
  blockType: BlockType,
  answerKey: BlockAnswerKey,
  given: BlockAnswers,
  index: number,
): boolean {
  switch (blockType) {
    // Gõ chữ — loại duy nhất cần chuẩn hóa Unicode và bỏ dấu câu
    case 2: {
      const key = (answerKey as Type2AnswerKey).answers?.[index];
      const value = given[index];
      return textAnswerMatches(
        typeof value === "string" ? value : "",
        key,
      );
    }

    // Chọn theo nhãn chữ cái
    case 3: {
      const key = (answerKey as Type3AnswerKey).answers?.[index];
      const value = given[index];
      return labelMatches(typeof value === "string" ? value : "", key);
    }
    case 6: {
      const key = (answerKey as Type6AnswerKey).answers?.[index];
      const value = given[index];
      return labelMatches(typeof value === "string" ? value : "", key);
    }
    case 8: {
      const key = (answerKey as Type8AnswerKey).answers?.[index];
      const value = given[index];
      return labelMatches(typeof value === "string" ? value : "", key);
    }

    // Chọn theo chỉ số lựa chọn
    case 4: {
      const key = (answerKey as Type4AnswerKey).answers?.[index];
      return isIndexMatch(given[index], key);
    }
    case 5: {
      const key = (answerKey as Type5AnswerKey).answers?.[index];
      return isIndexMatch(given[index], key);
    }
    case 7: {
      const key = (answerKey as Type7AnswerKey).answers?.[index];
      return isIndexMatch(given[index], key);
    }

    default:
      return false;
  }
}

function isIndexMatch(
  value: string | number | undefined,
  key: number | undefined,
): boolean {
  // key có thể là 0 nên phải so sánh với undefined/null, không dùng !key
  if (key === undefined || key === null || key < 0) return false;
  if (typeof value !== "number") return false;
  if (value < 0) return false; // -1 = chưa chọn
  return value === key;
}

/**
 * Bỏ đáp án ra khỏi dữ liệu trước khi gửi về trình duyệt.
 *
 * Mọi API trả về ô bài tập cho học viên PHẢI đi qua hàm này.
 * Đây là chốt chặn cuối cùng chống lộ đáp án.
 */
export function stripAnswerKey<T extends Record<string, unknown>>(
  block: T,
): Omit<T, "answerKeyJson" | "frozenAnswerKeyJson"> {
  const clone = { ...block } as Record<string, unknown>;
  delete clone.answerKeyJson;
  delete clone.frozenAnswerKeyJson;
  return clone as Omit<T, "answerKeyJson" | "frozenAnswerKeyJson">;
}
