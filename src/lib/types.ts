// Cấu trúc dữ liệu của 8 loại ô bài tập.
//
// Mỗi loại có 3 phần:
//   Content   — đề bài, ĐƯỢC PHÉP gửi về trình duyệt
//   AnswerKey — đáp án, KHÔNG BAO GIỜ gửi về trình duyệt khi đang làm bài
//   Answers   — bài làm của học viên
//
// Quy ước chung: mọi mảng đều theo thứ tự câu hỏi, phần tử thứ i của
// Answers ứng với câu hỏi thứ i.

// Loại 1–8 là ô bài tập. Loại 9–10 là nội dung thuần túy: một đoạn âm thanh
// hoặc một tấm ảnh admin gắn thêm vào giáo trình cho học viên nghe/xem.
// Chúng dùng chung mọi cơ chế đặt vị trí với ô bài tập, chỉ khác là không
// có câu hỏi và không chấm điểm.
export type BlockType = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export const BLOCK_TYPE_NAMES: Record<BlockType, string> = {
  1: "Nghe và nhắc lại",
  2: "Nghe và viết lại phiên âm",
  3: "Chọn ảnh phù hợp với hội thoại",
  4: "Nghe và chọn âm tiết",
  5: "Chọn đáp án đúng",
  6: "Nghe và chọn ảnh phù hợp với hội thoại",
  7: "Nghe và chọn đáp án đúng",
  8: "Nối câu / chọn từ điền vào chỗ trống",
  9: "Đoạn âm thanh",
  10: "Ảnh",
};

/** Loại 9, 10 không phải bài tập — chỉ là nội dung để nghe và xem. */
export const MEDIA_BLOCK_TYPES: BlockType[] = [9, 10];

/** Những loại không chấm điểm. */
export const UNGRADED_BLOCK_TYPES: BlockType[] = [1, 9, 10];

/** Những loại có file âm thanh. */
export const AUDIO_BLOCK_TYPES: BlockType[] = [2, 4, 6, 7, 9];

// ─────────────────────────────────────────────────────────────
// Loại 1 — Nghe và nhắc lại
// ─────────────────────────────────────────────────────────────

export interface Type1Item {
  imageAssetId?: number | null;
  text: string;
  audioAssetId?: number | null;
}

export interface Type1Content {
  prompt: string;
  items: Type1Item[];
}

/** Không có đáp án. Bài làm chỉ tồn tại trên trình duyệt, không lưu. */
export type Type1AnswerKey = null;
export type Type1Answers = never[];

// ─────────────────────────────────────────────────────────────
// Loại 2 — Nghe và viết lại phiên âm (loại DUY NHẤT phải gõ chữ)
// ─────────────────────────────────────────────────────────────

export interface Type2Item {
  hintBefore?: string;
  hintAfter?: string;
}

export interface Type2Content {
  prompt: string;
  audioAssetId?: number | null;
  items: Type2Item[];
}

export interface Type2AnswerKey {
  answers: string[];
}

/** Học viên gõ chữ. Phần tử rỗng = chưa làm. */
export type Type2Answers = string[];

// ─────────────────────────────────────────────────────────────
// Loại 3 — Chọn ảnh phù hợp với hội thoại (không có audio)
// ─────────────────────────────────────────────────────────────

export interface LabeledImage {
  label: string; // "A", "B", "C"...
  assetId: number | null;
}

export interface LabeledText {
  label: string;
  text: string;
}

export interface Type3Content {
  prompt: string;
  images: LabeledImage[];
  dialogs: LabeledText[];
}

export interface Type3AnswerKey {
  /** Nhãn hội thoại đúng cho từng ảnh, theo thứ tự ảnh */
  answers: string[];
}

/** Nhãn hội thoại học viên chọn cho từng ảnh. Chuỗi rỗng = chưa chọn. */
export type Type3Answers = string[];

// ─────────────────────────────────────────────────────────────
// Loại 4 — Nghe và chọn âm tiết (2 lựa chọn mỗi câu)
// ─────────────────────────────────────────────────────────────

export interface ChoiceQuestion {
  text?: string;
  options: string[];
}

export interface Type4Content {
  prompt: string;
  audioAssetId?: number | null;
  questions: ChoiceQuestion[];
}

export interface Type4AnswerKey {
  /** Chỉ số lựa chọn đúng (0 hoặc 1) cho từng câu */
  answers: number[];
}

/** Chỉ số học viên chọn. -1 = chưa chọn. */
export type Type4Answers = number[];

// ─────────────────────────────────────────────────────────────
// Loại 5 — Chọn đáp án đúng (3 lựa chọn, không audio)
// ─────────────────────────────────────────────────────────────

export interface Type5Content {
  prompt: string;
  questions: ChoiceQuestion[];
}

export interface Type5AnswerKey {
  answers: number[];
}

export type Type5Answers = number[];

// ─────────────────────────────────────────────────────────────
// Loại 6 — Nghe và chọn ảnh phù hợp với hội thoại
// ─────────────────────────────────────────────────────────────

export interface Type6Content {
  prompt: string;
  audioAssetId?: number | null;
  images: LabeledImage[];
  /** Số ô trả lời (1, 2, 3...) */
  slotCount: number;
}

export interface Type6AnswerKey {
  /** Nhãn ảnh đúng cho từng ô, theo thứ tự ô */
  answers: string[];
}

export type Type6Answers = string[];

// ─────────────────────────────────────────────────────────────
// Loại 7 — Nghe và chọn đáp án đúng (giống loại 5, có audio)
// ─────────────────────────────────────────────────────────────

export interface Type7Content {
  prompt: string;
  audioAssetId?: number | null;
  questions: ChoiceQuestion[];
}

export interface Type7AnswerKey {
  answers: number[];
}

export type Type7Answers = number[];

// ─────────────────────────────────────────────────────────────
// Loại 8 — Nối câu / chọn từ điền vào chỗ trống (danh sách xổ xuống)
// ─────────────────────────────────────────────────────────────

export interface Type8Content {
  prompt: string;
  /** Các lựa chọn A, B, C... hiển thị trong danh sách xổ xuống */
  choices: LabeledText[];
  questions: { text: string }[];
}

export interface Type8AnswerKey {
  /** Nhãn lựa chọn đúng cho từng câu */
  answers: string[];
}

export type Type8Answers = string[];

// ─────────────────────────────────────────────────────────────
// Loại 9 — Đoạn âm thanh (không phải bài tập)
// ─────────────────────────────────────────────────────────────

export interface Type9Content {
  /** Nhãn hiện phía trên trình phát, ví dụ "Hội thoại bài 3" */
  caption: string;
  audioAssetId?: number | null;
}

// ─────────────────────────────────────────────────────────────
// Loại 10 — Ảnh (không phải bài tập)
// ─────────────────────────────────────────────────────────────

export interface Type10Content {
  caption: string;
  imageAssetId?: number | null;
}

// ─────────────────────────────────────────────────────────────
// Kiểu gộp
// ─────────────────────────────────────────────────────────────

export type BlockContent =
  | Type1Content
  | Type2Content
  | Type3Content
  | Type4Content
  | Type5Content
  | Type6Content
  | Type7Content
  | Type8Content
  | Type9Content
  | Type10Content;

export type BlockAnswerKey =
  | Type1AnswerKey
  | Type2AnswerKey
  | Type3AnswerKey
  | Type4AnswerKey
  | Type5AnswerKey
  | Type6AnswerKey
  | Type7AnswerKey
  | Type8AnswerKey;

export type BlockAnswers = string[] | number[];

/** Vị trí đặt ô bài tập trong dải giáo trình. */
export type Placement = "chen" | "de";

/**
 * Ô bài tập gửi xuống trình duyệt.
 *
 * answerKey CHỈ được điền khi người xem là admin. Với học viên đang làm bài,
 * trường này luôn phải là undefined.
 */
export interface BlockDto {
  id: number;
  blockType: BlockType;
  heading: string | null;
  placement: Placement;
  /** Chỉ dùng cho placement = 'de': ngang theo phần trăm bề rộng trang */
  posXPct: number | null;
  /** Chỉ dùng cho placement = 'de': dọc theo ĐIỂM ẢNH tính từ mép trên trang */
  posYPx: number | null;
  widthPct: number | null;
  /** Chiều cao admin tự kéo (điểm ảnh). null = tự co theo nội dung. */
  heightPx: number | null;
  /** Kiểu chữ áp cho cả ô — null = theo mặc định của trang */
  fontKey: string | null;
  fontSize: number | null;
  textColor: string | null;
  /** Căn lề phần nhập chữ trong ô: 'left' | 'center' | 'right' | null */
  textAlign: string | null;
  /** Kiểu chữ bật thêm, ghép bằng dấu phẩy: 'b','i','u','s' */
  textFlags: string | null;
  content: BlockContent;
  answerKey?: BlockAnswerKey;
}

/** Kết quả chấm một ô bài tập. */
export interface GradeResult {
  correct: number;
  total: number;
  /** Đúng/sai từng câu — chỉ trả về SAU KHI đã nộp bài */
  perQuestion: boolean[];
}

// ─────────────────────────────────────────────────────────────
// Nội dung rỗng mặc định khi admin tạo ô bài tập mới
// ─────────────────────────────────────────────────────────────

export function emptyContent(type: BlockType): BlockContent {
  switch (type) {
    case 1:
      return { prompt: "Nghe và nhắc lại", items: [] } as Type1Content;
    case 2:
      return {
        prompt: "Nghe và viết lại phiên âm",
        audioAssetId: null,
        items: [],
      } as Type2Content;
    case 3:
      return {
        prompt: "Chọn ảnh phù hợp với hội thoại",
        images: [],
        dialogs: [],
      } as Type3Content;
    case 4:
      return {
        prompt: "Nghe và chọn âm tiết nghe được",
        audioAssetId: null,
        questions: [],
      } as Type4Content;
    case 5:
      return { prompt: "Chọn đáp án đúng", questions: [] } as Type5Content;
    case 6:
      return {
        prompt: "Nghe và chọn ảnh phù hợp với hội thoại",
        audioAssetId: null,
        images: [],
        slotCount: 0,
      } as Type6Content;
    case 7:
      return {
        prompt: "Nghe và chọn đáp án đúng",
        audioAssetId: null,
        questions: [],
      } as Type7Content;
    case 8:
      return {
        prompt: "Nối câu / chọn từ thích hợp điền vào chỗ trống",
        choices: [],
        questions: [],
      } as Type8Content;
    case 9:
      return { caption: "", audioAssetId: null } as Type9Content;
    case 10:
      return { caption: "", imageAssetId: null } as Type10Content;
  }
}

export function emptyAnswerKey(type: BlockType): BlockAnswerKey {
  if (UNGRADED_BLOCK_TYPES.includes(type)) return null;
  return { answers: [] } as BlockAnswerKey;
}

/**
 * Bài làm rỗng ban đầu, đúng độ dài và đúng kiểu cho từng loại.
 *
 * Mảng bài làm phải dài đúng bằng số câu hỏi ngay từ đầu. Nếu để mảng rỗng
 * rồi ghi dần vào chỉ số bất kỳ, JavaScript sẽ chèn phần tử trống ở giữa và
 * đáp án bị lệch chỗ khi chấm.
 */
export function emptyAnswers(
  type: BlockType,
  content: BlockContent,
): BlockAnswers {
  const n = countQuestions(type, content);
  // Loại 4, 5, 7 trả lời bằng chỉ số lựa chọn; -1 nghĩa là chưa chọn
  if (type === 4 || type === 5 || type === 7) {
    return new Array(n).fill(-1) as number[];
  }
  return new Array(n).fill("") as string[];
}

/** Số câu hỏi của một ô bài tập — dùng làm mẫu số khi tính điểm. */
export function countQuestions(type: BlockType, content: BlockContent): number {
  switch (type) {
    case 1:
    case 9:
    case 10:
      return 0; // không chấm điểm
    case 2:
      return (content as Type2Content).items?.length ?? 0;
    case 3:
      return (content as Type3Content).images?.length ?? 0;
    case 4:
      return (content as Type4Content).questions?.length ?? 0;
    case 5:
      return (content as Type5Content).questions?.length ?? 0;
    case 6:
      return (content as Type6Content).slotCount ?? 0;
    case 7:
      return (content as Type7Content).questions?.length ?? 0;
    case 8:
      return (content as Type8Content).questions?.length ?? 0;
    default:
      return 0;
  }
}
