# IN452902 — Bài tập Lập trình Front End

Repo tổng hợp các bài tập front-end của môn **IN4529 — Lập trình Front End** (EduHub Web).

Mỗi thư mục là một dự án Node.js độc lập (có `package.json`, `package-lock.json`, `README.md`, `TASKS.md`).

## Nội dung

- `practical-test-ch01-03/` — bài thực hành chương 01–03 (HTML/CSS/JS tĩnh).
- `chuong-04-react-co-ban/` — Chương 04: React cơ bản (Vite + React + TypeScript, React Router data mode, Tailwind CSS 4, Vitest).
- `chuong-05-ket-noi-api/` — Chương 05: Kết nối API chuẩn clean (Axios, TanStack Query, Zod, MSW, mock API).
- `chuong-06-nextjs-trien-khai/` — Chương 06: Next.js 16 App Router (Cache Components, Server Action, đăng nhập httpOnly cookie, BFF, proxy, Playwright, CI).
- `mock-api/` — Mock API dùng chung (chạy bằng `node --test`).

## Kiểm chứng nhanh (ví dụ chương 04)

```bash
cd chuong-04-react-co-ban
npm ci
npm run lint
npm run typecheck
npm test
npm run build
```

- Chương 05: thêm `npm run api` (chạy mock API ở cổng 4000) nếu chạy test cần API thật; `npm test` dùng MSW.
- Chương 06: `npm run build` không cần mock API đang chạy.
- `mock-api`: `npm test` (chạy bằng `node --test`).

## CI

`.github/workflows/ci.yml` chạy trên GitHub Actions cho các project web (npm ci → lint → typecheck → test → build) và test mock-api; project Ch06 còn chạy e2e Playwright.

## Ghi chú

- Challenge Ch04-T7 đã làm: bộ lọc trang Sự kiện đồng bộ với URL (`?q=`, `?club=`, `?past=1`).
- Không nộp `node_modules`, `dist`, `.next`, `test-results`, `playwright-report`.
