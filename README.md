# CÁI ĐÙNGG! — Nền tảng Mini-Game Bài Nhiều Người Chơi

Website mini-game nhiều người chơi theo thời gian thực (2–6 người), với game đầu tiên là **CÁI ĐÙNGG!** (thể loại bốc bài, né bom, phản đòn và bluff chiến thuật), hỗ trợ tùy chỉnh phòng chơi và trang quản trị (Admin Studio) cấu hình bài, chủ đề, luật chơi bằng dữ liệu.

## Tính năng chính

- **Nền tảng dùng chung**: Sảnh chờ, tạo/vào phòng bằng mã 6 ký tự hoặc link mời, danh tính người chơi không cần đăng nhập, sẵn sàng mở rộng thêm mini-game #2, #3.
- **Lối chơi cốt lõi**: Chia bài, ra bài hành động, cửa sổ phản đòn (*Chặn Đứng!*), bốc bài, gỡ bom & chọn vị trí giấu lại bom vào chồng bài.
- **Chọn nhân vật & Kỹ năng riêng**: Mỗi người được chia 3 nhân vật khi vào phòng (có thể Roll lại 1 lần); mỗi nhân vật sở hữu 1 kỹ năng riêng hồi chiêu mỗi 2 lượt (*Bác Sĩ Gỡ Mìn*, *Ảo Thuật Gia*, *Đặc Vụ Ngầm*, *Kẻ Cắp Bóng Đêm*, *Hộ Vệ Thép*, *Kẻ Đốt Pháo*).
- **Vai bí mật (Bluff)**: 4 vai ngầm (*Người Cứu Hộ*, *Kẻ Phá Bĩnh*, *Thám Tử Ngầm*, *Kẻ Sống Sót*) với kỹ năng 1 lần/ván, chỉ tiết lộ khi kết thúc ván.
- **Bom đa dạng & Twist**: Bom hẹn giờ (2 lượt), Bom chuyền tay, Bom giả (xì khói), Hồn ma quấy phá, và 5 Sự kiện cuối vòng (Đổi tay bài, Hai bom cùng lúc, Cấm ra bài 1 lượt, Mưa Bom Giả, Cơn gió hỗn loạn).
- **Chế độ 2 Đội (Đỏ vs Xanh)**: Hợp tác theo đội — nếu 1 thành viên trong đội nổ bom, cả đội đó thua.
- **Trải nghiệm bàn chơi**: Kéo bài từ dưới lên để ra bài (*Drag-to-Play*), tay bài xếp quạt, đồng hồ vòng quanh avatar, hiệu ứng bài bay/nổ bom/pháo giấy tôn trọng `prefers-reduced-motion`, âm thanh Web Audio & rung điện thoại (có nút bật/tắt), và bảng nhật ký chi tiết theo từng vòng.
- **Admin Studio (`/admin`)**: Sửa thẻ bài kèm xem trước theo chủ đề, chỉnh màu chủ đề, cân bằng số lượng bài (2–6 người), chỉnh bộ luật, chạy mô phỏng 100 ván bot, xuất bản phiên bản và khôi phục phiên bản cũ.

## Cấu trúc Monorepo

```text
mini-games/
├── apps/
│   ├── web/              # Frontend React + Vite + Tailwind CSS + Framer Motion
│   └── server/           # Realtime Server (Express + WebSocket) & Admin API
├── packages/
│   ├── schema/           # Kiểu dữ liệu TypeScript, Zod schemas, dữ liệu nhân vật/vai & seed mặc định
│   └── game-engine/      # Engine luật chơi thuần logic, Bot AI, Validator & Vitest tests
├── package.json
├── pnpm-workspace.yaml
└── tsconfig.base.json
```

## Yêu cầu môi trường

- **Node.js**: >= 20
- **pnpm**: >= 9 (đang dùng pnpm 12)

## Cài đặt và Chạy thử (Development)

```powershell
# 1. Cài đặt toàn bộ dependencies
pnpm install

# 2. Build các package dùng chung và chạy dev server (web + server song song)
pnpm dev
```

Sau khi chạy `pnpm dev`:
- **Sảnh & Game**: `http://localhost:5173`
- **Admin Studio**: `http://localhost:5173/admin` (mật khẩu mặc định: `admin123`)
- **Server API & WebSocket**: `http://localhost:3001` (healthcheck tại `/health`)

## Lệnh Build và Kiểm thử

```powershell
# Build toàn bộ workspace
pnpm -r build

# Chạy unit test cho game engine (Vitest)
pnpm -r test
```

## Biến môi trường (Server)

| Biến | Mặc định | Mô tả |
| --- | --- | --- |
| `PORT` | `3001` | Cổng chạy HTTP & WebSocket server |
| `ADMIN_PASSWORD` | `admin123` | Mật khẩu đăng nhập trang `/admin` |
