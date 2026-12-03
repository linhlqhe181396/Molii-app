# Chinese Practice — Tổng quan sản phẩm, chức năng và AI

> Tài liệu bàn giao về phạm vi sản phẩm, luồng giao diện và trạng thái triển khai.
> Đối chiếu mã nguồn trong `chinese-practice` và tài liệu thử nghiệm phát âm
> trong các thư mục `cham-phat-am*`. Cập nhật: 03-12-2026.
>
> **Quy ước trạng thái:** “Đang chạy” nghĩa là có chức năng trong ứng dụng web;
> “Bản thử” có đường đi trong ứng dụng nhưng chưa đủ tin cậy để dùng cho điểm
> chính thức; “Đề xuất” là hướng phát triển ghi trong tài liệu thử nghiệm, chưa
> phải cam kết hoặc tính năng đã xây dựng.

## 1. Sản phẩm là gì

Chinese Practice là ứng dụng web hỗ trợ học và dạy tiếng Trung. Giáo viên tạo
giáo trình số, chèn nội dung và bài tập, giao bài cho lớp; học viên đọc giáo
trình, luyện bài, ghi chú và theo dõi tiến độ. Giáo viên theo dõi kết quả của
các bài đã giao.

Sản phẩm hiện dùng giao diện tiếng Việt, Next.js/React, TypeScript, Prisma và
SQLite. Đây là ứng dụng học tập có chấm bài tự động và một mô-đun thử nghiệm
chấm phát âm; **chưa có chatbot hoặc mô hình ngôn ngữ lớn (LLM) trong ứng dụng**.

## 2. Vai trò và quyền

| Vai trò | Chức năng |
|---|---|
| **Học viên** | Xem giáo trình đang hoạt động, tiếp tục từ vị trí đã đọc, làm bài tự do hoặc bài được giao, xem kết quả, ghi chú và bôi sáng nội dung. |
| **Quản trị viên / giáo viên** | Tạo và quản lý giáo trình, lớp và tài khoản học viên; thêm quản trị viên; giao bài; xem thống kê. |
| **Quản lý** | Có mọi quyền của quản trị viên, đồng thời quản lý tài khoản quản trị viên, đổi logo và xem/đặt lại mật khẩu quản trị viên. Tài khoản quản lý được tạo bằng lệnh, không có nút tự đăng ký trên giao diện. |

Quyền được kiểm tra ở cả trang và API. Vai trò và các quyền trung tâm nằm trong
`src/lib/roles.ts`; luồng xác thực nằm trong `src/lib/auth.ts`.

## 3. Chức năng và luồng giao diện hiện có

### 3.1 Đăng nhập và điều hướng

- Trang gốc chuyển người dùng chưa đăng nhập tới `/login`; sau đăng nhập sẽ mở
  trang chủ phù hợp vai trò.
- Thanh đầu trang có logo, tên ứng dụng, đường dẫn phân cấp để quay lại, tên
  người dùng, nhãn vai trò và menu đăng xuất.
- Khu vực không tìm thấy nội dung có trang 404 riêng.

### 3.2 Học viên

1. **Trang chủ (`/home`)**: danh sách giáo trình còn hoạt động và bìa sách; bên
   dưới là tối đa 30 bài tập được giao còn hiệu lực. Thẻ bài cho biết trạng
   thái hoàn thành, hạn nộp, số lần làm và thời gian nếu có giới hạn.
2. **Giới thiệu giáo trình (`/books/:bookId`)**: bìa và thông tin giáo trình,
   mục lục phân cấp; nút “Bắt đầu học” hoặc “Học tiếp” mở đúng đầu mục gần nhất.
3. **Màn hình học (`/books/:bookId/study`)**: ba vùng gồm mục lục, trang học và
   bảng công cụ ghi chú. Học viên có thể chuyển đầu mục, bôi sáng, thêm/xóa
   ghi chú, nhảy đến ghi chú và kết thúc phiên học. Vào từ bài được giao sẽ
   tự cuộn tới ô bài tập tương ứng.
4. **Tiến độ và ghi chú**: vị trí đọc gần nhất được ghi theo giáo trình. Ghi
   chú/bôi sáng gắn với đầu mục, không dựa vào số trang cố định.
5. **Bài tập tự do**: học viên có thể làm các ô bài tập trên giáo trình và yêu
   cầu chấm. Trạng thái nháp được tự lưu định kỳ; kết quả dạng đúng/tổng câu
   và đúng/sai từng câu được trả sau khi chấm.
6. **Bài tập được giao**: bài được giao có thể có hạn nộp, giới hạn thời gian
   và số lần làm. Đề được đóng băng tại lúc giao để việc giáo viên sửa giáo
   trình về sau không làm thay đổi đề đã giao. Bài làm dở, hết giờ và các lượt
   bị bỏ dở được quản lý ở máy chủ.

Học viên hiện xem được tất cả giáo trình đang hoạt động, không giới hạn theo
lớp. Danh sách bài tập được giao thì gắn với tài khoản học viên.

### 3.3 Các loại bài tập và nội dung

Giáo trình hỗ trợ các khối nội dung theo thứ tự:

| Loại | Bài tập / nội dung | Cách tương tác hoặc chấm |
|---|---|---|
| 1 | Nghe và nhắc lại | Phát mẫu, ghi âm và nghe lại; có điểm phát âm tự luyện (xem mục AI). Không tính vào thống kê học tập. |
| 2 | Nghe và viết lại phiên âm | Nhập văn bản; chuẩn hóa câu trả lời trước khi so với đáp án. |
| 3 | Chọn ảnh phù hợp với hội thoại | Ghép ảnh với nhãn hội thoại. |
| 4 | Nghe và chọn âm tiết | Chọn một phương án cho từng câu. |
| 5 | Chọn đáp án đúng | Trắc nghiệm không có âm thanh. |
| 6 | Nghe và chọn ảnh | Nghe audio rồi điền/chọn ảnh cho từng ô trả lời. |
| 7 | Nghe và chọn đáp án đúng | Trắc nghiệm có audio. |
| 8 | Nối câu / chọn từ điền chỗ trống | Chọn từ/câu từ danh sách cho từng câu hỏi. |
| 9 | Đoạn âm thanh | Nội dung nghe, không chấm điểm. |
| 10 | Ảnh | Nội dung xem, không chấm điểm. |

Các câu được chấm đồng trọng số; bỏ trống tính sai. Đáp án không gửi xuống trình
duyệt học viên trong lúc làm bài. Việc chấm nằm phía máy chủ. Các loại 1, 9 và
10 không được tính điểm.

### 3.4 Giáo viên/quản trị viên

- **Trang quản trị (`/admin`)**: xem giáo trình, lớp và số lượng quản trị viên;
  lối tắt thêm giáo trình, lớp, tài khoản quản trị và khu quản lý.
- **Quản lý giáo trình**: tạo, sửa thông tin, xem, khôi phục hoặc xóa giáo
  trình. Trình soạn có ba cột: mục lục, trang soạn và công cụ.
- **Trình soạn trang**:
  - Mục lục hỗ trợ đầu mục lồng tối đa ba cấp, thêm, đổi tên và xóa.
  - Mỗi đầu mục có trang riêng; trang co giãn theo nội dung.
  - Thêm/sửa văn bản, ảnh, bảng và khoảng trắng; định dạng phông, cỡ chữ,
    căn lề, màu chữ/nền; thay đổi kích thước/độ rộng và vị trí nội dung.
  - Bôi màu đánh dấu trên trang.
  - Chèn ô bài tập theo dòng nội dung hoặc đặt nổi (kéo thả) trên trang; chỉnh
    cỡ, vị trí và kiểu chữ của ô.
  - Tải/chọn tài sản ảnh, âm thanh và ảnh bìa; xem trước dùng chung bộ render
    với màn hình học viên để hạn chế sai lệch giữa bản soạn và bản học.
  - Ctrl+S lưu trang; có trạng thái đã lưu/lỗi, tự lưu trước khi chuyển đầu
    mục và cảnh báo khi rời trang có thay đổi chưa lưu.
- **Lớp học (`/admin/classes`)**: tạo lớp; xem danh sách học viên và bài đã
  giao; tạo tài khoản học viên; chọn nhiều người, gỡ khỏi lớp hoặc chuyển lớp.
  Chuyển lớp có cảnh báo vì lịch sử bài giao/điểm của học viên ở lớp cũ bị xóa.
- **Giao bài**: chọn giáo trình/ô bài tập, giao cho cả lớp hoặc học viên đã
  chọn; cấu hình tiêu đề, hạn, thời gian và số lần làm.
- **Thống kê**: xem tổng quan theo lớp, số bài đã làm, số câu đúng, lượt làm,
  thời lượng trung bình; mở từng đợt giao và mở rộng bài làm từng học viên.
  Lượt tự luyện không thuộc thống kê giao bài.
- **Quản lý quản trị viên**: quản trị viên có thể tạo quản trị viên mới.
  Riêng quản lý có thể đổi mật khẩu, xem mật khẩu (ẩn mặc định) và xóa tài
  khoản quản trị viên. Xóa tài khoản là xóa mềm; bài đã giao vẫn làm được,
  nhưng thống kê của đợt giao do tài khoản bị xóa tạo ra sẽ bị khóa.
- **Logo**: quản lý có thể đổi logo thương hiệu.

### 3.5 Trải nghiệm giao diện (UI/UX)

- Bảng màu vàng/cam ấm, nền sáng, thẻ bo góc và đổ bóng nhẹ; màu xanh biểu thị
  hoàn thành/đúng, vàng biểu thị cảnh báo và đỏ biểu thị sai/nguy hiểm.
- Dùng nhãn và thông báo tiếng Việt, trạng thái rỗng, lỗi và thành công tại
  các luồng chính; các hành động phá hủy có hộp xác nhận và giải thích hậu quả.
- Tập trung vào khả năng đọc nội dung tiếng Trung/phiên âm bằng font dành riêng
  và thiết kế trang học rộng, có mục lục và bảng công cụ hai bên.
- Kết quả từng câu được tô xanh/đỏ; bài làm và thống kê chi tiết mặc định thu
  gọn để tránh kéo trang quá dài.
- Ghi âm cần trình duyệt hỗ trợ micro và môi trường an toàn (HTTPS hoặc
  localhost); ứng dụng có thông báo giải thích nếu không dùng được micro.
- Bố cục hiện thiên về desktop: trình soạn và màn hình học dùng các cột cố
  định. Cần kiểm thử thêm trên màn hình nhỏ trước khi khẳng định trải nghiệm
  mobile hoàn chỉnh.

## 4. Kiến trúc chức năng

- **Giao diện:** Next.js App Router, React, TypeScript, Tailwind CSS.
- **Dữ liệu:** Prisma + SQLite; schema mô tả người dùng, lớp, giáo trình, mục
  lục, tài sản media, bài tập, giao bài, lượt làm, nháp, ghi chú và tiến độ.
- **Xác thực:** cookie phiên; mật khẩu xác thực bằng bcrypt. Quyền được kiểm
  tra phía máy chủ, không chỉ dựa vào ẩn/hiện nút.
- **Tệp:** lưu media và phục vụ qua API; hỗ trợ tải theo đoạn cho audio/PDF.
- **API theo miền nghiệp vụ:**
  - `/api/auth/*`: đăng nhập/đăng xuất.
  - `/api/books/*`, `/api/toc/*`, `/api/blocks/*`: giáo trình, mục lục, nội
    dung trang, ô bài tập, nháp và chấm bài.
  - `/api/classes/*`, `/api/assignments/*`, `/api/assigned/*`: lớp, học viên,
    giao bài, trạng thái/nháp/nộp bài và xóa đợt giao.
  - `/api/annotations/*`, `/api/study/watch`: ghi chú, bôi sáng và phát hiện
    nội dung trang đã thay đổi.
  - `/api/assets/*`, `/api/files/*`, `/api/branding/logo`: tài sản, tệp và
    logo.
  - `/api/admins/*`: tài khoản quản trị viên.
  - `/api/cham-phat-am`: chuyển audio tới dịch vụ chấm phát âm cục bộ.

## 5. AI / chấm phát âm tiếng Trung

### 5.1 Tình trạng đang có trong website

Trong dạng bài “Nghe và nhắc lại”, học viên có thể ghi âm, nghe lại bản thu và
nhận một điểm tự luyện trên thẻ. Điểm dùng ba dải màu: từ 80 là tốt, 60–79 là
tạm được, dưới 60 cần luyện lại. Trạng thái chấm và lỗi được hiển thị tại thẻ.

Luồng hiện tại:

1. Trình duyệt ghi âm bằng `MediaRecorder`; bản ghi nằm trong bộ nhớ của tab và
   có thể nghe lại ngay tại trang.
2. Khi dừng, audio được gửi tới `/api/cham-phat-am`. API yêu cầu đăng nhập,
   kiểm tra mẫu âm thanh trong cơ sở dữ liệu và giới hạn bản ghi 8 MB.
3. Next.js chuyển tiếp audio cùng chữ mục tiêu và đường dẫn mẫu tới một dịch
   vụ Python dự kiến ở `http://127.0.0.1:8899` (có thể cấu hình qua
   `CHAM_PHAT_AM_URL`).
4. Điểm hiện trên giao diện, không lưu làm điểm môn học; audio người học không
   được lưu làm bản ghi có thể xem lại bởi giáo viên.

**Giới hạn quan trọng:** API ghi rõ đây là bản thử. Chữ mục tiêu hiện do trình
duyệt gửi lên, nên không được dùng làm điểm chính thức. Trong workspace hiện
không tìm thấy `dich_vu.py` mà thông báo chạy dịch vụ đề cập; vì vậy proxy phía
web có nhưng không thể kết luận rằng toàn bộ luồng chấm chạy độc lập chỉ với
các file hiện có.

### 5.2 Các hướng chấm đang được thử nghiệm

Các thư mục `cham-phat-am`, `cham-phat-am-2`, `cham-phat-am-3` và
`cham-phat-am-4` là những bản thử nghiệm tiến hóa, không phải bốn dịch vụ
production đang kết nối với web. Tài liệu gần nhất mô tả hướng kết hợp:

- **Thanh điệu:** phân tích đường cao độ F0 bằng Praat/parselmouth, đối chiếu
  đường thanh với mẫu thanh tiếng Trung.
- **Thanh mẫu/vận mẫu:** thử forced alignment và model âm vị; có nhánh
  wav2vec2/CTC trong một số phiên bản và nhánh MFA/ERN trong nhánh khác.
- **Biến điệu:** chấp nhận các cách đọc hợp lệ như biến điệu thanh 3 liên tiếp,
  thay vì phạt cách đọc tự nhiên đúng.
- **Phản hồi:** hướng tới giải thích thành phần thanh mẫu, vận mẫu, thanh điệu
  và lỗi nghe được, thay vì chỉ trả một con số.
- **Hiệu chuẩn người nói:** các tài liệu đề xuất học dải F0 riêng cho mỗi
  người; một số nhánh đề xuất tích lũy hồ sơ giọng từ các lần luyện.

Đây là xử lý âm thanh/nhận dạng tiếng nói và mô hình học máy, **không phải AI
sinh văn bản**. Các model/thuật toán phải được coi là nghiên cứu thử nghiệm cho
tới khi được đánh giá với dữ liệu người học thật.

### 5.3 Khoảng trống và kế hoạch đề xuất

| Ưu tiên | Việc cần làm | Tiêu chí hoàn thành đề xuất |
|---|---|---|
| P0 — Khả năng chạy | Hoàn thiện dịch vụ Python mà API web gọi, cấu hình địa chỉ/khởi động, kiểm tra đầu-cuối trên audio webm do trình duyệt ghi. | Có hướng dẫn chạy rõ ràng; kiểm thử tích hợp xác nhận request web → dịch vụ → điểm; lỗi dịch vụ được báo có thể hành động. |
| P1 — Độ tin cậy | Thu và gắn nhãn audio người học tiếng Việt và người bản ngữ; đánh giá ma trận nhầm lẫn theo thanh, âm tiết và người nói. | Báo cáo kết quả trên tập kiểm thử độc lập, không chỉ audio tổng hợp. |
| P1 — Hiệu chuẩn | Hiệu chuẩn điểm/threshold trên dữ liệu thật; so sánh mức điểm với đánh giá của người dạy. | Điểm có ý nghĩa diễn giải được; ghi rõ giới hạn và độ tin cậy khi audio kém. |
| P2 — Chẩn đoán | Hoàn thiện phản hồi lỗi thanh mẫu/vận mẫu/thanh điệu, kể cả lỗi bật hơi VOT và âm tiết yếu. | Test từng loại lỗi cho thấy đúng thành phần bị trừ, đúng lỗi được nêu. |
| P2 — Cá nhân hóa | Chọn một thiết kế profile giọng (hiệu chuẩn chủ động hoặc tích lũy thụ động), lưu cấu hình cần thiết và có xóa/reset. | Kết quả cải thiện trên các nhóm giọng mà không bắt học viên cung cấp dữ liệu thừa. |
| P3 — Tích hợp học tập | Chỉ sau khi ổn định mới quyết định điểm phát âm có được lưu, tính vào bài giao hoặc thống kê giáo viên không. | Có quyết định sản phẩm rõ ràng, kiểm soát quyền riêng tư và thay đổi schema/API tương ứng. |

Tài liệu thử nghiệm nêu các giới hạn cụ thể: điểm 0–100 chưa hiệu chuẩn đáng
tin trên người bản ngữ; phần segmental ở một số nhánh chưa chạy end-to-end với
model thật; dữ liệu test chủ yếu là âm thanh tổng hợp; lỗi bật hơi cần xử lý
riêng; phạm vi hiện hướng tới từ đọc rời, không phải câu dài. Do đó không nên
dùng điểm prototype để xếp hạng hoặc quyết định kết quả học tập.

### 5.4 Riêng tư và an toàn dữ liệu cần giữ

- Không lưu âm thanh học viên theo thiết kế hiện tại; dịch vụ phải xóa dữ liệu
  tạm sau khi chấm.
- Không đưa đáp án bài tập hoặc dữ liệu cá nhân sang dịch vụ nếu không cần.
- Khi chuyển sang chấm có tính điểm, máy chủ phải lấy chữ/đáp án chuẩn từ cơ
  sở dữ liệu thay vì tin chữ do trình duyệt gửi.
- Trước khi lưu profile giọng hoặc audio huấn luyện, cần nêu rõ mục đích,
  thời hạn lưu, quyền xóa và quyền truy cập.

## 6. Những điều chưa được triển khai hoặc chưa thể xác nhận

- Không thấy chatbot, gia sư hội thoại LLM, tự sinh giáo trình/bài tập bằng AI
  hoặc phân tích học tập bằng LLM trong mã ứng dụng.
- Chấm phát âm chưa được xác nhận là dịch vụ web chạy đầu-cuối từ workspace
  này; script dịch vụ được API kỳ vọng không có trong các file đã kiểm tra.
- Các ý tưởng profile giọng, tập dữ liệu, VOT, hiệu chuẩn và chấm câu dài là
  hướng phát triển trong tài liệu thử nghiệm, không phải chức năng hiện tại.
- `README.md` của ứng dụng vẫn là hướng dẫn Next.js khởi tạo mặc định; hướng
  dẫn cài đặt/chạy/vận hành nằm trong các file `HUONG-DAN-*.md` riêng.

## 7. Điểm bắt đầu trong mã nguồn

| Khu vực | Vị trí |
|---|---|
| Trang học viên | `src/app/home`, `src/app/books` |
| Trang quản trị | `src/app/admin`, `src/app/manager` |
| Thành phần dùng chung và bài tập | `src/components/blocks`, `src/components/page`, `src/components/media` |
| API | `src/app/api` |
| Quyền, chấm điểm, giao bài, thống kê | `src/lib/roles.ts`, `grading.ts`, `assignedAttempts.ts`, `stats.ts` |
| Mô hình dữ liệu | `prisma/schema.prisma` |
| Tài liệu và thử nghiệm phát âm | Thư mục `cham-phat-am*` ở cấp workspace |

