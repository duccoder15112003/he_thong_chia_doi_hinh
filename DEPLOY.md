# Hướng dẫn triển khai Production (Supabase Cloud + Vercel)

Tài liệu này mô tả quy trình triển khai, vận hành migration, rollback và các giới hạn cần biết khi chạy **Phòng vote & bốc thăm** trên production với **Supabase Cloud** (backend) và **Vercel** (frontend).

> **Nguyên tắc bảo mật:** Không bao giờ commit tệp `.env*` (trừ `.env.example`), mật khẩu database, access token, `service_role` key hay khóa `sb_secret_*`.

---

## 1. Biến môi trường

Frontend chỉ sử dụng **2 biến môi trường công khai** (được nhúng vào bundle lúc Vite build và kiểm tra tại `src/lib/env.ts`):

| Tên biến | Môi trường Vercel | Mô tả |
|---|---|---|
| `VITE_SUPABASE_URL` | `Production`, `Preview` | Root Project URL của Supabase (dạng `https://<project-ref>.supabase.co`, **không** kèm `/rest/v1/`) |
| `VITE_SUPABASE_ANON_KEY` | `Production`, `Preview` | Khóa công khai `Publishable` (`sb_publishable_*`) hoặc `anon` key từ Supabase |

- `src/lib/env.ts` sẽ chặn ứng dụng khởi động nếu phát hiện placeholder, tiền tố `sb_secret_*` hoặc JWT có `role = service_role`.
- Vì biến `VITE_*` được nhúng lúc build, cần cấu hình xong cả hai biến trên Vercel **trước** lần build/deploy đầu tiên (và redeploy nếu thay đổi giá trị).

---

## 2. Quy trình deploy ban đầu

### Bước A — Chuẩn bị Supabase Cloud
1. Tạo project mới trên Supabase Dashboard (khuyến nghị region **Singapore — `ap-southeast-1`**), yêu cầu **PostgreSQL 17+** (migration 2 thu hồi quyền `MAINTAIN` chỉ có từ PG17).
2. Đăng nhập và liên kết Supabase CLI từ thư mục gốc repo:
   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   ```
3. Kiểm tra trước rồi đẩy migration lên Cloud (**không** chạy `seed.sql`, **không** dùng `--include-seed`, **không** chạy `supabase/tests/rls_verification.sql` lên production):
   ```bash
   npx supabase db push --remote --dry-run
   npx supabase db push --remote
   npx supabase migration list --remote
   ```
4. Xác minh chỉ-đọc trên **SQL Editor**:
   - RLS bật trên `public.rooms`, `public.slots`, `public.votes`.
   - `anon` không có quyền nào trên các bảng `public`; `authenticated` không có `TRUNCATE`, `REFERENCES`, `TRIGGER`, `MAINTAIN`, không có `DELETE` trên `rooms`, không có `UPDATE` trên `slots`.
   - Trigger `trg_slots_max_20` và `trg_votes_sync_slot_count` (`SECURITY DEFINER`, `search_path = ''`) tồn tại.
   - Schema `private` không được expose trong **Project Settings → Data API → Exposed schemas**.
5. Cấu hình **Authentication**:
   - Bật **Email provider**. Nếu bật **Confirm email**, cấu hình **Custom SMTP** riêng vì SMTP mặc định chỉ phù hợp thử nghiệm.
6. Cấu hình **Realtime**:
   - App dùng **public channel** (`r:<CODE>`) với **Presence** và **Broadcast (`"refresh"`)**.
   - Đảm bảo **Allow public access** đang bật và **không** bật Realtime Replication cho `rooms`, `slots`, `votes` (`0 tables`).

### Bước B — Cấu hình & deploy trên Vercel
1. Kết nối Git repository với Vercel:
   - Framework Preset: **Vite**
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Node.js Version: **22.x**
2. Đặt 2 biến `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` cho cả **Production** và **Preview**.
3. Merge Pull Request vào nhánh mặc định (`main`) để Vercel tự động build & deploy production (hoặc chạy `vercel deploy --prod` nếu chưa nối Git).
4. Kiểm tra `vercel.json`:
   - Đã có SPA rewrite cho `/` và `/r/:code` về `/index.html`.
   - Đã có security headers và `Content-Security-Policy` với `connect-src 'self' https://*.supabase.co wss://*.supabase.co`. *(Nếu dùng Supabase Custom Domain, cần bổ sung domain đó vào `connect-src`.)*

### Bước C — Cập nhật Auth URL Configuration trên Supabase
Sau khi có production URL từ Vercel, quay lại **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL**: `<production-url>`
- **Redirect URLs**:
  - `<production-url>/**`
  - Wildcard URL Preview của project Vercel (theo đúng định dạng `<project>-*-<team-slug>.vercel.app/**`)
  - `http://localhost:5173/**`

---

## 3. Quy trình thêm database migration mới

1. Tạo file migration mới trên nhánh feature/chore (không sửa các file migration đã áp dụng trên production):
   ```bash
   npx supabase migration new <mo_ta_ngan>
   ```
2. Viết SQL theo nguyên tắc an toàn (ưu tiên thay đổi tương thích ngược, dùng `IF EXISTS`/`IF NOT EXISTS` khi phù hợp, giữ chặt RLS & least-privilege grants).
3. Kiểm thử đầy đủ trên stack local Docker (`docker compose up -d`) và chạy lại `supabase/tests/rls_verification.sql` **trên local**.
4. Trước khi áp dụng lên Cloud production, luôn chạy dry-run và kiểm tra kỹ danh sách file:
   ```bash
   npx supabase db push --remote --dry-run
   npx supabase db push --remote
   npx supabase migration list --remote
   ```
5. Nếu schema bảng `public` thay đổi, chạy `npx supabase gen types --remote --schema public` để đối chiếu và cập nhật `src/lib/database.types.ts`, sau đó chạy `npm run lint`, `npm test`, `npm run build`.

---

## 4. Quy trình Rollback

### Frontend — Vercel Instant Rollback
1. Mở **Vercel Dashboard → Project → Deployments**.
2. Tìm bản deployment **Production** gần nhất đang ổn định (trạng thái `Ready`).
3. Mở menu **`...`** ở bản deployment đó → chọn **Instant Rollback** → xác nhận.
4. Kiểm tra lại trang `/` và đường dẫn phòng `/r/<CODE>` sau khi rollback hoàn tất.
5. Tạo Pull Request revert/sửa lỗi trên Git để giữ nhánh `main` đồng bộ với bản đang chạy production.

### Backend / Database (Supabase)
- **Không** chạy lệnh phá hủy (`DROP`, `TRUNCATE`, `db reset`) trên production.
- Nếu migration mới gây lỗi, tạo một **forward-fix migration** mới để hoàn tác hoặc sửa lỗi, dry-run rồi áp dụng bằng `npx supabase db push --remote`.

---

## 5. Giới hạn gói Supabase Free cần lưu ý

Khi vận hành trên gói **Supabase Free**, lưu ý các giới hạn sau:
- **Realtime**: tối đa **200 kết nối đồng thời** và **100 message/giây**.
- **Tự động tạm dừng (Auto-pause)**: project sẽ tự động bị pause sau **7 ngày không có hoạt động** — nên truy cập ứng dụng ít nhất 1 lần/tuần (hoặc nâng cấp lên gói Pro nếu dùng lâu dài).
- **Không có backup tự động**: gói Free không hỗ trợ Daily Backups hay Point-in-Time Recovery (PITR); cân nhắc xuất schema/dữ liệu định kỳ nếu cần lưu trữ lâu dài.
- **Email SMTP mặc định**: giới hạn tốc độ gửi email rất thấp; cần gắn **Custom SMTP** nếu bật **Confirm email** cho nhiều người dùng.
