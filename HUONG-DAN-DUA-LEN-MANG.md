# Đưa Chinese Practice lên mạng

Kết quả cuối: học viên ở bất kỳ đâu mở `https://tên-miền-của-bạn` là vào học được, nút ghi âm chạy, máy bạn tắt cũng không sao.

Làm lần đầu mất khoảng **2–3 tiếng**. Những lần cập nhật sau chỉ còn vài phút.

Bạn sẽ phải gõ lệnh trong màn hình đen (Terminal của Linux). Không cần biết Linux từ trước — cứ chép đúng từng lệnh trong tài liệu này.

---

## Phần 0 — Cần chuẩn bị gì

| Thứ | Chọn thế nào | Ghi chú |
|---|---|---|
| **Máy chủ (VPS)** | Tối thiểu **2GB RAM**, **40GB ổ cứng**, hệ điều hành **Ubuntu 24.04** | 1GB RAM cũng chạy được nhưng lúc dựng bản thật sẽ thiếu bộ nhớ — xem mẹo thêm swap ở Phần 5 |
| **Tên miền** | Loại nào cũng được | Cần để cài https |
| **Phần mềm trên máy bạn** | Một chương trình SSH | Windows 10/11 có sẵn: mở PowerShell gõ `ssh` là dùng được |

**Vì sao 40GB:** mỗi giáo trình HSK kèm audio khoảng 50–200MB. Mười giáo trình là 2GB, cộng hệ điều hành và chỗ trống để xoay xở.

**Vì sao Ubuntu 24.04:** mọi lệnh trong tài liệu này viết cho nó. Bản khác vẫn chạy nhưng tên gói có thể lệch.

Giá VPS và tên miền thay đổi liên tục, xem trên trang của nhà cung cấp bạn chọn.

---

## Phần 1 — Trỏ tên miền về máy chủ

Nhà cung cấp VPS sẽ đưa bạn một **địa chỉ IP**, dạng `123.45.67.89`.

Vào trang quản lý tên miền, thêm hai bản ghi:

| Loại | Tên | Trỏ về |
|---|---|---|
| A | `@` | `123.45.67.89` |
| A | `www` | `123.45.67.89` |

**Làm bước này trước tiên**, vì tên miền cần thời gian lan ra khắp thế giới — thường 15 phút tới vài tiếng. Trong lúc chờ thì làm tiếp các phần sau.

Kiểm tra đã xong chưa: trên máy bạn mở PowerShell, gõ

```
nslookup tên-miền-của-bạn
```

Thấy đúng IP của VPS là được.

---

## Phần 2 — Vào máy chủ và dựng nền

Trên máy bạn, mở PowerShell:

```
ssh root@123.45.67.89
```

Lần đầu nó hỏi có tin máy này không → gõ `yes`. Rồi nhập mật khẩu nhà cung cấp đã gửi.

Từ đây trở đi, mọi lệnh gõ **trong cửa sổ này**, tức là gõ trên máy chủ chứ không phải máy bạn.

### 2.1 Cập nhật và cài công cụ

```bash
apt update && apt upgrade -y
apt install -y curl git nginx ufw build-essential python3 unzip
```

`build-essential` và `python3` là để phòng khi thư viện cơ sở dữ liệu phải tự biên dịch lại.

### 2.2 Cài Node.js 22

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs
node -v
```

Hiện `v22.x.x` là được.

### 2.3 Mở tường lửa

```bash
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable
ufw status
```

Chỉ mở ba cổng: SSH (để bạn vào), 80 và 443 (để học viên vào). Cổng 3000 **không mở ra ngoài** — người ngoài chỉ đi qua Nginx.

### 2.4 Tạo tài khoản riêng để chạy ứng dụng

```bash
adduser --system --group --home /opt/chinese-practice chinese
```

Không chạy bằng `root`. Nếu ứng dụng có lỗ hổng, kẻ tấn công chỉ chiếm được một tài khoản không có quyền gì, chứ không chiếm cả máy chủ.

---

## Phần 3 — Đưa mã nguồn lên

### Cách A — Dùng Git (khuyến nghị, cập nhật về sau rất nhanh)

Nếu bạn đã đẩy dự án lên GitHub:

```bash
cd /opt
git clone https://github.com/tài-khoản/chinese-practice.git
chown -R chinese:chinese /opt/chinese-practice
```

> **Kho để Private thì lệnh trên sẽ hỏi mật khẩu.** Máy chủ cần một mã truy
> cập riêng chứ không dùng mật khẩu GitHub được nữa. Xem mục *"Dùng kho này
> để triển khai lên máy chủ"* ở cuối `HUONG-DAN-GIT.md` — có hai cách, chọn
> một.

### Cách B — Nén rồi chép lên

Trên **máy bạn**, nén cả thư mục dự án thành `chinese-practice.zip` (nhớ **bỏ** thư mục `node_modules` và `.next` — chúng sẽ được tạo lại trên máy chủ). Rồi:

```
scp chinese-practice.zip root@123.45.67.89:/opt/
```

Quay lại cửa sổ SSH:

```bash
cd /opt
unzip chinese-practice.zip
chown -R chinese:chinese /opt/chinese-practice
```

---

## Phần 4 — Cấu hình

```bash
cd /opt/chinese-practice
nano .env
```

Dán vào (bấm chuột phải để dán trong PowerShell):

```
DATABASE_URL="file:/opt/chinese-practice/data/app.db"
SESSION_SECRET="THAY_BANG_CHUOI_NGAU_NHIEN"
UPLOAD_DIR="/opt/chinese-practice/data/uploads"
NODE_ENV=production
```

Lưu và thoát: `Ctrl+O`, `Enter`, `Ctrl+X`.

**Tạo chuỗi bí mật thật** — đừng dùng chuỗi mẫu:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Chép kết quả vào `SESSION_SECRET`. Chuỗi này ký thẻ đăng nhập; đổi nó là mọi người đang đăng nhập bị đẩy ra ngoài — cũng là cách đăng xuất khẩn cấp toàn hệ thống.

> **Đường dẫn tuyệt đối, không dùng `./`.** Ứng dụng chạy bằng systemd, thư mục làm việc không phải chỗ bạn đang đứng.

---

## Phần 5 — Cài thư viện và dựng bản thật

```bash
cd /opt/chinese-practice
npm ci
npx prisma db push
npx prisma generate
npm run build
```

`npm ci` cài đúng phiên bản thư viện đã khóa trong `package-lock.json`, không tự nâng cấp lung tung như `npm install`.

**Nếu `npm run build` báo hết bộ nhớ** (máy 1GB RAM), thêm vùng nhớ tạm rồi chạy lại:

```bash
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

### Tạo tài khoản quản lý đầu tiên

```bash
npm run user -- quanly matkhaucuaban manager
```

Rồi trả quyền thư mục cho tài khoản `chinese`:

```bash
chown -R chinese:chinese /opt/chinese-practice
```

---

## Phần 6 — Chạy nền, tự bật lại khi máy khởi động

```bash
nano /etc/systemd/system/chinese-practice.service
```

Dán vào:

```ini
[Unit]
Description=Chinese Practice
After=network.target

[Service]
Type=simple
User=chinese
Group=chinese
WorkingDirectory=/opt/chinese-practice
Environment=NODE_ENV=production
Environment=PORT=3000
ExecStart=/usr/bin/npm start
Restart=always
RestartSec=5
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
```

Bật lên:

```bash
systemctl daemon-reload
systemctl enable --now chinese-practice
systemctl status chinese-practice
```

Thấy dòng chữ xanh `active (running)` là xong. Bấm `q` để thoát.

`Restart=always` nghĩa là ứng dụng chết vì bất cứ lý do gì cũng tự bật lại sau 5 giây. `enable` nghĩa là máy chủ khởi động lại thì nó tự chạy.

**Xem nhật ký khi có sự cố:**

```bash
journalctl -u chinese-practice -f
```

Đây chính là chỗ hiện những dòng `[files] không có file trên ổ đĩa: …` hay `[admin] …` mà tôi đã cài sẵn trong mã nguồn. Bấm `Ctrl+C` để thoát.

---

## Phần 7 — Nginx đứng trước

```bash
nano /etc/nginx/sites-available/chinese-practice
```

Dán vào, **thay `ten-mien-cua-ban.com`** bằng tên miền thật:

```nginx
server {
    listen 80;
    server_name ten-mien-cua-ban.com www.ten-mien-cua-ban.com;

    # File giáo trình PDF có thể tới 300MB. Để mặc định (1MB) là admin
    # tải lên sẽ bị chặn ngay với lỗi 413 mà không hiểu vì sao.
    client_max_body_size 350M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;

        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;

        # BẮT BUỘC. Ứng dụng dựa vào tiêu đề này để biết đang chạy https mà
        # đặt cookie đăng nhập cho đúng. Thiếu nó thì đăng nhập sẽ chập chờn.
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_set_header Upgrade    $http_upgrade;
        proxy_set_header Connection "upgrade";

        # Tải một file 200MB lên mất vài phút. Mặc định 60 giây là đứt giữa chừng.
        proxy_read_timeout    600s;
        proxy_send_timeout    600s;
        proxy_connect_timeout 60s;

        # Đẩy thẳng dòng dữ liệu sang ứng dụng, không gom lại chờ đủ mới gửi.
        # Đường tải giáo trình nhận byte thô và tự đếm để kiểm tra file có
        # nguyên vẹn không — gom lại rồi mới đẩy là làm hỏng cách đó.
        proxy_request_buffering off;
    }
}
```

Bật lên:

```bash
ln -s /etc/nginx/sites-available/chinese-practice /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx
```

`nginx -t` báo `syntax is ok` mới được nạp lại. Báo lỗi thì sửa file rồi thử lại.

**Kiểm tra:** mở trình duyệt vào `http://ten-mien-cua-ban.com` — phải ra màn hình đăng nhập. Chưa có https cũng không sao, phần sau sẽ có.

---

## Phần 8 — Bật https

```bash
apt install -y certbot python3-certbot-nginx
certbot --nginx -d ten-mien-cua-ban.com -d www.ten-mien-cua-ban.com
```

Nó hỏi email (để báo khi chứng chỉ sắp hết hạn) và hỏi có chuyển hướng http sang https không → **chọn có**.

Chứng chỉ tự gia hạn, không phải làm gì thêm. Kiểm tra cơ chế gia hạn:

```bash
certbot renew --dry-run
```

**Từ lúc này nút ghi âm ở ô bài tập loại 1 mới chạy được.** Trình duyệt chỉ cho dùng micro trên trang https — đây chính là lý do bản chạy trong mạng LAN không ghi âm được.

---

## Phần 9 — Chuyển dữ liệu cũ từ máy bạn lên

Bỏ qua phần này nếu bạn bắt đầu lại từ đầu trên máy chủ.

**Trên máy chủ**, dừng ứng dụng trước — chép đè cơ sở dữ liệu lúc đang chạy sẽ hỏng file:

```bash
systemctl stop chinese-practice
```

**Trên máy bạn**, chép hai thứ lên (thay đường dẫn cho đúng máy bạn):

```
scp D:\Molii_app\chinese-practice\data\app.db root@123.45.67.89:/opt/chinese-practice/data/
scp -r D:\Molii_app\chinese-practice\data\uploads root@123.45.67.89:/opt/chinese-practice/data/
```

**Trên máy chủ**, trả quyền rồi chạy lại:

```bash
chown -R chinese:chinese /opt/chinese-practice/data
systemctl start chinese-practice
```

> **Hai thứ này phải chép cùng lúc.** Chép lệch nhau sẽ có bản ghi trỏ tới file không tồn tại, hoặc file mồ côi không ai dùng.

---

## Phần 10 — Sao lưu tự động

```bash
mkdir -p /opt/backups
nano /opt/backup-chinese.sh
```

Dán vào:

```bash
#!/bin/bash
set -e
STAMP=$(date +%Y%m%d-%H%M)
DEST=/opt/backups

# Sao lưu cơ sở dữ liệu bằng lệnh riêng của SQLite, KHÔNG dùng cp.
# Chép thẳng file lúc có người đang làm bài sẽ ra một bản sao dở dang.
sqlite3 /opt/chinese-practice/data/app.db ".backup '$DEST/app-$STAMP.db'"

tar -czf "$DEST/uploads-$STAMP.tar.gz" -C /opt/chinese-practice/data uploads

# Giữ 14 bản gần nhất
ls -t $DEST/app-*.db        | tail -n +15 | xargs -r rm
ls -t $DEST/uploads-*.tar.gz | tail -n +15 | xargs -r rm
```

Cài công cụ và bật lịch chạy:

```bash
apt install -y sqlite3
chmod +x /opt/backup-chinese.sh
crontab -e
```

Chọn `nano` nếu nó hỏi, rồi thêm dòng cuối file:

```
0 2 * * * /opt/backup-chinese.sh >> /var/log/backup-chinese.log 2>&1
```

Hai giờ sáng mỗi ngày.

> **Bản sao lưu vẫn nằm trên chính máy chủ đó.** Máy chủ hỏng ổ cứng là mất cả hai. Mỗi tuần nên kéo một bản về máy bạn:
> ```
> scp root@123.45.67.89:/opt/backups/app-*.db D:\backup-chinese\
> ```
>
> Và nhớ: từ khi có vai trò quản lý, **mật khẩu lưu ở dạng đọc được** trong file `.db`. Bản sao lưu phải để chỗ riêng, không để trong thư mục dùng chung.

---

## Phần 11 — Cập nhật khi có mã nguồn mới

Dùng Git:

```bash
cd /opt/chinese-practice
git pull
npm ci
npx prisma db push
npx prisma generate
npm run build
systemctl restart chinese-practice
```

Chép tay thì thay `git pull` bằng việc `scp` file mới lên rồi giải nén đè.

**Hai lệnh Prisma chỉ cần khi lược đồ đổi**, nhưng chạy thừa cũng không hại gì — chạy luôn cho khỏi phải nhớ.

Trong khoảng 20–30 giây `npm run build` chạy, trang **vẫn phục vụ bình thường** bằng bản cũ. Chỉ lúc `restart` mới gián đoạn vài giây.

---

## Phần 12 — Kiểm tra sau khi lên

Đi hết vòng này trước khi cho học viên vào:

| ✓ | Việc |
|---|---|
| ☐ | Mở `https://tên-miền` — hiện ổ khóa, không cảnh báo |
| ☐ | Gõ `http://tên-miền` — tự nhảy sang https |
| ☐ | Đăng nhập tài khoản quản lý → vào thẳng Khu quản lý |
| ☐ | Tải lên một giáo trình PDF **thật, cỡ lớn nhất bạn có** |
| ☐ | Tạo mục lục, đặt một ô bài tập, thêm ảnh và âm thanh |
| ☐ | Mở bằng máy khác / mạng 4G — ảnh và âm thanh hiện đủ |
| ☐ | Tạo một học viên, giao bài **có đặt giờ 2 phút** |
| ☐ | Ngồi máy khác đăng nhập học viên, làm nửa chừng rồi **đóng tab** |
| ☐ | Quay lại admin → Thống kê → Chi tiết: lượt đó phải hiện với lý do "thoát giữa chừng" |
| ☐ | Bấm nút **ghi âm** ở ô bài tập loại 1 — phải xin quyền micro và thu được |
| ☐ | `systemctl restart chinese-practice` rồi mở lại trang — vẫn chạy, dữ liệu còn nguyên |
| ☐ | Chạy tay `/opt/backup-chinese.sh` một lần, xem file có sinh ra trong `/opt/backups` |

Mục **tải lên giáo trình lớn nhất** là mục dễ bỏ qua nhất mà cũng hay hỏng nhất — nó chạm vào cả `client_max_body_size`, `proxy_read_timeout` lẫn `proxy_request_buffering`. Thử bằng file 5MB rồi tưởng xong là hôm sau tải file 200MB mới phát hiện.

---

## Phần 13 — Gặp sự cố thì xem ở đâu

| Hiện tượng | Xem gì trước |
|---|---|
| Trang trắng / 502 Bad Gateway | `systemctl status chinese-practice` — ứng dụng có chạy không |
| Bất kỳ lỗi lạ nào | `journalctl -u chinese-practice -n 100` — 100 dòng nhật ký gần nhất |
| Tải giáo trình báo 413 | Thiếu `client_max_body_size` trong Nginx |
| Tải giáo trình đứt giữa chừng | Thiếu `proxy_read_timeout` hoặc `proxy_request_buffering off` |
| Đăng nhập xong lại bị đẩy ra | Thiếu `proxy_set_header X-Forwarded-Proto $scheme` |
| Ghi âm không được | Trang chưa chạy https, hoặc học viên bấm Từ chối lúc trình duyệt xin quyền micro |
| Ảnh/âm thanh không hiện | `journalctl` tìm dòng `[files] không có file trên ổ đĩa` |
| Hết dung lượng ổ cứng | `df -h` và `du -sh /opt/chinese-practice/data/*` |

---

## Phụ lục — Những lệnh dùng thường xuyên

```bash
systemctl status chinese-practice      # đang chạy không
systemctl restart chinese-practice     # khởi động lại
journalctl -u chinese-practice -f      # xem nhật ký trực tiếp
df -h                                  # còn bao nhiêu dung lượng
/opt/backup-chinese.sh                 # sao lưu ngay lập tức
```
