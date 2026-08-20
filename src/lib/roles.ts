// Ba vai trò và ai được làm gì.
//
// Toàn bộ luật phân quyền gom về một file. Rải các phép kiểm tra
// `role === "manager"` khắp nơi thì đến lúc đổi luật sẽ sót, mà sót phân
// quyền là loại lỗi không ai nhìn thấy cho tới khi có người làm bậy.
//
// File này KHÔNG có "server-only": giao diện cũng cần biết để ẩn nút đi.
// Ẩn nút chỉ là phép lịch sự với người dùng — chốt chặn thật nằm ở tầng API,
// và tầng API dùng đúng những hàm dưới đây.

export type Role = "manager" | "admin" | "student";

export const ROLE_LABELS: Record<Role, string> = {
  manager: "Quản lý",
  admin: "Quản trị viên",
  student: "Học viên",
};

export function isRole(value: unknown): value is Role {
  return value === "manager" || value === "admin" || value === "student";
}

/** Người của nhà trường — quản lý hoặc quản trị viên. */
export function isStaff(role: Role): boolean {
  return role === "manager" || role === "admin";
}

export function isManager(role: Role): boolean {
  return role === "manager";
}

/** Trang chủ của từng vai trò — nơi đưa người ta tới sau khi đăng nhập. */
export function homeFor(role: Role): string {
  if (role === "manager") return "/manager";
  if (role === "admin") return "/admin";
  return "/home";
}

/**
 * Bảng quyền.
 *
 * Nguyên tắc chia: quản lý là quản trị viên CỘNG THÊM vài việc, chứ không
 * phải một vai trò lấy bớt quyền của ai. Quản trị viên giữ nguyên mọi thứ họ
 * vẫn làm được từ trước — kể cả xóa giáo trình và xóa lớp. Quản lý có thêm ba
 * việc mà trước đây không ai làm được: xóa quản trị viên, xem và đặt lại mật
 * khẩu của họ, đổi logo.
 */
export const CAN = {
  /** Vào khu vực quản trị */
  enterAdminArea: isStaff,

  /** Vào khu vực quản lý */
  enterManagerArea: isManager,

  // ── Quản trị viên và quản lý đều làm được (giữ nguyên như trước) ──
  editBook: isStaff,
  createBook: isStaff,
  deleteBook: isStaff,
  createClass: isStaff,
  deleteClass: isStaff,
  createStudent: isStaff,
  createAdmin: isStaff,
  assignHomework: isStaff,

  // ── Riêng của quản lý ──
  deleteAdmin: isManager,
  changeLogo: isManager,
  viewAdminPasswords: isManager,
} as const;
