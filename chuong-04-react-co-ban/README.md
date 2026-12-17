# EduHub Web — Ch04 (solution)

Bản mẫu chương 4 môn **IN4529 — Lập trình Front End**: giao diện Ch02 viết lại thành **SPA React** (Single Page Application — ứng dụng một trang, chuyển trang không tải lại).

Công nghệ: Vite 8 · React 19.3 (bật React Compiler) · TypeScript 6 · React Router 8 (data mode) · Tailwind CSS 4.3 · Vitest 5 + Testing Library · ESLint 10.

Ch04 **chưa gọi API**: dữ liệu CLB và sự kiện là JSON tĩnh trong `src/data/` (chép từ `mock-api/db.json`, giữ đúng tên trường của contract để Ch05 chuyển sang API dễ dàng).

## Yêu cầu

- Node.js ≥ 22 (khuyên dùng 24 LTS), npm ≥ 10.

## Chạy

```bash
npm install
npm run dev          # mở http://localhost:5173
```

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy máy chủ phát triển (tự tải lại khi sửa code) |
| `npm run build` | Kiểm tra kiểu rồi đóng gói vào `dist/` |
| `npm run preview` | Xem thử bản đã build |
| `npm run lint` | ESLint (gồm luật của React Hooks và React Compiler) |
| `npm run typecheck` | TypeScript kiểm tra kiểu, không sinh tệp |
| `npm test` | Chạy test một lần (`vitest run`) |
| `npm run test:watch` | Chạy test ở chế độ theo dõi |

## Cấu trúc

```
solution/
├── index.html               # Trang HTML duy nhất, React gắn vào <div id="root">
├── vite.config.ts           # Plugin React + React Compiler + Tailwind; cấu hình Vitest
├── eslint.config.js         # ESLint flat config
├── src/
│   ├── main.tsx             # Điểm vào: ThemeProvider + RouterProvider
│   ├── index.css            # @import "tailwindcss" + @theme (token Ch02) + dark mode
│   ├── types.ts             # Club, EventItem (đúng trường ClubDto/EventDto), EventFilter
│   ├── app/
│   │   ├── router.tsx       # Bảng route: /, /events, /events/:eventId, /clubs, /register, *
│   │   ├── RootLayout.tsx   # Header + NavLink + <Outlet /> + footer
│   │   ├── theme-context.ts # ThemeContext + hook useTheme
│   │   └── ThemeProvider.tsx
│   ├── pages/               # HomePage, EventsPage, EventDetailPage, ClubsPage, RegisterPage, NotFoundPage
│   ├── components/          # EventCard, EventList, SearchBar, ClubFilter, ClubCard, ThemeToggle, PageContainer
│   ├── lib/                 # Hàm thuần: lọc sự kiện, định dạng giờ, action đăng ký thành viên
│   ├── data/                # clubs.json, events.json, index.ts (ghép ảnh CLB)
│   ├── assets/              # Ảnh SVG tự vẽ (từ Ch02)
│   └── test/setup.ts        # Nạp matcher jest-dom cho Vitest
└── TASKS.md                 # Danh sách nhiệm vụ ch4-T1…T7 (cho giảng viên)
```

## Ghi chú

- **Lọc sự kiện là dữ liệu suy ra**: `EventsPage` chỉ giữ state người dùng nhập (`query`, `clubId`, `includePast`) và gọi `filterEvents(...)` ngay lúc render — không `useEffect`, không `useMemo` (React Compiler tự nhớ).
- **Form đăng ký** dùng `useActionState` + `useFormStatus`; action giả lập chậm 0,8 giây và lưu vào `localStorage` (khoá `eduhub-members`).
- **Dark mode**: nút ☾/☀ đổi `data-theme` trên `<html>` qua Context; `index.css` chỉ đổi giá trị token (giống Ch02).
- TypeScript ghim `~6.0` vì `typescript-eslint` 8.x chưa hỗ trợ TypeScript 7.
