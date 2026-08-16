// SQLite không có kiểu JSON riêng nên mọi cột JSON lưu dưới dạng chuỗi.
// Tập trung việc đọc/ghi vào đây thay vì gọi JSON.parse rải rác khắp nơi —
// nhờ vậy sau này muốn chuyển sang PostgreSQL chỉ phải sửa một file.

/**
 * Đọc chuỗi JSON từ cơ sở dữ liệu.
 * Trả về giá trị mặc định nếu chuỗi rỗng, null, hoặc hỏng —
 * dữ liệu hỏng không được phép làm sập cả trang.
 */
export function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    const value = JSON.parse(raw);
    return (value ?? fallback) as T;
  } catch {
    console.error("[json] Không đọc được chuỗi JSON:", raw.slice(0, 200));
    return fallback;
  }
}

/** Chuyển giá trị thành chuỗi để lưu vào cơ sở dữ liệu. */
export function stringifyJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}
