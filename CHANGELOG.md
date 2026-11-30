# Changelog

Mọi thay đổi đáng chú ý của dự án **CÁI ĐÙNGG! (Mini-Games Platform)** đều được ghi lại trong tệp này.

## [0.4.0] - 2026-11-30

### Added
- **Chọn nhân vật & Roll lại**: Chia 3 nhân vật ngẫu nhiên khi vào phòng chờ, hỗ trợ đổi 1 lần (`reroll_characters`).
- **6 Nhân vật & Kỹ năng hồi chiêu 2 lượt**: *Bác Sĩ Gỡ Mìn*, *Ảo Thuật Gia*, *Đặc Vụ Ngầm*, *Kẻ Cắp Bóng Đêm*, *Hộ Vệ Thép*, *Kẻ Đốt Pháo*.
- **Vai bí mật (4 vai ngầm)**: *Người Cứu Hộ*, *Kẻ Phá Bĩnh*, *Thám Tử Ngầm*, *Kẻ Sống Sót* với kỹ năng 1 lần/ván và màn hình tiết lộ vai khi kết thúc ván.
- **Bom đa dạng**: Bổ sung *Bom Chuyền Tay* (`hot_potato`), *Bom Giả* (`fake_bomb`) và chỉnh *Bom Hẹn Giờ* nổ sau 2 lượt.
- **5 Sự kiện vòng**: *Đổi tay bài toàn bàn*, *Hai bom cùng lúc*, *Cấm ra bài 1 lượt*, *Mưa Bom Giả*, *Cơn gió hỗn loạn*.
- **Chế độ 2 Đội (`team`)**: Đội Đỏ vs Đội Xanh, cho phép đổi đội trong phòng chờ; 1 thành viên nổ bom thì cả đội thua.
- Bổ sung unit test cho kỹ năng hồi chiêu, bom giả và chế độ 2 đội (11/11 tests pass).

## [0.3.0] - 2026-11-30

### Added
- **Nhật ký theo vòng (`GameLogPanel`)**: Gắn số `round` vào toàn bộ sự kiện trong engine, hiển thị bảng nhật ký ở góc phải bàn chơi kèm modal lọc và xem chi tiết theo từng vòng.
- **Kéo bài để ra bài (Drag-to-Play)**: Cho phép kéo lá bài từ tay bài lên trên để đánh bài trực tiếp trên cả máy tính và điện thoại.

### Fixed
- Khắc phục lỗi giật tay bài bằng cách tách `HandCard` với `React.memo` và thay `transition-all` bằng `transition-colors`.
- Khắc phục lỗi màn hình đen do đặt `useCallback` sau các lệnh `return` sớm trong `RoomPage.tsx`.

## [0.2.0] - 2026-11-30

### Added
- **Hệ thống hoạt ảnh dựa trên sự kiện server (`useEventQueue` & `TableEffectsOverlay`)**: Bài bay đường cong khi bốc/ra/xin bài, chồng bài có độ dày giảm dần, xáo bài tách đôi, bom nổ (rung màn hình, ánh chớp, mảnh văng), gỡ bom trượt vào chồng bài, phản đòn gạch chéo và pháo giấy chiến thắng.
- **Ghế quanh bàn & Đồng hồ vòng SVG (`PlayerSeat`)**: Đồng hồ đếm ngược quanh avatar, trạng thái *Hồn ma*, *Mất mạng*, *Bot*, huy hiệu nhảy số bài.
- **Âm thanh & Rung (`sound.ts`, `haptics.ts`)**: Âm thanh Web Audio đầy đủ (kèm đếm ngược 3 giây cuối), rung phản hồi trên điện thoại và nút bật/tắt âm thanh/rung trên bàn chơi.
- Tôn trọng `prefers-reduced-motion` của thiết bị và có nút bỏ qua hiệu ứng lớn.

## [0.1.0] - 2026-11-30

### Added
- Khởi tạo monorepo `pnpm` (`packages/schema`, `packages/game-engine`, `apps/server`, `apps/web`).
- Xây dựng game engine thuần logic cho **CÁI ĐÙNGG!** (chia bài, ra bài, chuỗi hủy bài trong cửa sổ phản đòn, bốc bài, gỡ bom, bot AI, bộ kiểm tra hợp lệ) và 8 unit test Vitest.
- Xây dựng server Express + WebSocket (`/ws`) quản lý phòng, bot lấp chỗ, lưu nội dung `data/content.json` và API Admin.
- Xây dựng giao diện Sảnh chờ (`LobbyPage`), Phòng chờ & Bàn chơi (`RoomPage`), và Trang quản trị (`AdminPage`) hỗ trợ sửa thẻ bài, chủ đề, bộ bài, bộ luật, chạy mô phỏng 100 ván bot, xuất bản và khôi phục phiên bản.
