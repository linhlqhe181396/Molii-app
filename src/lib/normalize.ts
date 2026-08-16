// Chuẩn hóa văn bản trước khi so khớp đáp án (mục 7.3 của bản đặc tả).
//
// Áp dụng cho CẢ đáp án của admin LẪN câu trả lời của học viên.
// Chỉ loại 2 dùng tới file này — các loại còn lại đều là chọn, không gõ chữ.

/**
 * Các dấu câu bị bỏ qua khi so khớp.
 * Gồm cả dấu câu tiếng Trung (toàn giác) và dấu câu Latin (bán giác).
 */
const PUNCTUATION =
  /[，。？！：；、《》（）「」『』〈〉【】…—·"'"'“”‘’,.?!:;()<>[\]{}\-_/\\|~`@#$%^&*+=]/g;

/**
 * Chuẩn hóa một chuỗi đáp án.
 *
 * Thứ tự các bước rất quan trọng:
 *   1. NFC   — gộp chữ cái và dấu thanh rời thành một ký tự duy nhất
 *   2. thường — không phân biệt hoa/thường
 *   3. bỏ dấu câu
 *   4. bỏ mọi khoảng trắng
 *   5. NFC lần nữa cho chắc
 *
 * DẤU THANH ĐƯỢC GIỮ NGUYÊN. "ni hao" KHÔNG tính là đúng khi đáp án
 * là "nǐ hǎo" — đây là quy định của giáo viên, không phải thiếu sót.
 *
 * Bước 1 là bước dễ bị bỏ sót nhất và cũng nguy hiểm nhất. Ký tự "ǐ" có
 * hai cách mã hóa trong Unicode: một ký tự liền, hoặc chữ "i" cộng dấu
 * thanh rời. Hai cách hiển thị giống hệt nhau trên màn hình nhưng máy
 * tính coi là hai chuỗi khác nhau. Bộ gõ pinyin trên các máy khác nhau
 * có thể cho ra dạng khác nhau. Không có bước này, hệ thống sẽ chấm sai
 * mà nhìn vào màn hình không ai hiểu tại sao.
 */
export function normalizeAnswer(input: string | null | undefined): string {
  if (!input) return "";
  return input
    .normalize("NFC")
    .toLowerCase()
    .replace(PUNCTUATION, "")
    .replace(/\s+/g, "")
    .normalize("NFC");
}

/** So khớp câu trả lời gõ chữ với đáp án. */
export function textAnswerMatches(
  studentAnswer: string | null | undefined,
  correctAnswer: string | null | undefined,
): boolean {
  const a = normalizeAnswer(studentAnswer);
  const b = normalizeAnswer(correctAnswer);
  // Đáp án rỗng thì không câu trả lời nào tính là đúng.
  if (!b) return false;
  return a === b;
}

/**
 * Chuẩn hóa nhãn lựa chọn (A, B, C...).
 * Dùng cho loại 3, 6, 8 — nơi đáp án là một nhãn chữ cái.
 */
export function normalizeLabel(input: string | null | undefined): string {
  if (!input) return "";
  return input.normalize("NFC").trim().toUpperCase();
}

export function labelMatches(
  studentLabel: string | null | undefined,
  correctLabel: string | null | undefined,
): boolean {
  const b = normalizeLabel(correctLabel);
  if (!b) return false;
  return normalizeLabel(studentLabel) === b;
}
