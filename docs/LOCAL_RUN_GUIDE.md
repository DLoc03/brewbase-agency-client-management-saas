# Hướng dẫn chạy Brewbase ở local — theo hệ điều hành

Tài liệu tham chiếu cố định: chạy dự án, khởi động lại, và xử lý các sự cố đã từng gặp.
Chọn đúng phần theo hệ điều hành đang dùng. Mọi lệnh đều chạy tại thư mục gốc của dự án.

| | Ubuntu / Linux | Windows |
|---|---|---|
| Thư mục dự án | `~/Sources/agency-client-management-saas` | `D:\Personal Project\agency-client-management-saas` |
| Terminal | bash | PowerShell |
| Web | `http://localhost:3100` | `http://localhost:3000` |
| API | `http://localhost:8001` | `http://localhost:8000` |
| Tài khoản demo | `owner@demo.test` / `password` (nội bộ), `client@demo.test` / `password` (Portal) | như bên Linux (nhưng dữ liệu mỗi máy một DB riêng) |

Bảng trên là cấu hình hiện tại theo từng hệ điều hành (Ubuntu/Linux và Windows); thư mục và cổng do cấu hình local của từng máy quyết định, còn cách chạy thì theo hệ điều hành. Cổng host mặc định trong `docker-compose.yml` là web `3000` và API `8000`; file local `docker-compose.override.yml` (không commit) có thể đổi các cổng host này, khi đó dùng địa chỉ theo cổng override tương ứng.

Nguyên tắc chung cho cả hai hệ điều hành:
- Luôn chạy web ở **chế độ prod** khi nghiệm thu/sử dụng (ứng dụng được build sẵn trong image, duyệt trang tức thì). Dev mode biên dịch lại từng trang mỗi lần mở — chỉ dùng khi đang code FE và cần hot-reload.
- Sau khi pull code mới: có migration mới thì **chạy migrate**, có thay đổi `composer.lock` thì **restart api**, và có thay đổi web thì **build lại image web** (`docker compose up -d --build web` ở prod) — image cũ không tự cập nhật code đang phục vụ, và **không còn cần xoá `.next` nữa**: bản build prod nằm trong image, không nằm trong thư mục dự án.
- Chỉ coi web là sẵn sàng khi log hiện dòng **Ready**. Mở trang lần đầu sau khi dựng lại thì hard-refresh (Ctrl+Shift+R) vì cache trình duyệt chậm hơn bản build.

---

## Phần A — Ubuntu / Linux (bash)

### A1. Chạy nghiệm thu chuẩn (sau khi pull code mới)

> **Cách một lệnh (khuyên dùng, FIX-083):** sau khi lấy code và khởi động stack ở các lệnh đầu bên dưới, chạy `bash scripts/web-prod.sh` — tự ghim prod, pull, build kèm tem commit, khởi động web, rồi đối chiếu tem tại `/build-info.json` khớp commit HEAD mới báo sẵn sàng. Các lệnh tay bên dưới là bản chi tiết của cùng quy trình (phần api vẫn chạy tay như cũ).

```bash
git fetch origin
git checkout main
git pull
git log --oneline -1
docker compose up -d
docker compose ps
docker compose exec api php artisan migrate
docker compose restart api
bash scripts/web-prod.sh
```

Nếu nghiệm thu một branch thay vì `main`, thay `main` ở lệnh `git checkout` bằng tên branch đó rồi vẫn chạy `git pull`. Khi không dùng script, thay lệnh script bằng `WEB_MODE=prod docker compose up -d --build web` rồi `docker compose logs -f web`.

- `git log` phải hiện đúng commit merge mới nhất (đối chiếu với mã PR đã báo).
- `migrate` hiện DONE cho các migration mới, hoặc "Nothing to migrate" nếu đã chạy — cả hai đều bình thường. Migration Lát 4 (BI-104) tự tạo lịch mặc định T2–T6 8 giờ cho agency hiện có và lịch riêng cho thành viên có sức chứa tuần khác 40 giờ, nên số sức chứa không đổi ngay sau migrate; không cần seed thêm.
- Script báo sẵn sàng khi tem build khớp commit HEAD; mở `http://localhost:3100`, hard-refresh. Nếu chạy tay thay cho script, chờ log web hiện **Ready** rồi nhấn Ctrl+C thoát xem log.
- `--build` là bắt buộc sau khi pull có thay đổi web: nó build lại image và nhúng bản `.next` mới vào trong image. Lần build đầu tiên sau khi Dockerfile đổi sang đa tầng sẽ lâu hơn (vài phút) vì phải build `.next` trong image; các lần sau Docker dùng cache theo layer nên nhanh hơn nhiều. **Không cần xoá `.next` nữa** — bản build prod không nằm trong thư mục dự án.

### A2. Khởi động lại bình thường (không có code mới)

```bash
WEB_MODE=prod docker compose up -d
docker compose logs -f web
```

### A3. Dừng toàn bộ

```bash
docker compose down
```

---

## Phần B — Windows (PowerShell)

### B0. Điều kiện riêng trên Windows (chỉ cần biết, đã cấu hình sẵn)

- **Docker Desktop phải được mở trước** khi chạy bất kỳ lệnh `docker compose` nào.
- MySQL cài sẵn trên Windows chiếm cổng 3306, nên dự án có file local `docker-compose.override.yml` (không commit) ánh xạ MySQL sang cổng **3307**. Nếu 3307 cũng bị chiếm thì đổi sang 3308 — xem sự cố C2.
- Chế độ prod được ghim bằng dòng `WEB_MODE=prod` trong file `.env` ở thư mục gốc dự án — `docker compose up -d` là tự chạy prod, không cần đặt biến mỗi lần. **Lưu ý: file `.env` này có thể không tồn tại ở một clone** (gặp thật ngày 2026-12-08: thiếu file → compose không thấy biến → web âm thầm chạy dev, biên dịch từng trang). Kiểm tra: file phải tồn tại và có đúng dòng đó; script một lệnh ở B1 tự tạo/ghim khi chạy. Kiểm tra khi cần: `docker compose config | findstr WEB_MODE` phải in `WEB_MODE: prod`.

### B1. Chạy nghiệm thu chuẩn (sau khi pull code mới)

> **Cách một lệnh (khuyên dùng, FIX-083):** sau khi lấy code và khởi động stack ở các lệnh đầu bên dưới, chạy `powershell -ExecutionPolicy Bypass -File scripts\web-prod.ps1` (hoặc `.\scripts\web-prod.ps1` khi chính sách thực thi đã cho phép) — tự ghim prod, pull, build kèm tem commit, khởi động web, rồi đối chiếu tem tại `/build-info.json` khớp commit HEAD mới báo sẵn sàng. Các lệnh tay bên dưới là bản chi tiết của cùng quy trình (phần api vẫn chạy tay như cũ).

```powershell
git fetch origin
git checkout main
git pull
git log --oneline -1
docker compose up -d
docker compose ps
docker compose exec api php artisan migrate
docker compose restart api
powershell -ExecutionPolicy Bypass -File scripts\web-prod.ps1
```

Nếu nghiệm thu một branch thay vì `main`, thay `main` ở lệnh `git checkout` bằng tên branch đó rồi vẫn chạy `git pull`. Khi không dùng script, thay lệnh script bằng `docker compose up -d --build web` rồi `docker compose logs -f web`.

- Script báo sẵn sàng khi tem build khớp commit HEAD; mở `http://localhost:3000`, hard-refresh (Ctrl+Shift+R). Nếu chạy tay thay cho script, chờ log hiện **Ready** trước khi mở trang.
- `--build` là bắt buộc sau khi pull có thay đổi web: nó build lại image và nhúng bản `.next` mới vào trong image (chế độ prod đã ghim trong `.env` nên không cần đặt `WEB_MODE=` mỗi lần). Lần build đầu tiên sau khi Dockerfile đổi sang đa tầng sẽ lâu hơn (vài phút); các lần sau Docker dùng cache theo layer nên nhanh hơn nhiều. **Không cần xoá `.next` nữa**.

### B2. Khởi động lại bình thường (không có code mới)

```powershell
docker compose up -d
docker compose logs -f web
```

### B3. Dừng toàn bộ

```powershell
docker compose down
```

---

## Phần C — Sự cố thường gặp

### C1. Web "compiling" liên tục, mở trang nào cũng chậm

- **Triệu chứng:** log web hiện Compiling liên tục khi duyệt trang; trang tải rất chậm.
- **Nguyên nhân:** web đang chạy dev mode (mặc định khi không đặt WEB_MODE) — chế độ này biên dịch từng trang theo yêu cầu.
- **Xử lý:** chuyển sang prod và build lại image. Trên Ubuntu/Linux: `WEB_MODE=prod docker compose up -d --build web`. Trên Windows: kiểm tra file `.env` ở gốc dự án có dòng `WEB_MODE=prod` chưa (chưa có thì thêm bằng `Add-Content .env "`nWEB_MODE=prod"`), rồi `docker compose up -d --build web`. Chờ **Ready** — từ đó duyệt trang tức thì. Lưu ý: ở prod, trang được phục vụ từ bản build nhúng trong image; chỉ `docker compose up -d web` không `--build` thì image cũ vẫn phục vụ bản cũ.

### C2. Lỗi cổng đã bị chiếm khi `docker compose up`

- **Triệu chứng:** `Error response from daemon: Ports are not available: ... bind: Only one usage of each socket address...` kèm số cổng (ví dụ 3307).
- **Nguyên nhân:** một tiến trình hoặc container khác đang giữ cổng đó.
- **Xử lý trên Windows (PowerShell):**
  1. Tìm thủ phạm: `netstat -ano | findstr :3307` (thay số cổng theo lỗi) — cột cuối là PID; xem nó là gì: `Get-Process -Id <PID>`. Kiểm tra thêm `docker ps` — nếu thủ phạm là container của chính dự án từ một lần chạy khác thì `docker rm -f <tên-container>` rồi `docker compose up -d` lại.
  2. Nếu thủ phạm là tiến trình Windows đang cần dùng (MySQL hệ thống, dịch vụ khác…): đừng tắt nó — **đổi cổng trong file override**: mở `notepad docker-compose.override.yml`, đổi `"3307:3306"` thành `"3308:3306"` (kiểm tra 3308 trống bằng `netstat -ano | findstr :3308` — không in gì là trống), lưu rồi `docker compose up -d`. Đổi cổng host không ảnh hưởng ứng dụng vì các container nói chuyện với nhau qua cổng nội bộ.
- **Xử lý trên Ubuntu/Linux (bash):** tìm thủ phạm bằng `sudo lsof -i :<cổng>` hoặc `docker ps`; cổng web/API trên Linux (3100/8001) do file override đặt — đổi số trong `docker-compose.override.yml` tương tự nếu cần.

### C3. Trang vẫn hiện giao diện/dữ liệu cũ sau khi pull code mới

- **Nguyên nhân:** image web chưa được build lại sau khi pull (bản build prod nằm trong image), hoặc cache trình duyệt.
- **Xử lý:** build lại image web đúng quy trình nghiệm thu (Phần A1/B1): `up -d --build web` ở prod → chờ **Ready** → hard-refresh Ctrl+Shift+R. **Phân định dứt điểm bằng tem build (FIX-083):** mở `http://localhost:3000/build-info.json` (Ubuntu: cổng 3100) — trường `sha` phải khớp commit đầu của `git log --oneline -1` trên máy; lệch hoặc lỗi 404 nghĩa là bản đang chạy không phải bản vừa pull (image chưa build lại, hoặc đang chạy đường build-lúc-khởi-động không đóng tem) — chạy script một lệnh ở A1/B1 thay vì build đi build lại để đoán. Xoá `.next` trong thư mục dự án không còn tác dụng ở prod (bản build nằm trong image, không phải trong `.next` đó). Nếu vừa pull thay đổi backend: `docker compose restart api` và chạy `migrate` nếu có migration mới.

### C4. Lỗi Next.js "different slug names for the same dynamic path ('id' !== 'projectId')"

- **Nguyên nhân:** trong cây `apps/web/src/app` tồn tại hai thư mục segment động khác tên cho cùng một vị trí (ví dụ `[id]` cạnh `[projectId]`) — có thể do code trong repo, cũng có thể do thư mục thừa không thuộc git sót lại từ một phiên làm việc khác.
- **Xử lý:** KHÔNG tự xoá thư mục nào. Chụp lại thông báo lỗi và báo lại kèm log — việc xoá nhầm thư mục có trong git sẽ làm mất route (đã từng xảy ra: xoá `[id]` làm trang chi tiết Portal không tải được). Nếu cần tự kiểm tra trước: `git status` — thư mục nào hiện `??` (untracked) mới là ứng viên thư mục thừa.

### C5. Đăng nhập/HTTP báo lỗi thiếu APP_KEY (MissingAppKeyException)

- **Nguyên nhân:** clone mới chưa có file `.env` cho API.
- **Xử lý:**
  ```bash
  docker compose exec api cp .env.example .env
  docker compose exec api php artisan key:generate
  ```
  (Trên Windows dùng cùng hai lệnh này trong PowerShell.)

### C6. Lệnh `docker compose exec api ...` báo thiếu `vendor/autoload.php`

- **Nguyên nhân:** container api vừa khởi động, `composer install` chạy ở đầu chưa xong.
- **Xử lý:** chờ 30–60 giây rồi chạy lại lệnh. Sau khi pull bản có thay đổi `composer.lock`: `docker compose restart api` để nó cài lại gói mới.

### C7. API trả 500 sau khi có tính năng mới dùng bảng/cột mới

- **Nguyên nhân:** chưa chạy migration cho DB local.
- **Xử lý:** `docker compose exec api php artisan migrate` rồi `docker compose restart api`. "Nothing to migrate" nghĩa là DB đã đủ — lỗi nằm ở chỗ khác, báo lại kèm log kèm trang/cách tái hiện.

### C8. Đăng nhập tài khoản demo bị báo "thông tin đăng nhập không đúng"

- **Nguyên nhân:** DB local chưa có dữ liệu demo (mới dựng DB, hoặc DB từng bị xoá/seed lại thiếu) — tài khoản `owner@demo.test` không tồn tại hoặc mật khẩu không còn là `password`. Gặp thật trên Windows ngày 28/11/2026.
- **Xử lý:** gieo lại dữ liệu demo (an toàn, chạy lại được): `docker compose exec -e SEED_DEMO_DATA=true api php artisan db:seed` rồi đăng nhập lại bằng mật khẩu `password`.
- **Loại trừ trước khi kết luận:** nếu trình duyệt tự điền (autofill — ô email nền xanh nhạt), xoá sạch ô mật khẩu và gõ tay `password`; kiểm chứng độc lập bằng `curl.exe` (Windows) / `curl` (Linux) POST thẳng tới `/api/v1/auth/login` với email + `password` — có `token` trả về là tài khoản đúng, lỗi nằm ở trình duyệt.

### C9. Gửi lời mời (hoặc email hệ thống) báo lỗi 500, nhưng bản ghi vẫn được tạo

- **Nguyên nhân:** `apps/api/.env` để `MAIL_MAILER=smtp` + `MAIL_HOST=mailpit` (mặc định từ .env.example) nhưng máy không chạy container mailpit → bước gửi mail ném `TransportException: Connection could not be established with host "mailpit:1025"` SAU khi bản ghi đã lưu. Gặp thật trên Windows ngày 28/11/2026 khi gửi lời mời.
- **Xử lý (môi trường local):** đặt `MAIL_MAILER=log` trong `apps/api/.env` rồi `docker compose restart api` — email ghi vào `storage/logs/laravel.log`, lấy link trong email bằng: `docker compose exec api sh -c "grep 'accept-invitation?token=' storage/logs/laravel.log | tail -1"` (pipeline phải nằm trong container; PowerShell không có `tail`).
- **Lưu ý:** lời mời đã tạo trước khi sửa vẫn còn ở trạng thái chờ — dùng nút **Resend** của lời mời đó để sinh email + token mới vào log, đừng lấy link cũ trong log (token của lời mời đã xoá/thu hồi sẽ báo "liên kết không hợp lệ hoặc đã bị thu hồi").

### C10. Kiểm tra nhanh trạng thái các container

```powershell
docker compose ps
docker compose logs -f api
docker compose logs -f web
```

```bash
docker compose ps
docker compose logs -f api
docker compose logs -f web
```

- `docker compose ps`: container nào `Up` là đang chạy; web phải ở trạng thái Up và log có **Ready** mới mở trang được.
- Xem log xong nhấn Ctrl+C để thoát (container vẫn chạy nền).

---

## Phần D — Việc cần nhớ theo thói quen

1. Pull code mới → migrate → restart api → build lại image web ở prod (`up -d --build web`) → chờ Ready → hard-refresh. Thiếu một bước là triệu chứng giống "lỗi khó hiểu" ở các mục C3/C7. Script một lệnh `scripts/web-prod.*` (FIX-083) tự làm phần web kèm đối chiếu tem build — nên dùng thay cho gõ tay.
2. Không commit các file local: `docker-compose.override.yml`, `.env`, `.next/` — chúng chỉ thuộc về từng máy.
3. Gặp lỗi lạ ngoài danh sách này: chụp màn hình/log + ghi lại lệnh vừa chạy, lưu lại để đối chiếu — đừng tự xoá thư mục hay sửa file cấu hình ngoài các bước đã ghi ở đây.
4. Tạo tài khoản Platform Console bằng lệnh tương tác trong container API (cùng lệnh trên Ubuntu/Linux và Windows; stack cần đang chạy):
   ```bash
   docker compose exec api php artisan platform:create --role=super_admin
   docker compose exec api php artisan platform:create --role=platform_admin
   docker compose exec api php artisan platform:create --role=customer_service
   ```
   Chỉ chạy lệnh ứng với vai trò cần tạo. Không truyền `--role` thì mặc định là `super_admin`; alias cũ `super-admin:create` vẫn còn cho bootstrap/khôi phục và tạo vai trò `super_admin`.
