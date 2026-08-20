import Link from "next/link";
import RestoreBookButton from "./RestoreBookButton";

export type MissingReason = "badId" | "deleted" | "never";

/**
 * Màn hình thay cho lỗi 404 trơ trọi khi mở một giáo trình không vào được.
 *
 * Trang 404 mặc định chỉ nói "không tìm thấy trang", đúng nhưng vô dụng: nhìn
 * vào đó không biết là gõ nhầm số, hay giáo trình đã bị xóa, hay máy chủ hỏng.
 * Ở đây nói thẳng lý do và cho lối quay lại.
 */
export default function BookMissing({
  bookId,
  reason,
  deletedAt,
}: {
  bookId: string;
  reason: MissingReason;
  deletedAt?: Date | null;
}) {
  const title =
    reason === "badId"
      ? "Địa chỉ không đúng"
      : reason === "deleted"
        ? "Giáo trình này đã bị xóa"
        : "Không có giáo trình này";

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 text-5xl text-[#c9b791]">中</div>

      <h1 className="mb-2 text-xl font-semibold">{title}</h1>

      <div className="mb-6 max-w-[520px] space-y-2 text-sm text-[var(--cp-text-muted)]">
        {reason === "badId" && (
          <p>
            Phần số trong địa chỉ (<b>{bookId}</b>) không phải một con số hợp
            lệ. Hãy vào giáo trình từ trang quản trị thay vì gõ tay địa chỉ.
          </p>
        )}

        {reason === "deleted" && (
          <>
            <p>
              Giáo trình số <b>{bookId}</b> đã bị xóa
              {deletedAt
                ? ` lúc ${new Intl.DateTimeFormat("vi-VN", {
                    dateStyle: "short",
                    timeStyle: "short",
                  }).format(deletedAt)}`
                : ""}
              , nên không mở ra để sửa được nữa.
            </p>
            <p>
              Xóa nhầm cũng không mất gì: file PDF, mục lục, các ô bài tập và
              các vết cắt đều còn nguyên. Bấm nút dưới đây là giáo trình hiện
              lại y như cũ.
            </p>
          </>
        )}

        {reason === "never" && (
          <p>
            Không có giáo trình nào mang số <b>{bookId}</b> trong cơ sở dữ
            liệu. Thường là do địa chỉ cũ còn trong lịch sử trình duyệt, hoặc
            do đang mở một bản dữ liệu khác.
          </p>
        )}
      </div>

      {reason === "deleted" ? (
        <div className="flex flex-col items-center gap-3">
          <RestoreBookButton bookId={bookId} />
          <Link href="/admin" className="cp-btn cp-btn-ghost text-sm">
            Về trang quản trị
          </Link>
        </div>
      ) : (
        <Link href="/admin" className="cp-btn cp-btn-primary">
          Về trang quản trị
        </Link>
      )}
    </main>
  );
}
