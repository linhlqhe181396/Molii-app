# Hướng dẫn cài đặt — Chinese Practice

Làm theo đúng thứ tự. Toàn bộ quá trình khoảng 10 phút.

---

## 1. Cài phần mềm cần thiết

Chỉ cần **hai** thứ:

| Phần mềm | Dùng để làm gì | Tải ở đâu |
|---|---|---|
| **Node.js** (bản LTS) | Chạy toàn bộ dự án | nodejs.org |
| **VSCode** | Viết và sửa code | code.visualstudio.com |

Không cần cài cơ sở dữ liệu. Chúng ta dùng SQLite — dữ liệu nằm gọn trong một file.

Kiểm tra Node đã cài đúng chưa: mở Terminal (trong VSCode bấm `Ctrl + \``) và gõ:

```bash
node -v
```

Hiện ra số phiên bản (ví dụ `v22.x.x`) là được. Cần từ v20 trở lên.

---

## 2. Tạo dự án

Mở Terminal ở thư mục bạn muốn chứa dự án, chạy:

```bash
npx create-next-app@latest chinese-practice --typescript --tailwind --eslint --app --src-dir --import-alias "@/*"
```

Nếu nó hỏi thêm câu nào thì cứ nhấn Enter chọn mặc định.

Xong thì vào thư mục vừa tạo:

```bash
cd chinese-practice
```

---

## 3. Cài các thư viện bổ sung

```bash
npm install @prisma/client @prisma/adapter-better-sqlite3 dotenv bcryptjs jose pdfjs-dist recharts zod clsx server-only
npm install -D prisma @types/bcryptjs @types/better-sqlite3 tsx
```

> Nếu `better-sqlite3` báo lỗi khi cài (nó là thư viện viết bằng C++ nên cần
> chạy lệnh biên dịch lúc cài đặt, mà npm bản mới chặn việc này), chạy:
> ```
> npm approve-scripts
> ```
> rồi cài lại.

Ý nghĩa từng thứ:

| Thư viện | Dùng để |
|---|---|
| `@prisma/client` + `prisma` | Nói chuyện với cơ sở dữ liệu |
| `@prisma/adapter-better-sqlite3` | Cầu nối giữa Prisma và SQLite (Prisma 7 bắt buộc phải có) |
| `dotenv` | Đọc file `.env` khi chạy lệnh ngoài Next.js |
| `bcryptjs` | Mã hóa mật khẩu |
| `jose` | Tạo và kiểm tra phiên đăng nhập |
| `pdfjs-dist` | Hiển thị file PDF trên web |
| `recharts` | Vẽ biểu đồ cột trong thống kê |
| `zod` | Kiểm tra dữ liệu nhập vào có hợp lệ không |
| `clsx` | Tiện ích nhỏ để ghép class CSS |
| `server-only` | Chặn code chấm điểm lọt xuống trình duyệt |
| `tsx` | Chạy file TypeScript trực tiếp (dùng cho lệnh tạo admin đầu tiên) |

---

## 4. Chép file PDF worker vào thư mục public

Thư viện hiển thị PDF cần một file phụ. Chạy lệnh tương ứng với hệ điều hành của bạn:

**Windows (PowerShell):**
```powershell
Copy-Item node_modules\pdfjs-dist\build\pdf.worker.min.mjs public\
```

**macOS / Linux:**
```bash
cp node_modules/pdfjs-dist/build/pdf.worker.min.mjs public/
```

> Nếu báo không tìm thấy file, mở thư mục `node_modules/pdfjs-dist/build/` xem tên file thật là gì (có thể là `pdf.worker.mjs` hoặc `pdf.worker.min.js`) rồi chép file đó, và sửa lại tên trong `src/components/pdf/PdfPage.tsx` cho khớp.

---

## 5. Chép các file code vào dự án

Giải nén file tôi gửi và chép đè vào thư mục `chinese-practice`. Cấu trúc sau khi chép xong:

```
chinese-practice/
├── prisma/
│   ├── schema.prisma          ← Định nghĩa toàn bộ bảng dữ liệu
│   └── seed.ts                ← Lệnh tạo tài khoản admin đầu tiên
├── data/
│   └── uploads/               ← File PDF, audio, ảnh admin tải lên
├── public/
│   └── pdf.worker.min.mjs     ← Vừa chép ở bước 4
├── src/
│   ├── app/                   ← Các trang web
│   ├── components/            ← Các thành phần giao diện dùng lại
│   ├── lib/                   ← Xử lý nghiệp vụ: đăng nhập, chấm điểm...
│   ├── generated/prisma/      ← Máy tự sinh ở bước 7, KHÔNG sửa tay
│   └── proxy.ts               ← Chặn người chưa đăng nhập
├── .env                       ← Cấu hình (tự tạo ở bước 6)
├── prisma.config.ts           ← Cấu hình Prisma
├── next.config.ts
└── package.json
```

> **Nếu trong `src/` còn file `middleware.ts` thì xóa đi.** Từ Next.js 16 file
> này đổi tên thành `proxy.ts`. Để cả hai sẽ hiện cảnh báo mỗi lần khởi động.

---

## 6. Tạo file cấu hình `.env`

Tạo file tên `.env` ở thư mục gốc dự án (ngang hàng với `package.json`), nội dung:

```
DATABASE_URL="file:./dev.db"
SESSION_SECRET="doi-chuoi-nay-thanh-mot-chuoi-ngau-nhien-that-dai-it-nhat-32-ky-tu"
UPLOAD_DIR="./data/uploads"
```

**Đổi `SESSION_SECRET` thành một chuỗi ngẫu nhiên của riêng bạn.** Đây là chìa khóa bảo vệ phiên đăng nhập — để nguyên chuỗi mẫu thì ai cũng giả mạo đăng nhập được. Tạo chuỗi ngẫu nhiên nhanh:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## 7. Tạo cơ sở dữ liệu

```bash
npx prisma generate
npx prisma db push
```

Lệnh thứ nhất sinh ra thư mục `src/generated/prisma` — đây là mã kết nối do máy tự viết, **không bao giờ sửa tay** và không cần đưa lên Git. Trước khi chạy lệnh này, VSCode sẽ báo đỏ ở dòng `import ... from "@/generated/prisma/client"`; chạy xong là hết.

Lệnh thứ hai tạo ra file `prisma/dev.db` chứa toàn bộ dữ liệu. **Đây chính là file cần sao lưu định kỳ** — copy nó ra chỗ khác là xong.

Mở file `.gitignore` và thêm hai dòng vào cuối:

```
/src/generated
/prisma/*.db
/data
```

Thư mục `data/uploads` là nơi chứa file giáo trình. Nó nằm **ngoài** `public/` một cách có chủ ý: file trong `public/` được phục vụ công khai, ai đoán đúng đường dẫn cũng tải được giáo trình về mà không cần đăng nhập. Để ở `data/` thì mọi lượt tải đều phải đi qua kiểm tra đăng nhập.

**Cần sao lưu 2 thứ:** file `prisma/dev.db` và thư mục `data/`. Chúng phải được sao lưu cùng lúc với nhau, nếu lệch thời điểm sẽ có bản ghi trỏ tới file không tồn tại.

---

## 8. Tạo tài khoản admin đầu tiên

Thêm dòng này vào `package.json`, trong mục `"scripts"`:

```json
"seed": "tsx prisma/seed.ts"
```

Rồi chạy:

```bash
npm run seed
```

Tài khoản mặc định được tạo ra:

- Username: `admin`
- Mật khẩu: `admin123`

**Đăng nhập xong hãy đổi mật khẩu ngay.**

---

## 9. Chạy thử

```bash
npm run dev
```

Mở trình duyệt vào `http://localhost:3000`.

Dừng lại: bấm `Ctrl + C` trong Terminal.

---

## Các lệnh hay dùng về sau

| Lệnh | Tác dụng |
|---|---|
| `npm run dev` | Chạy dự án ở chế độ phát triển |
| `npx prisma studio` | Mở giao diện xem/sửa dữ liệu trực tiếp trong trình duyệt |
| `npx prisma db push` | Cập nhật cơ sở dữ liệu sau khi sửa `schema.prisma` |
| `npm run build` | Đóng gói bản chạy thật |

---

## Khi gặp lỗi

**`Cannot find module '@/generated/prisma/client'`**
→ Chưa chạy `npx prisma generate`, hoặc đã sửa `schema.prisma` mà chưa chạy lại

**`Using engine type "client" requires either "adapter" or "accelerateUrl"`**
→ Thiếu gói `@prisma/adapter-better-sqlite3`. Cài lại ở bước 3

**`better-sqlite3` báo lỗi khi cài**
→ Chạy `npm approve-scripts` rồi cài lại (npm bản mới chặn lệnh biên dịch)

**Trang PDF hiện trắng**
→ Kiểm tra file `pdf.worker.min.mjs` đã nằm trong thư mục `public/` chưa (bước 4)

**`Error: Environment variable not found: DATABASE_URL`**
→ File `.env` chưa tạo hoặc đặt sai chỗ. Phải nằm ngang hàng `package.json`

**Sửa `schema.prisma` xong không thấy thay đổi**
→ Chạy `npx prisma db push` rồi `npx prisma generate`, sau đó khởi động lại `npm run dev`
