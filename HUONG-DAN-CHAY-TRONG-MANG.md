# Chạy Chinese Practice cho cả lớp dùng chung

Tình huống: **máy A** của giáo viên chạy máy chủ và chứa toàn bộ dữ liệu; **máy B, C, D…** của học viên mở trình duyệt vào học qua mạng.

---

## 1. Hiểu đúng mô hình trước đã

Chỉ có **một** máy chủ, đặt ở máy A. Máy học viên không cài gì cả, chỉ mở trình duyệt.

Nằm ở máy A và **chỉ ở máy A**:

| Thứ | Chỗ nằm |
|---|---|
| File PDF giáo trình, ảnh, âm thanh | `data/uploads/` |
| Cơ sở dữ liệu (tài khoản, mục lục, ô bài tập, điểm) | file `.db` theo `.env` |
| Mã nguồn | thư mục dự án |

Hệ quả cần nhớ:

- **Máy A tắt hoặc ngủ là cả lớp mất kết nối.** Vào Settings → Power & battery, đặt "Screen and sleep" thành *Never* trong lúc dạy.
- **Sao lưu là sao lưu máy A**: chép cả `data/uploads/` lẫn file `.db`, cùng một lúc. Chép lệch nhau thì sẽ có bản ghi trỏ tới file không tồn tại.
- Máy học viên không giữ dữ liệu gì. Đổi máy khác, đăng nhập lại là thấy nguyên vẹn.

---

## 2. Chạy bản thật, không phải bản đang phát triển

`npm run dev` là bản dành cho lúc viết code: biên dịch lại từng trang khi có người mở, tốn gấp nhiều lần và chậm hẳn. Cho cả lớp dùng thì chạy bản đã dựng sẵn.

**Lần đầu, và mỗi lần sửa code:**

```bash
npm run build
```

**Mỗi lần bắt đầu buổi học:**

```bash
npm start
```

Bản dựng sẵn nhanh hơn nhiều, và **không cần khai báo `allowedDevOrigins`** — mục cấu hình đó chỉ có tác dụng với `npm run dev`.

> Vẫn muốn dùng `npm run dev`? Được, nhưng phải mở `next.config.ts` và sửa dòng `allowedDevOrigins` thành đúng IP máy A, nếu không máy học viên sẽ bị chặn.

---

## 3. Tìm địa chỉ máy A

Trên máy A mở Command Prompt:

```
ipconfig
```

Tìm dòng **IPv4 Address** ở mục card mạng đang dùng, ví dụ `192.168.31.166`.

Học viên vào bằng địa chỉ:

```
http://192.168.31.166:3000
```

**IP hay đổi.** Máy A cắm lại wifi hay khởi động lại là router có thể cấp IP khác, và địa chỉ cũ không vào được nữa. Hai cách xử lý:

- Đơn giản: mỗi buổi chạy `ipconfig` xem lại rồi đọc IP cho cả lớp.
- Gọn hơn: vào trang quản trị router, đặt **DHCP reservation** để máy A luôn nhận đúng một IP.

---

## 4. Mở tường lửa trên máy A

Đây là nguyên nhân số một khiến máy học viên báo "không kết nối được" dù mọi thứ khác đều đúng. Windows chặn kết nối từ máy khác vào cổng 3000.

Mở PowerShell **bằng quyền quản trị** (chuột phải → Run as administrator):

```powershell
New-NetFirewallRule -DisplayName "Chinese Practice" -Direction Inbound -LocalPort 3000 -Protocol TCP -Action Allow
```

Chạy một lần là xong vĩnh viễn.

Kiểm tra nhanh: trên máy B mở `http://192.168.31.166:3000`. Ra màn hình đăng nhập là đường mạng đã thông.

---

## 5. Mọi máy phải cùng một mạng

Địa chỉ `192.168.x.x` chỉ dùng được **bên trong** mạng đó. Ba lỗi hay gặp:

- Máy A cắm dây LAN, máy B bắt wifi của **một router khác** → không thấy nhau.
- Trường có wifi "khách" tách riêng khỏi wifi nội bộ → không thấy nhau.
- Wifi bật chế độ **AP isolation / Client isolation** (mỗi máy chỉ ra được internet, không nói chuyện với nhau) → không thấy nhau. Phải tắt trong trang quản trị router.

Học viên ở nhà, ngoài mạng của trường, thì **không vào được** bằng cách này — cần đưa hệ thống lên một máy chủ có địa chỉ công khai. Đó là một việc khác hẳn, chưa nằm trong phạm vi phiên bản này.

---

## 6. Ghi âm chỉ chạy trên https

**Đây là giới hạn của trình duyệt, không phải lỗi của hệ thống.**

Chrome, Edge và Firefox chỉ cho một trang dùng micro khi trang đó chạy bằng **https**, hoặc mở ngay trên chính máy chủ (`localhost`). Học viên mở bằng `http://192.168.31.166:3000` thì trình duyệt **không đưa ra chức năng micro** — không phải là chưa cấp quyền, mà là không có gì để cấp.

Hệ quả: **nút ghi âm ở ô bài tập loại 1 (Nghe và nhắc lại) sẽ không chạy trên máy học viên.** Mọi thứ còn lại — nghe âm thanh, xem ảnh, làm bài, chấm điểm, ghi chú, bôi đen — đều bình thường.

Ba cách xử lý, chọn theo mức công sức:

**Cách 1 — chấp nhận.** Phiên bản này chưa chấm phát âm bằng AI, nút ghi âm mới chỉ để học viên tự nghe lại mình. Bỏ qua cũng không mất gì về mặt chấm điểm.

**Cách 2 — khai báo địa chỉ là "đáng tin" trên từng máy học viên.** Trên máy B mở Chrome, vào:

```
chrome://flags/#unsafely-treat-insecure-origin-as-secure
```

Dán `http://192.168.31.166:3000` vào ô, đổi sang **Enabled**, khởi động lại Chrome. Phải làm trên từng máy, và làm lại mỗi khi IP máy A đổi.

**Cách 3 — chạy https thật.** Dùng một công cụ tạo chứng chỉ nội bộ (`mkcert`) rồi đặt một máy chủ trung gian đứng trước. Đúng bài nhất nhưng mất công nhất; nếu cần thì làm ở giai đoạn sau.

---

## 7. Khi học viên không thấy ảnh hoặc âm thanh

Đi lần lượt, đừng nhảy cóc:

**Bước 1 — máy học viên có thấy trang giáo trình PDF không?**

- *Không thấy gì cả* → vấn đề ở đường mạng hoặc đăng nhập, quay lại mục 4 và 5.
- *Thấy PDF nhưng thiếu ảnh và âm thanh* → sang bước 2.

**Bước 2 — bạn đã cập nhật bản sửa lỗi chuyển hướng chưa?**

Bản cũ tra ảnh và âm thanh bằng cách **chuyển hướng** trình duyệt sang một địa chỉ khác, mà địa chỉ đó do máy chủ tự đoán tên máy. Đoán thành `localhost` là máy học viên đi tìm file **trên chính máy nó** — nơi không có gì cả. Trên máy giáo viên thì `localhost` đúng là máy chủ nên chạy ngon, và lỗi chỉ lộ ra khi có người ngồi máy khác.

Bản mới **trả thẳng nội dung file, không chuyển hướng nữa**. Cách nhận biết đã cập nhật: mở `src/app/api/assets/[assetId]/route.ts`, nếu còn dòng `NextResponse.redirect` thì là bản cũ.

Nhớ chạy lại `npm run build` sau khi chép file mới.

**Bước 3 — xem trình duyệt máy học viên báo gì.**

Trên máy B bấm `F12` → thẻ **Network** → tải lại trang → tìm những dòng đỏ:

| Mã lỗi | Nghĩa là | Làm gì |
|---|---|---|
| `404` ở `/api/assets/…` | Máy chủ không tìm thấy file trên đĩa | Xem mục `data/uploads` ở bước 4 |
| `401` | Chưa đăng nhập / cookie không giữ được | Đăng nhập lại; kiểm tra máy học viên không chặn cookie |
| Địa chỉ trỏ tới `localhost` | Vẫn đang chạy bản cũ | Quay lại bước 2 |
| Không có dòng nào cả | Đường mạng đứt | Quay lại mục 4 |

**Bước 4 — file có thật trên máy A không?**

Mở thư mục `data/uploads/books/` trên máy A, tìm thư mục của giáo trình đang xem. Trong đó phải có `source.pdf` cùng các file ảnh và âm thanh.

Thư mục rỗng hoặc thiếu file nghĩa là lúc admin thêm ảnh/âm thanh đã có gì đó hỏng — thêm lại từ màn hình sửa giáo trình.

Cửa sổ đang chạy `npm start` trên máy A cũng in ra dòng `[files] không có file trên ổ đĩa: …` mỗi khi có người xin một file không tồn tại. Đọc dòng đó là biết đang thiếu file nào.

---

## 8. Bảng kiểm trước mỗi buổi học

| ✓ | Việc |
|---|---|
| ☐ | Máy A đã cắm điện, đã tắt chế độ ngủ |
| ☐ | Đã chạy `npm start` (không phải `npm run dev`) |
| ☐ | Đã chạy `ipconfig`, đọc IP cho cả lớp |
| ☐ | Máy học viên và máy A cùng một wifi |
| ☐ | Mở thử trên một máy học viên trước khi vào bài |
