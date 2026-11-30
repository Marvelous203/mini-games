# Kế hoạch phát triển Mini Game bài nhiều người chơi

Nov 30, 2026 · @phat

## 1. Tổng quan và mục tiêu

Mục tiêu: xây một website mini game nhiều người chơi cùng lúc, với game bài đầu tiên theo kiểu "bốc bài, né bom", có admin cấu hình bài và luật, và người tạo phòng tự chỉnh phòng của mình.

- **Nền tảng**: lobby, phòng, danh tính người chơi dùng chung. Mỗi game sau này là một module riêng.
- **Game 1**: bài theo lượt, 2-6 người, mỗi ván 5-10 phút, chơi tốt trên điện thoại và máy tính.
- **Khác biệt**: bộ bài, luật và chủ đề đều cấu hình được qua dữ liệu, không viết cứng trong code.
- **Bản quyền**: dùng tên, hình ảnh, nhân vật và tên bài hoàn toàn riêng, không dùng thương hiệu hay hình của game gốc.

Nguyên tắc xuyên suốt:

1. Server là nguồn sự thật, client chỉ gửi ý định.
2. Luật và bài là dữ liệu, engine chỉ diễn giải dữ liệu đó.
3. Mobile trước, đọc được trong 1 giây.
4. Làm MVP nhỏ, chơi thử sớm, rồi mới mở rộng.

## 2. Phạm vi MVP

MVP gồm game chơi được trọn vẹn, phòng cấu hình được và một trang admin tối giản. Tài khoản, xếp hạng và game thứ hai để sau.

| Hạng mục | MVP | Để sau |
| --- | --- | --- |
| Chơi game | Bộ bài cơ bản, 2-6 người, 2-3 twist | Chế độ xếp hạng, giải đấu |
| Phòng | Tạo phòng bằng mã, link mời, cấu hình số người và chủ đề | Ghép trận ngẫu nhiên, phòng công khai |
| Người chơi | Nhập tên, chọn avatar, không cần đăng nhập | Tài khoản, hồ sơ, bạn bè |
| Admin | Đăng nhập admin, sửa bài, luật, chủ đề, xuất bản | Phân quyền nhiều vai, nhật ký chi tiết, A/B test bài |
| Giao diện | Mobile trước, hoạt ảnh bốc bài và nổ bom, âm thanh cơ bản | Hiệu ứng nâng cao, cửa hàng skin |
| Vận hành | Deploy tự động, giám sát lỗi | Nhiều khu vực server, mở rộng ngang |

## 3. Kiến trúc hệ thống

&#91;embedded content: kiến trúc hệ thống · client, Cloudflare, server game, database\]

Người chơi và admin tải giao diện từ Cloudflare, nhưng mọi hành động chơi đi qua WebSocket tới server game. Engine luật trong server là nơi duy nhất quyết định kết quả; client chỉ gửi ý định (ví dụ "ra lá bài X") và nhận phần trạng thái được phép thấy. Ảnh bài do API admin tải lên R2 rồi phục vụ qua CDN.

## 4. Công nghệ và cấu trúc dự án

Toàn bộ dùng TypeScript để client và server chia sẻ kiểu dữ liệu và schema cấu hình bài/luật.

| Lớp | Lựa chọn | Vai trò |
| --- | --- | --- |
| Frontend | React + Vite + Tailwind CSS | Giao diện lobby, bàn chơi, trang admin |
| Hoạt ảnh và âm thanh | Framer Motion, Howler.js | Bốc bài, ra bài, nổ bom, âm báo |
| Realtime server | Node.js + Colyseus | Phòng chơi, đồng bộ trạng thái, kết nối lại |
| Kiểm tra dữ liệu | Zod | Xác thực cấu hình bài/luật ở cả admin và server |
| Cơ sở dữ liệu | PostgreSQL (qua Prisma hoặc Drizzle) | Lưu bài, luật, chủ đề, bộ bài, lịch sử ván |
| Kiểm thử | Vitest, Playwright | Test engine luật, test luồng chơi và admin |
| CI/CD | GitHub Actions | Chạy test và deploy tự động |

Cấu trúc monorepo gợi ý:

- `apps/web`: giao diện người chơi và trang admin (React + Vite).
- `apps/server`: Colyseus, API admin, kết nối DB.
- `packages/game-engine`: luật chơi thuần logic, không phụ thuộc mạng hay giao diện.
- `packages/schema`: kiểu dữ liệu và schema Zod dùng chung cho bài, luật, cấu hình phòng.
- `packages/ui`: thành phần giao diện và design tokens dùng chung.

## 5. Luật chơi cốt lõi và engine luật

Ván chơi chạy theo vòng đời cố định; mọi lá bài chỉ thay đổi trạng thái ván thông qua các "hiệu ứng" được engine diễn giải từ dữ liệu.

**Vòng đời một ván**

1. Chia bài: mỗi người nhận một tay bài khởi đầu, có sẵn một lá gỡ bom. Số bom trong chồng bằng số người chơi trừ 1 (có thể đổi theo cấu hình).
2. Đến lượt: người chơi được ra bài hành động tùy ý, rồi kết thúc lượt bằng cách bốc một lá.
3. Cửa sổ phản đòn: sau mỗi lá được ra, cả bàn có vài giây để ra bài hủy. Server sắp xếp thứ tự và giải quyết chuỗi hủy.
4. Bốc trúng bom: dùng bài gỡ bom để cứu và nhét bom lại chồng bài, hoặc bị loại.
5. Kết thúc: người cuối cùng còn sống thắng.

**Nhóm bài mẫu (đổi tên theo chủ đề)**

| Nhóm | Tác dụng |
| --- | --- |
| Bom | Bốc trúng thì bị loại nếu không có bài gỡ |
| Gỡ bom | Cứu người bốc bom, cho chọn vị trí nhét bom lại |
| Xem trước | Xem 3 lá trên cùng chồng bài |
| Xáo bài | Xáo lại chồng bài |
| Bỏ lượt / Tấn công | Kết thúc lượt không bốc, hoặc đẩy 2 lượt cho người kế |
| Xin bài | Lấy một lá từ người khác |
| Hủy bài | Vô hiệu hóa lá vừa được ra, có thể bị hủy lại |

**Các twist (mỗi cái bật/tắt được)**

- Bom đa dạng: bom hẹn giờ nổ sau 2 lượt, bom chuyền tay.
- Sự kiện vòng: cuối mỗi vòng quay một sự kiện toàn bàn.
- Hồn ma: người bị loại vẫn gài bẫy hoặc bình chọn.

**Thiết kế engine**

- Engine là hàm thuần: nhận (trạng thái, hành động) và trả (trạng thái mới, danh sách sự kiện).
- Mỗi lá bài khai báo hiệu ứng bằng dữ liệu, ví dụ "xem trước N lá", "người kế chơi thêm M lượt". Engine có một thư viện hiệu ứng, và admin chỉ ghép hiệu ứng có sẵn.
- Hiệu ứng mới ngoài thư viện cần lập trình viên thêm vào engine, không thể tạo thuần bằng giao diện admin.
- Cần xử lý rõ các ca biên: chuỗi hủy chồng nhau, hết bài trong chồng, người chơi thoát giữa ván, hết giờ lượt.

## 6. Cấu hình phòng của người tạo phòng

Người tạo phòng (host) chọn từ các tùy chọn do admin cho phép, không tự định nghĩa luật mới. Cấu hình được server kiểm tra và khóa khi ván bắt đầu.

| Tùy chọn | Giá trị | Ghi chú |
| --- | --- | --- |
| Số người chơi tối đa | 2-6 (mặc định 4) | Giới hạn trên/dưới do admin đặt theo bộ bài |
| Chủ đề bài | Chọn 1 trong các chủ đề đã xuất bản | Quyết định hình ảnh, tên bài, âm thanh |
| Bộ luật | Cổ điển, Hỗn loạn, Tùy chỉnh nhẹ | Là các preset do admin tạo |
| Twist | Bật/tắt từng twist | Chỉ hiện twist tương thích với bộ luật |
| Thời gian mỗi lượt | 15, 30, 60 giây hoặc không giới hạn | Hết giờ thì tự bốc bài |
| Cửa sổ phản đòn | 2-5 giây | Có thể tắt |
| Chế độ phòng | Riêng tư (mã/link) | Phòng công khai để sau MVP |
| Cho phép người xem | Bật/tắt | Người xem không thấy bài của ai |
| Bot lấp chỗ | Bật/tắt | Bot thế người rớt mạng hoặc đủ số người |

**Luồng tạo phòng**

1. Host nhập tên, chọn chủ đề và số người tối đa.
2. Hệ thống tạo mã phòng và link mời.
3. Người chơi vào phòng, chọn avatar; host xem danh sách và có thể mời ra.
4. Khi đủ số người tối thiểu, host bấm bắt đầu; cấu hình bị khóa.

**Quy tắc**

- Server tự xác thực cấu hình: số người phải nằm trong khoảng bộ bài hỗ trợ, bộ bài phải đủ lá cho số người đã chọn.
- Nếu host rời phòng khi chưa bắt đầu, quyền host chuyển cho người vào sớm nhất.
- Cấu hình phòng lưu kèm phiên bản bộ bài, để ván đang chơi không bị ảnh hưởng khi admin cập nhật.

## 7. Khu vực Admin: cấu hình bài, luật và chủ đề

Admin quản lý toàn bộ nội dung game qua giao diện web, không cần sửa code. Mọi thay đổi đi qua bản nháp, kiểm tra, rồi mới xuất bản.

**Chức năng chính**

| Module | Admin làm được gì |
| --- | --- |
| Thẻ bài | Tạo/sửa lá bài: tên, mô tả, loại, hình, hiệu ứng (chọn từ thư viện hiệu ứng), độ hiếm, điều kiện được ra |
| Chủ đề | Tạo chủ đề: bảng màu, hình lá bài, tên nhóm bài, âm thanh, ảnh nền; gán vào bộ bài |
| Bộ bài | Chọn lá nào và số lượng mỗi lá, theo số người chơi (bảng số lượng cho 2, 3, 4, 5, 6 người) |
| Bộ luật | Tham số luật: số bài khởi đầu, số bom, số lượt tấn công, thời gian, twist được phép |
| Twist và sự kiện | Bật/tắt, đặt tần suất và trọng số của sự kiện vòng |
| Giới hạn phòng | Khoảng số người, thời gian lượt, cửa sổ phản đòn mà host được chọn |
| Xem trước và thử | Chế độ chơi thử một mình với bot để thử bộ bài trước khi xuất bản |
| Phiên bản | Lịch sử thay đổi, so sánh, quay lại bản cũ |
| Người dùng admin | Đăng nhập, vai trò (biên tập, xuất bản, chỉ xem) |

**Vòng đời nội dung**

1. Bản nháp: admin chỉnh sửa thoải mái, chưa ảnh hưởng người chơi.
2. Kiểm tra tự động: schema hợp lệ, bộ bài đủ lá cho mọi số người, mỗi lá có hiệu ứng tồn tại trong engine, có bài gỡ bom đủ dùng, không có vòng lặp hủy vô hạn.
3. Chơi thử: mô phỏng nhanh hàng trăm ván với bot để phát hiện bộ bài lệch (ví dụ ván quá ngắn hoặc người đi đầu thắng quá nhiều).
4. Xuất bản: tạo một phiên bản bất biến, gắn số phiên bản.
5. Ván đang chơi giữ nguyên phiên bản cũ; ván mới dùng phiên bản mới.

**Giới hạn cần nói rõ**

- Admin ghép và chỉnh tham số các hiệu ứng có sẵn. Muốn một cơ chế hoàn toàn mới (ví dụ "đổi chỗ ngồi") thì lập trình viên thêm hiệu ứng vào engine, rồi nó mới hiện trong admin.
- Hình ảnh tải lên cần giới hạn kích thước, định dạng và lưu trên Cloudflare R2 (hoặc dịch vụ tương đương) để phục vụ qua CDN.
- Trang admin tách biệt khỏi trang người chơi: đường dẫn riêng, đăng nhập riêng, mọi API admin kiểm tra quyền ở server.

## 8. Mô hình dữ liệu

Nội dung game lưu trong PostgreSQL dưới dạng các thực thể có phiên bản; ván đang chạy chỉ giữ trong bộ nhớ server, khi kết thúc mới ghi lịch sử.

| Thực thể | Trường chính | Ghi chú |
| --- | --- | --- |
| Card (thẻ bài) | id, tên, loại, mô tả, danh sách hiệu ứng kèm tham số, điều kiện ra bài, tham chiếu hình theo chủ đề | Hiệu ứng lưu dạng JSON, kiểm tra bằng schema Zod |
| Theme (chủ đề) | id, tên, bảng màu, ánh xạ card sang hình và tên hiển thị, âm thanh, ảnh nền | Một chủ đề đổi diện mạo, không đổi luật |
| Deck (bộ bài) | id, danh sách (card, số lượng) cho từng số người chơi | Tách khỏi chủ đề để một bộ luật dùng nhiều chủ đề |
| RuleSet (bộ luật) | id, bài khởi đầu, số bom, tham số tấn công, thời gian mặc định, twist cho phép | Là preset cho host chọn |
| RoomLimits | khoảng số người, thời gian lượt cho phép, cửa sổ phản đòn | Gắn vào RuleSet |
| ContentVersion | id, số phiên bản, trạng thái (nháp, đã xuất bản), người tạo, thời điểm | Gói snapshot bất biến của card, deck, rule, theme |
| AdminUser | id, email, vai trò, mật khẩu băm hoặc đăng nhập bên thứ ba | Tách hẳn khỏi người chơi |
| GameRecord | id, phiên bản nội dung, cấu hình phòng, người chơi, kết quả, nhật ký hành động | Dùng để phân tích cân bằng và gỡ lỗi |

**Nguyên tắc**

- Cấu hình phòng của host lưu kèm ID phiên bản nội dung, nên ván luôn tái hiện được.
- Nhật ký hành động của ván chỉ gồm sự kiện (ai ra lá nào, bốc gì), đủ để phát lại ván.
- Hình ảnh lưu trên kho đối tượng (Cloudflare R2), cơ sở dữ liệu chỉ giữ đường dẫn.
- Khi nội dung lớn lên, thêm Redis để lưu trạng thái phòng chia sẻ giữa nhiều server (không cần cho MVP).

## 9. Giao diện và design system

Design system làm nhẹ, ưu tiên điện thoại và đọc nhanh, tách thành tầng nền tảng dùng chung và tầng riêng của game bài. Chủ đề do admin cấu hình chỉ đổi lớp "da" (màu, hình, âm thanh), không đổi bố cục.

- **Tokens**: màu theo vai trò (thương hiệu, loại bài, trạng thái), thang khoảng cách, bo góc, thời lượng chuyển động. Chủ đề ghi đè tokens bằng biến CSS.
- **Màu theo loại bài**: mỗi loại một màu cố định kèm biểu tượng, để người mù màu vẫn phân biệt được.
- **Chữ**: tối đa 2 font, bắt buộc hỗ trợ đầy đủ dấu tiếng Việt.
- **Lá bài**: cấu trúc cố định (hình, tên, mô tả ngắn, biểu tượng loại) với các trạng thái úp, ngửa, đang chọn, không dùng được, đang bay, bị hủy.
- **Bàn chơi**: tay bài cuộn ngang, chồng bốc và chồng bỏ, ghế người chơi, đồng hồ lượt, vùng phản đòn, thanh emoji nhanh.
- **Mobile**: vùng chạm tối thiểu 44px, nút chính ở nửa dưới màn hình, thiết kế màn hình dọc trước.
- **Trạng thái đặc biệt**: rớt mạng, chờ người chơi, bot thế chỗ, bị loại và xem tiếp.
- **Trang admin**: dùng chung tokens nhưng bố cục dạng bảng và biểu mẫu; có xem trước lá bài theo từng chủ đề ngay khi chỉnh.
- **Âm thanh**: bộ âm báo cho bốc bài, ra bài, đến lượt, nổ bom, thắng, thua; mỗi chủ đề có thể có bộ riêng.

## 10. Deploy và vận hành

Frontend và ảnh chạy trên Cloudflare (bạn đã dùng sẵn); server game chạy trên một nền tảng container giữ tiến trình liên tục. Với người mới, nên bắt đầu bằng Railway, rồi cân nhắc Fly.io khi cần mở rộng. Giá dưới đây tra ngày 30/11/2026, cần kiểm tra lại trước khi quyết định.

**Phân vai các dịch vụ**

| Thành phần | Nơi chạy | Ghi chú |
| --- | --- | --- |
| Web người chơi + admin (React) | Cloudflare Pages | Build từ GitHub, mỗi nhánh có bản xem trước |
| Ảnh bài, âm thanh | Cloudflare R2 + CDN | Admin tải lên, người chơi tải qua CDN |
| Server game (Colyseus) | Railway hoặc Fly.io | Tiến trình Node chạy liên tục, giữ kết nối WebSocket |
| PostgreSQL | Dịch vụ Postgres của Railway hoặc Fly | Lưu nội dung game và lịch sử ván |
| DNS, HTTPS, chống tấn công | Cloudflare | Ví dụ `play.tenmien.com` trỏ về Pages, `api.tenmien.com` trỏ về server game |

Không chạy server game trên nền tảng serverless, vì phòng chơi giữ trạng thái trong bộ nhớ và cần kết nối dài.

**So sánh Railway và Fly.io cho người mới**

| Tiêu chí | Railway | Fly.io |
| --- | --- | --- |
| Độ dễ bắt đầu | Rất dễ: nối GitHub, tự build và deploy, giao diện web trực quan | Cần dùng dòng lệnh `fly` và file cấu hình, nhiều tùy chỉnh hơn |
| Mô hình giá | Phí gói cộng phí dùng: Hobby 5 USD/tháng đã gồm 5 USD tài nguyên ([nguồn](https://docs.railway.com/pricing/free-plan)); RAM 10 USD/GB/tháng, CPU 20 USD/vCPU/tháng ([nguồn](https://docs.railway.com/pricing)) | Tính theo giây khi máy chạy; gói Free có 5 USD dùng mỗi tháng, tối đa 3 máy, bắt buộc có thẻ ([nguồn](https://fly.io/pricing)) |
| Chạy liên tục | Gói Free cho dịch vụ ngủ khi rảnh; muốn chạy liên tục và chọn khu vực cần Hobby ([nguồn](https://docs.railway.com/pricing/free-plan)) | Máy chạy liên tục được, tính tiền theo giờ chạy |
| WebSocket | Hỗ trợ, kết nối không bị cắt vì không hoạt động ([nguồn](https://railway.com/guides/socketio)) | Hỗ trợ, chạy trực tiếp trên máy ảo |
| Mở rộng, nhiều khu vực | Có nhưng ít tùy chỉnh | Mạnh: chạy nhiều khu vực, sát người chơi |
| Phù hợp | MVP và vài trăm người chơi | Khi cần nhiều khu vực hoặc kiểm soát hạ tầng |

**Khuyến nghị**: bắt đầu với Railway gói Hobby cho MVP (ít thao tác nhất, đủ cho vài trăm người chơi cùng lúc). Giữ server đóng gói bằng Docker để chuyển sang Fly.io sau này mà không viết lại. Chọn khu vực gần Việt Nam (Singapore) nếu nền tảng cho phép; cần xác nhận trong bảng điều khiển.

**Các bước deploy lần đầu**

1. Tạo repo GitHub cho monorepo, thêm Dockerfile cho `apps/server` (tài liệu Colyseus có mẫu, [nguồn](https://docs.colyseus.io/deployment/)).
2. Tạo dự án Railway, nối GitHub, tạo dịch vụ từ `apps/server`, thêm Postgres, khai báo biến môi trường.
3. Thêm đường kiểm tra sức khỏe `/health` để deploy mới chỉ nhận kết nối khi đã sẵn sàng.
4. Tạo dự án Cloudflare Pages cho `apps/web`, khai báo địa chỉ server game qua biến môi trường.
5. Trỏ tên miền: `api` về Railway, `play` về Pages; bật HTTPS để dùng kết nối WebSocket bảo mật (wss).
6. Thiết lập GitHub Actions: chạy test, rồi deploy khi gộp vào nhánh chính.

**Vận hành**

- **Deploy không làm đứt ván**: Colyseus có cơ chế tắt dần khi nhận tín hiệu dừng, phòng được báo và tiến trình chỉ thoát khi hết phòng ([nguồn](https://docs.colyseus.io/deployment/)). Nên deploy lúc vắng người hoặc thông báo bảo trì.
- **Giám sát**: Sentry cho lỗi cả web và server; theo dõi số phòng đang mở, số ván hoàn thành, tỉ lệ rớt kết nối.
- **Sao lưu**: bật sao lưu Postgres hằng ngày; nội dung game xuất bản là bản bất biến nên dễ khôi phục.
- **Chi phí ước tính giai đoạn đầu**: khoảng 5-20 USD mỗi tháng cho server và Postgres, cộng tên miền; Cloudflare Pages và R2 gần như miễn phí ở quy mô nhỏ. Đây là ước tính, cần đo thực tế sau một tuần chạy.
- **Khi lớn hơn**: thêm Redis để chia sẻ trạng thái phòng, chạy nhiều server game, hoặc chuyển sang Fly.io nhiều khu vực.

## 11. Bảo mật và chống gian lận

Nguyên tắc chính: không tin client. Mọi quyết định về luật, bài và quyền đều do server đưa ra.

| Rủi ro | Cách xử lý |
| --- | --- |
| Lộ bài người khác | Server chỉ gửi cho mỗi người phần trạng thái họ được thấy; chồng bài và tay bài người khác không bao giờ gửi xuống client |
| Gửi hành động giả | Server kiểm tra mọi hành động theo trạng thái hiện tại (đúng lượt, có lá đó, hiệu ứng hợp lệ) và bỏ qua hành động sai |
| Cấu hình phòng bị can thiệp | Xác thực lại bằng schema ở server; không tin giá trị client gửi |
| Truy cập admin trái phép | Đăng nhập riêng cho admin, kiểm tra quyền ở mọi API, bật xác thực hai bước, ghi nhật ký thay đổi |
| Tải lên tệp độc hại | Giới hạn định dạng và dung lượng ảnh, quét loại tệp, lưu trên R2 tách khỏi server game |
| Spam phòng và chat | Giới hạn số phòng mỗi địa chỉ, giới hạn tốc độ gửi hành động và emoji, lọc từ cấm nếu có chat |
| Tấn công làm sập server | Cloudflare chống tấn công cơ bản; giới hạn số kết nối và kích thước thông điệp |
| Rò rỉ khóa và mật khẩu | Lưu trong biến môi trường của nền tảng, không đưa vào repo; băm mật khẩu admin |

Về dữ liệu cá nhân: bản MVP không cần tài khoản, chỉ lưu tên hiển thị và nhật ký ván. Khi thêm tài khoản, cần chính sách quyền riêng tư và tuân thủ quy định bảo vệ dữ liệu cá nhân của Việt Nam.

## 12. Kiểm thử

Rủi ro lớn nhất nằm ở luật chơi và đồng bộ, nên kiểm thử tập trung vào engine và các ca biên trước giao diện.

| Lớp | Nội dung | Công cụ |
| --- | --- | --- |
| Engine luật | Test từng hiệu ứng và chuỗi hủy bài chồng nhau, hết chồng bài, người chơi thoát giữa ván, hết giờ lượt | Vitest |
| Mô phỏng hàng loạt | Bot chơi hàng nghìn ván với mỗi bộ bài để kiểm tra độ dài ván, tỉ lệ thắng theo vị trí, không kẹt luật | Script Node dùng engine |
| Schema nội dung | Mọi bài, bộ bài, luật do admin tạo phải qua kiểm tra hợp lệ trước khi xuất bản | Zod + test |
| Server realtime | Nhiều client giả cùng vào phòng, kết nối lại giữa ván, độ trễ và mất gói | Colyseus test + script |
| Giao diện | Luồng tạo phòng, chơi một ván, trang admin sửa và xuất bản bài | Playwright |
| Thiết bị | Điện thoại thật (iOS, Android), mạng yếu, xoay màn hình | Kiểm thử thủ công |
| Chơi thử với người | Nhóm bạn bè chơi 20-30 ván, ghi lại chỗ rối và chỗ chán | Quan sát và phiếu phản hồi |

Nên thử luật bằng bài giấy trước khi lập trình, để sửa sớm những chỗ chơi không vui.

## 13. Lộ trình theo giai đoạn

&#91;embedded content: lộ trình · 6 giai đoạn, 3 cổng kiểm tra\]

Thời gian là ước tính cho một người làm chính, cần điều chỉnh theo nhân lực thực tế. Ba cổng là điều kiện để sang giai đoạn kế tiếp; engine làm trước với bộ bài viết bằng dữ liệu, rồi admin mới được xây lên trên đó.

## 14. Rủi ro và cách xử lý

| Rủi ro | Mức độ | Cách xử lý |
| --- | --- | --- |
| Luật mất cân bằng, ván chán hoặc quá may rủi | Cao | Thử bài giấy trước; mô phỏng bằng bot; thu dữ liệu ván thật rồi chỉnh qua admin |
| Đồng bộ cửa sổ phản đòn gây lỗi | Cao | Server quyết định thứ tự duy nhất; test nhiều client giả; làm sau khi luật cơ bản ổn |
| Admin cấu hình ra bộ bài hỏng | Trung bình | Kiểm tra tự động, chơi thử bằng bot, xuất bản phiên bản bất biến và cho phép quay lại |
| Muốn cơ chế mới ngoài thư viện hiệu ứng | Trung bình | Chấp nhận giới hạn; lập trình viên thêm hiệu ứng vào engine khi cần |
| Vi phạm bản quyền game gốc | Cao | Dùng tên, hình, nhân vật riêng; rà soát nội dung trước khi công khai |
| Làm quá nhiều thứ trước khi có người chơi thật | Cao | Bám MVP; hoãn tài khoản, xếp hạng, phòng công khai |
| Độ trễ cao với người chơi ở Việt Nam | Trung bình | Đặt server ở Singapore; đo độ trễ thực tế; cân nhắc Fly.io nhiều khu vực |
| Chi phí tăng ngoài dự kiến | Thấp | Đặt giới hạn chi tiêu và cảnh báo trên nền tảng; kiểm tra hóa đơn hằng tuần ở giai đoạn đầu |
| Phụ thuộc một người làm | Trung bình | Viết tài liệu, giữ cấu trúc monorepo gọn, có test để dễ bàn giao |

## 15. Chỉ số thành công và câu hỏi cần chốt

**Chỉ số cho bản đầu**

| Chỉ số | Mục tiêu |
| --- | --- |
| Ván hoàn thành trên ván bắt đầu | Trên 80% |
| Thời lượng trung bình mỗi ván | 5-10 phút |
| Người chơi quay lại chơi ván thứ hai | Trên 50% trong nhóm thử |
| Lỗi nghiêm trọng khi chơi (mất đồng bộ, kẹt ván) | Dưới 1% số ván |
| Thời gian admin thêm một lá bài mới và xuất bản | Dưới 10 phút, không cần lập trình viên |

**Câu hỏi cần chốt trước khi bắt đầu**

- [ ] Chủ đề đầu tiên là gì (Chợ Tết, Bữa tiệc ma, Siêu thị hỗn loạn, hay ý khác) và tên game?
- [ ] Ai làm gì: bạn tự làm toàn bộ hay có thêm người thiết kế và lập trình?
- [ ] Quy mô dự kiến: chơi với bạn bè hay hướng tới hàng nghìn người cùng lúc?
- [ ] Admin ban đầu là một người hay nhiều người, cần phân quyền ngay chưa?
- [ ] Host được chỉnh những tham số nào ngoài danh sách ở mục 6, và có cần phòng công khai ở bản đầu không?
- [ ] Cần chat trong phòng hay chỉ emoji nhanh?
- [ ] Có kế hoạch kiếm tiền không, vì ảnh hưởng đến thiết kế tài khoản và thanh toán?
- [ ] Cần hỗ trợ ngôn ngữ nào ngoài tiếng Việt?
