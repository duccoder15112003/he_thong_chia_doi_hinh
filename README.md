# Phòng vote & bốc thăm

Ứng dụng web thử nghiệm dành cho cộng đồng game nhỏ: vote lịch chơi ẩn danh theo thời gian thực, theo dõi người đang online, chia team ngẫu nhiên, bốc thăm, tạo bảng đấu loại trực tiếp và tra cứu/random tướng & trang bị cho 4 tựa game (**Liên Quân Mobile**, **Liên Minh Huyền Thoại**, **Valorant**, **CS2**).

Giao diện tiếng Việt, thiết kế mobile-first, sử dụng kiến trúc serverless với **Supabase** (không cần server backend riêng) và sẵn sàng deploy lên **Vercel**.

---

## Tính năng chính

- **Đăng ký / Đăng nhập & Link mời `/r/:code`**: Đăng ký/đăng nhập bằng email + mật khẩu (lưu nickname trong user metadata). Truy cập thẳng link mời `/r/CODE` khi chưa đăng nhập sẽ tự chuyển hướng về màn hình đăng nhập rồi đưa vào đúng phòng.
- **Phòng chơi & Người online (Presence)**: Tạo phòng với mã 6 ký tự bỏ ký tự dễ nhầm (`23456789ABCDEFGHJKMNPQRSTUVWXYZ`) sinh bằng `crypto.getRandomValues`, chọn game mặc định, sao chép link mời, rời phòng và theo dõi danh sách người đang online qua Supabase Realtime Presence + Broadcast `"refresh"`.
- **Vote lịch chơi ẩn danh**: Bất kỳ thành viên nào trong phòng đều có thể thêm khung giờ (tối đa 20 khung giờ/phòng, nhãn tối đa 60 ký tự) và bấm vote/bỏ vote. Phiếu bầu được bảo mật bằng RLS (chỉ đếm tổng số phiếu qua trigger `SECURITY DEFINER`, không lộ ai vote khung giờ nào), cập nhật thanh tiến độ theo thời gian thực; chủ phòng có quyền xóa khung giờ.
- **Chia team ngẫu nhiên (Chủ phòng)**: Chia 2–8 đội từ danh sách người đang online bằng thuật toán Fisher-Yates kết hợp `crypto`, đồng bộ kết quả cho cả phòng.
- **Bốc thăm (Chủ phòng)**: Bốc 1 người hoặc xáo thứ tự ngẫu nhiên từ danh sách người trong phòng hoặc danh sách tự nhập (tối đa 100 mục).
- **Bảng đấu loại trực tiếp (Chủ phòng)**: Tạo nhánh đấu từ danh sách team hoặc người online (2–64 đối tượng), tự cân bằng lượt miễn đấu (`Bye`) không dồn vào một cặp, bấm chọn bên thắng để đi tiếp, tự tính lại các vòng sau nếu đổi kết quả và hiển thị nhà vô địch.
- **Tướng & Đồ theo game**: Danh sách đầy đủ tướng/agent, trang bị/vũ khí (và bản đồ đối với CS2) tách riêng theo từng game để dễ bảo trì; hỗ trợ tìm kiếm không dấu tiếng Việt, lọc theo vai trò/loại, chủ phòng **Random cho cả phòng** hoặc thành viên tự **Random cục bộ**.

---

## Tech Stack

- **Frontend**: Vite 8, React 19, TypeScript (`strict`, `noUncheckedIndexedAccess`), Astryx (`@astryxdesign/core`, `@astryxdesign/theme-neutral`, `@stylexjs/stylex`), Zod
- **Backend / Realtime**: Supabase (Auth, Postgres + Row Level Security + `SECURITY DEFINER` trigger, Realtime Broadcast & Presence)
- **Kiểm thử & Chất lượng**: Vitest, Oxlint, TypeScript `tsc`, Astryx Doctor, Postgres RLS verification script
- **Deploy**: Vercel (SPA rewrite & security headers trong `vercel.json`)

---

## Cấu trúc thư mục

```text
.
├── .env.example                          # Mẫu biến môi trường frontend
├── docker-compose.yml                    # Stack Supabase local + Studio UI
├── docker/                               # Cấu hình Kong và DB init cho Docker local
│   ├── kong.yml
│   └── db/{jwt.sql,realtime.sql,roles.sql}
├── index.html
├── package.json
├── public/
│   ├── favicon.svg
│   └── icons.svg
├── supabase/
│   ├── migrations/
│   │   ├── 20261126000001_init_schema.sql
│   │   └── 20261126000002_revoke_non_dml_privileges.sql
│   ├── seed.sql                          # Dữ liệu mẫu chỉ dùng cho local/demo
│   └── tests/
│       └── rls_verification.sql          # Kiểm chứng 3 kịch bản RLS trên Postgres
├── vercel.json                           # Cấu hình SPA rewrite & security headers
├── vite.config.ts
└── src/
    ├── App.tsx
    ├── astryx-themes.ts
    ├── index.css
    ├── main.tsx
    ├── components/                       # UI dùng chung (EmptyStateView, EnvErrorScreen, ErrorState, LoadingState, icons)
    ├── lib/                              # Hạ tầng dùng chung (env, supabase, database.types, errors, router, text, random)
    └── features/
        ├── auth/                         # Đăng nhập / đăng ký
        ├── room/                         # Tạo phòng, Presence, đồng bộ phòng
        ├── vote/                         # Vote lịch chơi ẩn danh
        ├── teams/                        # Chia team Fisher-Yates + crypto
        ├── draw/                         # Bốc thăm 1 người / xáo thứ tự
        ├── bracket/                      # Bảng đấu loại trực tiếp
        └── gamedata/                     # Random & tra cứu tướng/đồ
            └── data/                     # Dữ liệu tĩnh tách riêng dễ chỉnh sửa
                ├── lienQuan.ts
                ├── lmht.ts
                ├── valorant.ts
                ├── cs2.ts
                └── index.ts
```

---

## Biến môi trường

Ứng dụng frontend đọc 2 biến môi trường công khai (được validate lúc khởi động tại `src/lib/env.ts`):

| Biến | Mô tả |
|---|---|
| `VITE_SUPABASE_URL` | URL API của Supabase (local: `http://localhost:8000`, cloud: `https://<project-ref>.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | Khóa công khai `anon` của Supabase |

> **Cảnh báo bảo mật:** Tuyệt đối **KHÔNG** đặt `SUPABASE_SERVICE_ROLE_KEY` hoặc khóa bí mật (`sb_secret_*`) vào `.env.local`, biến `VITE_*` hay mã nguồn client. `src/lib/env.ts` sẽ chặn khởi động ứng dụng nếu phát hiện khóa `service_role` ở client.

---

## Hướng dẫn chạy local (Development)

### Yêu cầu
- Node.js (khuyến nghị LTS 20+ / 22+) và `npm`
- Docker & Docker Compose (để chạy Supabase local)

### Các bước thực hiện

1. **Cài đặt dependencies**
   ```bash
   npm install
   ```

2. **Tạo file `.env.local`**
   Sao chép `.env.example` thành `.env.local` (`.gitignore` đã bỏ qua `.env` và `.env.local`):
   ```env
   VITE_SUPABASE_URL=http://localhost:8000
   VITE_SUPABASE_ANON_KEY=<giá-trị-ANON_KEY-mặc-định-trong-docker-compose.yml>
   ```
   *(Bạn có thể lấy chuỗi `ANON_KEY` demo mặc định trong `docker-compose.yml` ở cấu hình `SUPABASE_ANON_KEY` của dịch vụ `kong`/`studio`.)*

3. **Khởi động Supabase local bằng Docker**
   ```bash
   docker compose up -d
   ```
   - Kong API Gateway: `http://localhost:8000`
   - Postgres: `localhost:54322`
   - Supabase Studio UI: `http://localhost:54323`
   - Dịch vụ `db-init` sẽ tự động chạy các file trong `supabase/migrations/*.sql` và `supabase/seed.sql`, tạo sẵn:
     - Tài khoản demo 1 (Chủ phòng `HostDemo`): `host@local.test` / `DemoPass123!`
     - Tài khoản demo 2 (Thành viên `PlayerDemo`): `player@local.test` / `DemoPass123!`
     - Phòng mẫu: `GAME24` (`/r/GAME24`)

4. **Chạy kiểm chứng RLS (3 kịch bản bảo mật)**
   Trên PowerShell (Windows):
   ```powershell
   Get-Content supabase/tests/rls_verification.sql | docker compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1
   ```
   Kết quả hợp lệ sẽ hiển thị 3 dòng `PASS Scenario 1..3` và kết thúc bằng `ROLLBACK`.

5. **Khởi động Vite dev server**
   ```bash
   npm run dev
   ```
   Mở trình duyệt tại `http://localhost:5173`.

### Các lệnh kiểm tra chất lượng & build

```bash
npm run lint
npx tsc --noEmit -p tsconfig.app.json
npx tsc --noEmit -p tsconfig.node.json
npm test
npm run build
npm run astryx -- doctor --built dist
```

Để xem thử bản build production cục bộ:
```bash
npm run preview
```
(Mặc định chạy ở `http://localhost:4173`, đã được khai báo sẵn trong `GOTRUE_URI_ALLOW_LIST` của `docker-compose.yml`.)

---

## Hướng dẫn tự tạo & cấu hình Supabase Cloud (từng bước)

1. **Tạo project mới**
   - Đăng nhập [Supabase Dashboard](https://supabase.com/dashboard) và bấm **New project**.
   - Chọn Organization, đặt tên project, mật khẩu database và Region gần người chơi nhất (ví dụ Singapore).

2. **Chạy database migration theo đúng thứ tự**
   - Mở mục **SQL Editor** trên Supabase Dashboard (hoặc dùng Supabase CLI `supabase db push` nếu đã link project).
   - Chạy lần lượt 2 file sau:
     1. `supabase/migrations/20261126000001_init_schema.sql`
     2. `supabase/migrations/20261126000002_revoke_non_dml_privileges.sql`
   - **Cảnh báo:** File `supabase/seed.sql` chèn trực tiếp 2 tài khoản demo vào `auth.users`, **CHỈ dùng cho môi trường local/demo**, **KHÔNG** chạy lên database production.

3. **Cấu hình Authentication → URL Configuration**
   - Vào **Authentication → URL Configuration**:
     - **Site URL**:
       - Khi còn test local: `http://localhost:5173`
       - Sau khi deploy lên Vercel: cập nhật thành `https://<ten-app>.vercel.app`
     - **Redirect URLs**: thêm các mẫu đường dẫn sau:
       - `http://localhost:5173/**`
       - `http://localhost:4173/**`
       - `https://<ten-app>.vercel.app/**`
       - `https://<ten-app>.vercel.app/r/*`

4. **Bật / tắt Confirm email**
   - Vào **Authentication → Providers → Email**:
     - **Môi trường thử nghiệm nhanh với nhóm bạn:** Có thể tạm tắt **Confirm email** để người dùng đăng ký xong vào thẳng phòng mà không cần chờ email xác nhận.
     - **Môi trường sử dụng lâu dài / công khai:** Nên bật **Confirm email** và cấu hình Custom SMTP trong **Project Settings → Authentication → SMTP Settings**, vì SMTP mặc định của Supabase gói Free có giới hạn gửi rất thấp.

5. **Lấy thông tin kết nối**
   - Vào **Project Settings → API** (hoặc **API Keys**):
     - Sao chép **Project URL** dùng cho `VITE_SUPABASE_URL`.
     - Sao chép khóa **`anon` / `public`** dùng cho `VITE_SUPABASE_ANON_KEY`.
   - **Tuyệt đối không** dùng `service_role` key hay secret key cho ứng dụng frontend.

---

## Hướng dẫn deploy lên Vercel

Repository đã có sẵn file `vercel.json` cấu hình:
- Rewrite SPA cho `/`, `/r/:code` và các đường dẫn điều hướng client về `/index.html` (loại trừ `assets/`, `favicon.svg`, `icons.svg`).
- Header cache `immutable` cho `/assets/(.*)` và các HTTP security headers (`Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`).

### Các bước deploy

1. Đẩy mã nguồn lên GitHub / GitLab / Bitbucket (kiểm tra chắc chắn không commit `.env` hay `.env.local`).
2. Vào [Vercel Dashboard](https://vercel.com/dashboard) → **Add New… → Project** → chọn repository.
3. Kiểm tra thiết lập build (Vercel tự nhận từ `vercel.json`):
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Vào mục **Environment Variables**, thêm 2 biến cho **Production** (và **Preview** nếu cần):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. Bấm **Deploy**. Sau khi có domain `https://<ten-app>.vercel.app`, quay lại Supabase **Authentication → URL Configuration** để cập nhật **Site URL** và **Redirect URLs** tương ứng.

> **Lưu ý nếu dùng Supabase Custom Domain:** `Content-Security-Policy` trong `vercel.json` mặc định cho phép `connect-src 'self' https://*.supabase.co wss://*.supabase.co`. Nếu bạn cấu hình custom domain riêng cho Supabase, hãy thêm domain `https://...` và `wss://...` đó vào `connect-src` trong `vercel.json`.

---

## Các giới hạn đã biết

- **Cột `rooms.last` dùng chung**: Tab **Bốc thăm** và tab **Tướng & Đồ (Random cho cả phòng)** cùng ghi vào cột `rooms.last`. Khi chủ phòng công bố kết quả mới ở một trong hai tab, kết quả công bố trước đó ở tab kia sẽ bị thay thế (tính năng **Random cục bộ** chỉ lưu trên trình duyệt nên không bị ảnh hưởng).
- **Giới hạn dữ liệu mỗi phòng**:
  - Vote lịch chơi: tối đa **20** khung giờ/phòng, mỗi nhãn tối đa **60** ký tự.
  - Chia team: **2–8** đội từ danh sách người đang online.
  - Bốc thăm: tối đa **100** mục mỗi lượt.
  - Bảng đấu loại trực tiếp: **2–64** người/đội tham gia.
- **Presence & Broadcast**: Danh sách người đang online phản ánh các tab trình duyệt đang mở kết nối Realtime tới kênh `r:CODE`. Broadcast `"refresh"` chỉ gửi tới các client đang kết nối; nếu người dùng mất mạng rồi mở lại, client sẽ tự tải lại state mới nhất từ Postgres.
- **Dữ liệu game tĩnh**: Danh sách tướng/agent, trang bị/vũ khí và bản đồ được lưu tĩnh trong `src/features/gamedata/data/{lienQuan.ts,lmht.ts,valorant.ts,cs2.ts}` để dễ cập nhật khi game ra bản vá mới.
- **Không chuyển quyền chủ phòng**: Chỉ tài khoản tạo phòng (`rooms.host`) mới có quyền sửa cài đặt/kết quả phòng hoặc xóa khung giờ; chưa có cơ chế chuyển quyền host sang người khác.
- **Giới hạn gói Supabase Free**: Bị giới hạn tốc độ gửi email xác thực (khi dùng SMTP mặc định), số kết nối Realtime đồng thời và project có thể tự tạm ngủ nếu không có lưu lượng trong 7 ngày.
