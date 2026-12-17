# EduHub Web — Ch05 (solution)

Bản mẫu chương 5 môn **IN4529 — Lập trình Front End**: SPA của Ch04 chuyển sang **gọi API thật** (mock API EduHub) qua một tầng API "sạch": đăng nhập/đăng ký tài khoản, route bảo vệ, đăng ký sự kiện, "Sự kiện của tôi", trang quản trị CRUD sự kiện, phân trang và 25 test.

Công nghệ: Vite 8 · React 19.3 (React Compiler) · TypeScript 6 · React Router 8 · Tailwind CSS 4.3 · **axios 1.20 · TanStack Query 5 · Zod 4 · React Hook Form 7 · Zustand 5** · Vitest 5 + Testing Library + **MSW 3** · ESLint 10.

## Yêu cầu

- Node.js ≥ 22 (khuyên dùng 24 LTS), npm ≥ 10.

## Chạy

Cần **hai cửa sổ terminal**:

```bash
npm install
npm run api          # cửa sổ 1: mock API ở http://localhost:4000
npm run dev          # cửa sổ 2: giao diện ở http://localhost:5173
```

Tài khoản có sẵn: `sv1@dthu.edu.vn / Member@123` (thành viên), `admin@dthu.edu.vn / Admin@123` (quản trị).

Mock API chạy ở địa chỉ khác thì chép `.env.example` thành `.env.local` và sửa `VITE_API_URL`.

| Lệnh | Việc |
|---|---|
| `npm run dev` | Máy chủ phát triển (tự tải lại khi sửa code) |
| `npm run api` | Mock API (`node mock-api/server.mjs`; thêm `-- --delay=800` để thấy loading) |
| `npm run build` | Kiểm tra kiểu rồi đóng gói vào `dist/` |
| `npm run preview` | Xem thử bản đã build (cổng 4173) |
| `npm run lint` | ESLint — có luật chặn `import axios` ngoài `src/shared/api/` |
| `npm run typecheck` | TypeScript kiểm tra kiểu |
| `npm test` | Chạy test một lần (Vitest + MSW, **không cần** chạy mock API) |
| `npm run test:watch` | Chạy test liên tục |

## Kiến trúc: phụ thuộc một chiều

```
components / pages  →  hooks (TanStack Query)  →  api (Zod + mapper)  →  shared/api (axios)
```

- Component **không** import `axios` (ESLint báo lỗi), hook **không** biết URL.
- JSON server là **DTO**, được Zod kiểm tra (`parseResponse`) rồi qua **mapper** thành **model** (`Date` thay chuỗi ISO, `title` thay `name`).
- **Một** axios instance (`shared/api/http-client.ts`); interceptor gắn `Authorization: Bearer`, chuẩn hoá mọi lỗi thành `ApiError` bằng `toApiError(status, body)`; 401 → đăng xuất.
- ★ Refresh token + hàng đợi request: `createRefreshHandler` trong `interceptors.ts` (mở rộng, rubric không bắt buộc).
- Dữ liệu server ở **TanStack Query** (query key factory `eventKeys`, `clubKeys`, `registrationKeys`); trạng thái đăng nhập và toast ở **Zustand**.
- Access token chỉ nằm trong bộ nhớ. Tải lại trang → `useSessionRestore` đổi cookie `refreshToken` (httpOnly) lấy token mới. Vì vậy khi chưa đăng nhập, Console có một dòng `401` của `/api/auth/refresh` — đó là bình thường.
- Form dùng **React Hook Form + Zod**; lỗi 400 của server hiện dưới đúng ô (`setError`), lỗi 409 hiện bằng toast (`shared/lib/form-errors.ts`).

## Cấu trúc

```
solution/
├── mock-api/                    # Mock API EduHub (chép từ 02_Projects/mock-api, không sửa ở đây)
├── src/
│   ├── main.tsx                 # setupHttp() + QueryClient + Router
│   ├── app/                     # router, RootLayout, AppProviders, query-client, http-setup, theme
│   ├── shared/
│   │   ├── api/                 # http-client, interceptors, api-error, pagination, parse
│   │   ├── config/env.ts        # đọc VITE_API_URL, kiểm tra bằng Zod
│   │   ├── lib/                 # format ngày giờ, đưa lỗi server lên form
│   │   └── ui/                  # Button, FormField, Spinner, EmptyState, ErrorState, Pagination, Toaster
│   ├── features/
│   │   ├── auth/                # api, dto, model (Member, schema form), hooks, store (Zustand), components
│   │   ├── clubs/               # api, dto, model, hooks, components
│   │   ├── events/              # api, dto, model (EventItem, mapper, schema form), hooks, components
│   │   └── registrations/       # api, dto, model, hooks, components
│   ├── pages/                   # Home, Events, EventDetail, Clubs, Login, Register, MyEvents, NotFound, admin/*
│   └── test/                    # setup.ts, render.tsx, msw/{fixtures,handlers,server}.ts
└── TASKS.md                     # Danh sách nhiệm vụ ch5-T1…T7 (cho giảng viên)
```

## Route

| URL | Trang | Quyền |
|---|---|---|
| `/`, `/events`, `/events/:eventId`, `/clubs` | Trang công khai (`/events?q=&clubId=&past=1&page=`) | Khách |
| `/login`, `/register` | Đăng nhập, tạo tài khoản | Khách |
| `/my-events` | Sự kiện của tôi, huỷ, lấy mã check-in | Member |
| `/admin/events`, `/admin/events/new`, `/admin/events/:eventId/edit`, `/admin/events/:eventId/registrations` | CRUD sự kiện, xác nhận đăng ký | Admin |

## Test

25 test, chia theo lớp: `toApiError` (4), `httpClient` (1), interceptor (3, gồm ★ refresh), mapper + schema (3), hook (5), component (6), trang (3). MSW 3 giả lập API ở tầng network (`import { http, HttpResponse } from 'msw/http'`); `vite.config.ts` đặt URL của jsdom là `http://localhost:4000` để request cùng origin, không vướng CORS preflight.
