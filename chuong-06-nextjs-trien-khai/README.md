# EduHub Web — Ch06 (solution)

Bản mẫu chương 6 môn **IN4529 — Lập trình Front End**: EduHub Web viết lại bằng **Next.js 16 App Router** — trang công khai render trên server (SEO), Cache Components, Server Action, đăng nhập bằng cookie httpOnly, BFF, `proxy.ts`, test e2e Playwright và CI GitHub Actions, sẵn sàng deploy lên Vercel.

Công nghệ: Next.js 16.4 (Turbopack, Cache Components, React Compiler) · React 19.3 · TypeScript 6 · Tailwind CSS 4.3 · TanStack Query 5 + axios 1.20 (phần tương tác) · Zod 4 · Zustand 5 (toast) · Vitest 5 + Testing Library + MSW 3 · Playwright 1.64 · ESLint 9 (`eslint-config-next`).

Tái dùng từ Ch05 **không sửa**: `features/*/dto`, `features/*/model` (mapper, schema Zod), `shared/api/api-error.ts`, `pagination.ts`, `parse.ts`.

## Yêu cầu

- Node.js ≥ 22 (khuyên dùng 24 LTS), npm ≥ 10.

## Chạy

```bash
npm install
npm run api          # cửa sổ 1: mock API ở http://localhost:4000
npm run dev          # cửa sổ 2: http://localhost:3000
```

Tài khoản: `sv1@dthu.edu.vn / Member@123`, `admin@dthu.edu.vn / Admin@123`. Mock API ở chỗ khác thì chép `.env.example` thành `.env.local` và sửa `API_URL`.

| Lệnh | Việc |
|---|---|
| `npm run dev` | Máy chủ phát triển (Turbopack) |
| `npm run build` | Build production — **không cần** mock API đang chạy (mọi dữ liệu lấy lúc request) |
| `npm start` | Chạy bản đã build ở cổng 3000 |
| `npm run api` | Mock API (`node mock-api/server.mjs`) |
| `npm run lint` | ESLint (`eslint-config-next` + luật chặn `import axios` ngoài `src/shared/api/`) |
| `npm run typecheck` | `next typegen` (sinh kiểu `PageProps`, `RouteContext`) rồi `tsc --noEmit` |
| `npm test` | Vitest: 24 test cho serverFetch, Server Action, BFF, proxy, Client Component (không cần mock API) |
| `npm run e2e` | Playwright: 3 test e2e — cần `npm run build` trước; tự bật mock API + `next start` |

Lần đầu chạy e2e: `npx playwright install chromium`.

## Hai đường lấy dữ liệu, một hàm lỗi

```
Server Component  → features/*/api/*.server.ts ('use cache') → serverFetch (fetch)  → EduHub API
Client Component  → hook TanStack Query → features/*/api/*.api.ts → axios → BFF /api/[...path] → EduHub API
                                              cả hai đường đều đổi lỗi bằng toApiError(status, body)
```

- **Trang công khai** (`/`, `/events`, `/events/[id]`, `/clubs`) là Server Component: HTML có sẵn nội dung → tốt cho SEO; `/events/[id]` có `generateMetadata` (title, description, Open Graph).
- **Cache Components** (`cacheComponents: true`): `getEvents`, `getEvent`, `getClubs` có `'use cache'` + `cacheLife` + `cacheTag`. Dữ liệu theo request (`searchParams`, `cookies()`, "bây giờ") đọc bên trong `<Suspense>` hoặc sau `await connection()`, nên phần khung trang vẫn prerender được (◐ Partial Prerender khi build).
- **Đăng nhập**: Server Action `loginAction` gọi API, cất access token vào cookie **httpOnly** `eduhub_token` (JS ở trình duyệt không đọc được). `proxy.ts` chặn `/my-events`, `/admin/*`.
- **BFF** `src/app/api/[...path]/route.ts`: trình duyệt gọi `/api/...` cùng origin, BFF gắn `Authorization` từ cookie rồi chuyển tiếp; đăng ký/huỷ thành công thì `revalidateTag('events', { expire: 0 })`.
- **Admin tạo sự kiện**: form + `useActionState` gửi vào Server Action `createEventAction` (cùng schema Zod của Ch05), lỗi 400 của server hiện dưới đúng ô, thành công thì `updateTag('events')` + `redirect`.
- Client Component chỉ ở chỗ tương tác: bộ lọc sự kiện, nút đăng ký, "Sự kiện của tôi", form.

## Cấu trúc

```
solution/
├── e2e/                         # 3 test Playwright + helpers tạo dữ liệu qua mock API
├── mock-api/                    # Mock API EduHub (chép từ 02_Projects/mock-api)
├── next.config.ts               # cacheComponents, partialPrefetching, reactCompiler, Tailwind cho Turbopack
├── playwright.config.ts         # webServer: mock API (4000) + next start (3000)
├── vitest.config.ts
└── src/
    ├── proxy.ts                 # chặn route cần đăng nhập (thay middleware.ts)
    ├── app/
    │   ├── layout.tsx           # next/font Be Vietnam Pro, header (UserNav trong Suspense), footer
    │   ├── (public)/            # page.tsx (trang chủ), events/, events/[id]/, clubs/
    │   ├── (member)/my-events/  # Client Component + TanStack Query qua BFF
    │   ├── (admin)/admin/events/ # bảng sự kiện (xoá bằng Server Action), new/ (form Server Action)
    │   ├── login/, forbidden/, error.tsx, not-found.tsx, providers.tsx, globals.css
    │   └── api/[...path]/route.ts   # BFF
    ├── features/
    │   ├── auth/                # actions.ts ('use server'), session.ts, session.server.ts, components/
    │   ├── clubs/               # api/clubs.server.ts, dto, model, components
    │   ├── events/              # api/events.server.ts, actions.ts, dto, model (từ Ch05), components
    │   └── registrations/       # api (axios → BFF), hooks (TanStack Query), components
    ├── shared/
    │   ├── api/                 # server-fetch.ts, http-client.ts, api-error.ts (Ch05), pagination, parse
    │   ├── config/env.ts        # API_URL (chỉ server)
    │   ├── lib/                 # format ngày giờ, startOfCurrentHour
    │   └── ui/                  # PageContainer, Spinner, FormField, Pagination, Toaster, button-styles
    └── test/                    # setup, MSW server, fixtures, JWT giả
```

## Chạy bằng Docker (challenge Ch06-T7)

```bash
docker compose up -d
```

- Web: http://localhost:3000; Mock API: http://localhost:4000.
- `next.config.ts` đặt `output: 'standalone'`; `Dockerfile` dựng image từ `.next/standalone`; `docker-compose.yml` chạy service `web` và service `api` (mock API).
- Biến môi trường `API_URL=http://api:4000` được set cho service `web`.

## Deploy lên Vercel

1. Đẩy repo lên GitHub, CI xanh.
2. Vercel → *Add New Project* → chọn repo → Framework Next.js (tự nhận).
3. *Environment Variables*: `API_URL` = URL mock API công khai giảng viên cung cấp (vd. `https://eduhub-mock.onrender.com`).
4. Deploy → ghi link vào README của repo nộp bài.

Mock API công khai chạy `--public`: tài khoản Admin mẫu chỉ được xem, nên phần tạo sự kiện chỉ demo được với mock API tự chạy.

## Ghi chú

- Khi chưa đăng nhập, `/my-events`, `/admin/*` chuyển sang `/login?redirect=…`; Member mở `/admin/*` thấy trang 403.
- Access token sống 15 phút; cookie hết hạn cùng lúc → đăng nhập lại. Refresh token ở Ch06 không dùng (★ mở rộng).
- `/events/<id sai>` hiện trang 404 nhưng mã HTTP vẫn 200 vì trang đã bắt đầu stream (đặc điểm của Partial Prerender).
- ESLint giữ bản 9 (không phải 10 như Ch03–05) vì các plugin trong `eslint-config-next` 16.4 chưa khai báo hỗ trợ ESLint 10. `npm audit` báo 5 lỗi "high" ở `braces` trong chuỗi phụ thuộc của `eslint-config-next` — chỉ là công cụ lint lúc phát triển, không vào bản build.
