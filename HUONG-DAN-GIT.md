# Bắt đầu dùng Git

Làm theo đúng thứ tự. Khoảng 20 phút cho lần đầu, sau đó mỗi lần lưu chỉ mất 10 giây.

---

## Bước 1 — Cài Git

Tải ở **git-scm.com** rồi cài, cứ bấm Next hết. Đóng VSCode và mở lại để VSCode nhận ra Git.

Kiểm tra:

```powershell
git --version
```

Hiện ra số phiên bản là được.

---

## Bước 2 — Khai báo tên và email

Git ghi tên bạn vào mỗi lần lưu, để sau này nhìn lại biết ai đã sửa gì. Chỉ làm một lần trên mỗi máy:

```powershell
git config --global user.name "Ngoc Anh"
git config --global user.email "email-cua-ban@gmail.com"
```

---

## Bước 3 — Đặt file `.gitignore` vào dự án

Chép file `.gitignore` tôi gửi kèm vào thư mục gốc dự án, ngang hàng `package.json`. Ghi đè file cũ nếu có.

**Đây là bước quan trọng nhất của cả quá trình.** File này quyết định thứ gì được đưa lên mạng và thứ gì không. Nếu sai, ba thứ sau sẽ bị đẩy lên GitHub:

- `.env` — chứa `SESSION_SECRET`, tức chìa khóa bảo vệ phiên đăng nhập của cả hệ thống
- `prisma/dev.db` — toàn bộ tài khoản, mục lục, đáp án
- `data/` — toàn bộ giáo trình PDF, vài trăm MB

Và xóa đi rồi thì chúng **vẫn nằm trong lịch sử** của kho, ai xem cũng lấy lại được. Rất khó gỡ.

---

## Bước 4 — Tạo kho chứa

```powershell
cd D:\Molii_app\chinese-practice

git init
```

---

## Bước 5 — KIỂM TRA TRƯỚC KHI LƯU

Đừng bỏ qua bước này.

```powershell
git status
```

Đọc kỹ danh sách file hiện ra. Trong đó **KHÔNG được có**:

- `.env`
- `data/` hoặc bất kỳ thứ gì trong đó
- `prisma/dev.db`
- `node_modules/`

Nếu thấy chúng, nghĩa là `.gitignore` chưa đúng chỗ hoặc chưa được lưu. Sửa xong chạy lại `git status` cho tới khi sạch.

Muốn xem nhanh chỉ những file bị bỏ qua:

```powershell
git status --ignored --short
```

---

## Bước 6 — Lưu lần đầu

```powershell
git add .
git commit -m "Chinese Practice - ban dau"
```

Từ giờ toàn bộ mã nguồn đã được ghi lại. Kể cả chưa đưa lên GitHub, bạn đã có thể quay lại thời điểm này bất cứ lúc nào.

---

## Bước 7 — Đưa lên GitHub

**1.** Vào **github.com**, đăng nhập, bấm dấu **+** góc phải trên → **New repository**.

**2.** Điền:

- Repository name: `chinese-practice`
- Chọn **Private** — đừng để Public. Mã nguồn và cách bố trí giáo trình là của riêng bạn.
- **Không** tích "Add a README file". Kho phải trống hoàn toàn, nếu không sẽ xung đột ở bước sau.

**3.** Bấm **Create repository**. GitHub hiện ra một trang có sẵn lệnh, bạn chạy hai dòng này (thay `<tên-của-bạn>`):

```powershell
git remote add origin https://github.com/<tên-của-bạn>/chinese-practice.git
git branch -M main
git push -u origin main
```

Lần đầu `push`, một cửa sổ trình duyệt sẽ mở ra để bạn đăng nhập GitHub. Đăng nhập xong nó tự nhớ, các lần sau không hỏi nữa.

---

## Từ giờ trở đi — mỗi lần làm xong việc gì

```powershell
git add .
git commit -m "mô tả ngắn việc vừa làm"
git push
```

Ví dụ mô tả tốt: `"them man hinh lop hoc"`, `"sua loi keo tha o bai tap"`. Viết cho chính bạn ba tháng sau đọc lại.

Không cần push mỗi lần commit. Commit thường xuyên (mỗi khi xong một việc nhỏ), push khi nào tiện.

---

## Khi làm việc trên máy thứ hai

Lần đầu:

```powershell
git clone https://github.com/<tên-của-bạn>/chinese-practice.git
cd chinese-practice
npm install
Copy-Item node_modules\pdfjs-dist\build\pdf.worker.min.mjs public\
npx prisma generate
```

Rồi chép tay ba thứ Git cố tình bỏ qua, dùng USB: `.env`, thư mục `data/`, và `prisma/dev.db`.

Không có `dev.db` thì tạo mới:

```powershell
npx prisma db push
npm run seed
```

Những lần sau, chỉ cần:

```powershell
git pull
```

Chạy thêm `npm install` và `npx prisma generate` nếu `package.json` hoặc `prisma/schema.prisma` có thay đổi. Chạy thừa cũng không sao.

---

## Dùng Git ngay trong VSCode

Không thích gõ lệnh thì dùng biểu tượng nhánh cây ở thanh bên trái (`Ctrl` + `Shift` + `G`):

| Việc | Cách làm |
|---|---|
| Xem đã sửa gì | Danh sách file hiện ngay ở đó, bấm vào file để xem so sánh cũ/mới |
| Lưu lại | Gõ mô tả vào ô trên cùng rồi bấm **Commit** |
| Đưa lên GitHub | Bấm **Sync Changes** |
| Bỏ thay đổi của một file | Chuột phải vào file → **Discard Changes** |

---

## Ba việc Git giúp bạn, ngoài chuyện chuyển máy

**Xem mình đã sửa gì so với lần lưu trước:**

```powershell
git diff
```

**Bỏ hết thay đổi chưa lưu, quay về lần commit gần nhất** — khi sửa hỏng và muốn làm lại:

```powershell
git restore .
```

**Xem lịch sử:**

```powershell
git log --oneline
```

---

## Nếu lỡ đưa nhầm file bí mật lên

Phát hiện `.env` hoặc `data/` đã bị đẩy lên GitHub thì làm ngay ba việc, theo thứ tự:

**1.** Gỡ khỏi Git nhưng giữ file trên máy:

```powershell
git rm --cached .env
git rm -r --cached data
git commit -m "go file khong nen dua len"
git push
```

**2.** Sửa `.gitignore` cho đúng.

**3.** **Đổi `SESSION_SECRET`** trong `.env` thành chuỗi ngẫu nhiên mới:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Bước 3 là bắt buộc. Chuỗi cũ đã nằm trong lịch sử kho, xóa file đi cũng không lấy lại được sự an toàn — chỉ có đổi chìa khóa mới giải quyết được. Đổi xong mọi người đang đăng nhập sẽ bị đăng xuất, đăng nhập lại là xong.


---

## Dùng kho này để triển khai lên máy chủ

Khi bạn làm theo `HUONG-DAN-DUA-LEN-MANG.md`, máy chủ sẽ lấy mã nguồn từ chính kho này. Vì kho để **Private**, máy chủ phải chứng minh được nó có quyền đọc.

Có hai cách. Chọn cách 1 nếu muốn nhanh, cách 2 nếu muốn chặt.

### Cách 1 — Mã truy cập cá nhân (nhanh)

Trên GitHub: ảnh đại diện → **Settings** → cuối trang bên trái **Developer settings** → **Personal access tokens** → **Tokens (classic)** → **Generate new token (classic)**.

- Note: `may-chu-chinese-practice`
- Expiration: chọn thời hạn bạn thấy hợp lý
- Scopes: chỉ tích **`repo`**

Bấm Generate rồi **chép chuỗi ngay** — rời trang là không xem lại được nữa.

Trên máy chủ, khi `git clone` nó hỏi:

- Username: tên GitHub của bạn
- Password: **dán chuỗi vừa tạo**, không phải mật khẩu GitHub

Nhớ luôn cho lần sau:

```bash
git config --global credential.helper store
```

> Lệnh này lưu chuỗi ở dạng chữ thường trong `~/.git-credentials`. Chấp nhận được trên máy chủ của riêng bạn, nhưng đừng làm vậy trên máy dùng chung.

### Cách 2 — Khóa triển khai chỉ đọc (chặt hơn)

Máy chủ chỉ cần **đọc** mã nguồn, không cần ghi. Khóa triển khai đúng với nhu cầu đó: lộ ra cũng không ai sửa được kho của bạn.

Trên **máy chủ**:

```bash
ssh-keygen -t ed25519 -C "may-chu-chinese-practice" -f ~/.ssh/id_deploy -N ""
cat ~/.ssh/id_deploy.pub
```

Chép cả dòng vừa hiện ra. Trên GitHub, vào kho `chinese-practice` → **Settings** → **Deploy keys** → **Add deploy key** → dán vào, đặt tên, **không** tích "Allow write access".

Quay lại máy chủ, bảo Git dùng khóa đó:

```bash
cat >> ~/.ssh/config <<'CFG'
Host github.com
  IdentityFile ~/.ssh/id_deploy
  IdentitiesOnly yes
CFG
chmod 600 ~/.ssh/config
```

Rồi tải mã nguồn bằng địa chỉ dạng SSH:

```bash
git clone git@github.com:<tên-của-bạn>/chinese-practice.git
```

### Cập nhật máy chủ về sau

Sau khi đã nối được một lần, mỗi lần bạn `git push` từ máy mình thì trên máy chủ chỉ cần:

```bash
cd /opt/chinese-practice
git pull
npm ci
npx prisma db push && npx prisma generate
npm run build
systemctl restart chinese-practice
```

**Đừng sửa mã nguồn thẳng trên máy chủ.** Sửa ở đó thì lần `git pull` sau sẽ xung đột, và bạn phải gỡ giữa lúc học viên đang chờ. Sửa trên máy mình, push lên, rồi kéo về.
