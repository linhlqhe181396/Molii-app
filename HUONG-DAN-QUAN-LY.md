# Vai trò Quản lý (manager)

## 1. Tạo tài khoản quản lý

Chỉ tạo được **bằng lệnh**, không có nút nào trên giao diện — để không ai tự nâng quyền cho mình.

```
npm run user -- quanly matkhau123 manager
```

Hệ thống chỉ chấp nhận **một** quản lý. Tạo người thứ hai sẽ bị từ chối và báo tên người đang giữ vai trò đó. Muốn đổi mật khẩu:

```
npm run user -- quanly matkhaumoi
```

Sau khi tạo, chạy lại `npm run build` rồi `npm start`, đăng nhập là vào thẳng **Khu quản lý**.

---

## 2. Ai làm được gì

| Việc | Quản lý | Quản trị viên |
|---|---|---|
| Thêm / sửa giáo trình, mục lục, ô bài tập | ✔ | ✔ |
| Cắt giáo trình | ✔ | ✔ |
| Tạo lớp | ✔ | ✔ |
| Tạo tài khoản học viên | ✔ | ✔ |
| Thêm quản trị viên | ✔ | ✔ |
| Giao bài, xem thống kê | ✔ | ✔ |
| Xóa một đợt đã giao | ✔ | ✔ |
| Xóa giáo trình | ✔ | ✔ |
| Xóa lớp | ✔ | ✔ |
| **Xóa quản trị viên** | ✔ | ✘ |
| **Đổi logo** | ✔ | ✘ |
| **Xem mật khẩu quản trị viên** | ✔ | ✘ |
| **Đặt lại mật khẩu người khác** | ✔ | ✘ |

Nguyên tắc chia: **quản lý là quản trị viên cộng thêm vài việc**, chứ không phải một vai trò lấy bớt quyền của ai. Quản trị viên giữ nguyên đúng những gì họ vẫn làm được từ trước — kể cả xóa giáo trình và xóa lớp. Quản lý có thêm ba việc mà trước đây không ai làm được: xóa quản trị viên, xem và đặt lại mật khẩu của họ, đổi logo.

Toàn bộ luật phân quyền nằm gọn trong `src/lib/roles.ts` — muốn siết hay nới chỗ nào chỉ sửa một dòng.

---

## 3. Xem mật khẩu

Trong Khu quản lý, mỗi quản trị viên hiện kèm mật khẩu (mặc định ẩn, bấm **hiện** mới thấy).

**Tài khoản tạo từ trước bản này sẽ ghi "không xem lại được".** Không phải lỗi: mật khẩu cũ lưu ở dạng băm một chiều, về mặt toán học không giải ngược ra được. Bấm **Đổi mật khẩu** đặt cái mới, từ đó trở đi xem lại được.

Tài khoản học viên tạo từ nay cũng lưu mật khẩu đọc được, dùng cho việc tra lại sau này.

### Điều cần biết về việc lưu mật khẩu đọc được

Đăng nhập vẫn đối chiếu bằng bản băm như cũ; bản đọc được chỉ để tra. Nhưng nó đổi một điều quan trọng: **ai mở được file cơ sở dữ liệu là đọc được mật khẩu của mọi người** — kể cả người chỉ vô tình chép file sao lưu sang USB.

Vì vậy từ nay file `.db` phải được giữ như giữ một tủ hồ sơ có khóa: không để trong thư mục dùng chung, không gửi qua chat, bản sao lưu để chỗ riêng.

---

## 4. Xóa quản trị viên

Bấm **Xóa** ở dòng của người đó trong Khu quản lý. Hộp thoại nói rõ hậu quả trước khi làm.

Sau khi xóa:

| Thứ | Số phận |
|---|---|
| Tài khoản | Không đăng nhập được nữa |
| Giáo trình, mục lục, ô bài tập họ soạn | **Còn nguyên**, không đụng tới |
| Bài họ đã giao | **Vẫn nằm trong danh sách học viên**, vẫn làm và chấm điểm bình thường |
| Thống kê của những đợt giao đó | **Khóa lại** — không ai mở xem được nữa, kể cả quản lý |
| Tên tài khoản | Vẫn bị giữ chỗ, không tạo lại trùng tên được |

Chỗ nào thấy được việc khóa:

- **Màn hình lớp**, mục Bài đã giao: những đợt bị khóa hiện chữ *"Thống kê đã khóa"* thay cho con số "Đã làm 12/20".
- **Màn hình Thống kê của lớp**: hiện một dòng nhắc có bao nhiêu đợt bị khóa, và kết quả của chúng **không được cộng vào** bất kỳ con số hay biểu đồ nào.
- **Khu quản lý**: liệt kê những quản trị viên đã xóa cùng tổng số đợt giao đang bị khóa.

**Về mặt kỹ thuật:** tài khoản bị xóa mềm — bản ghi vẫn nằm trong cơ sở dữ liệu với một cột đánh dấu thời điểm xóa. Bắt buộc phải làm vậy, vì các đợt giao bài trỏ ngược về người tạo; xóa hẳn là kéo đổ theo cả bài đã giao lẫn điểm học viên đã làm. Việc khóa thống kê **suy ra từ chính cột đó** chứ không ghi thêm cờ ở đâu, nên hai thứ không bao giờ lệch nhau.

Muốn khôi phục một quản trị viên đã xóa thì hiện chưa có nút — nói với tôi, xóa dấu thời gian đó đi là mọi thứ trở lại y như cũ, thống kê cũng mở lại.

---

## 5. Cần chạy gì sau khi chép mã nguồn mới

```
npx prisma db push
npx prisma generate
npm run build
```

`db push` thêm ba cột mới vào bảng người dùng: vai trò `manager`, bản mật khẩu đọc được, và dấu thời điểm xóa. Dữ liệu cũ không mất gì.
