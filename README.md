# HomegroundParty online — Quảng trường ảo và rạp chiếu phim

Đây là bản tái dựng và nâng cấp dự án dựa trên hai video do người dùng cung cấp. Mã nguồn và máy chủ của bản này được phát triển độc lập với hệ thống eParty gốc. Xem bản phân tích đầy đủ hai video và phân loại tính năng trong [docs/ANALYSIS.md](docs/ANALYSIS.md), cùng các thuật toán quản lý trạng thái và kiểm tra dữ liệu trong [docs/ALGORITHMS.md](docs/ALGORITHMS.md).

## Chạy trên Windows
 
1. Cài Node.js 20 trở lên.
2. Nhấp đúp vào `START.bat`.

Trình khởi chạy kiểm tra Node.js và các thư viện cần thiết, tránh mở thêm một máy chủ trên cổng 3000, khởi động máy chủ cục bộ, chờ máy chủ phản hồi yêu cầu kiểm tra trạng thái rồi mở trình duyệt. Tệp `.env` là tùy chọn. Sao chép `.env.example` thành `.env` nếu cần cấu hình `PORT`, `MAX_ROOM_PLAYERS` và `PUBLIC_ORIGIN`. Để gửi góp ý qua email đến quản trị viên, cấu hình `SMTP_SERVICE` hoặc `SMTP_HOST` cùng với `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` và `SMTP_FROM` nếu cần. Đặt các biến này trong môi trường máy chủ và giữ thông tin đăng nhập SMTP ngoài mã giao diện và kho mã nguồn. Khi dịch vụ email chưa được cấu hình, biểu mẫu góp ý sẽ báo rằng tin nhắn chưa được gửi. Để dừng máy chủ, đóng cửa sổ lệnh `eParty server` đang thu nhỏ.

Nếu chạy dự án bằng dòng lệnh, chạy `npm install` một lần rồi chạy `npm start`. Lệnh `npm run dev` bật chế độ theo dõi thay đổi của Node.js. Mở `http://localhost:3000`. Để thử chế độ nhiều người chơi qua mạng LAN, truy cập địa chỉ LAN của máy chủ từ thiết bị khác và cho phép kết nối đến cổng TCP đã cấu hình.

## Tính năng hiện có

- Quảng trường và rạp chiếu phim 3D bằng Three.js, hỗ trợ di chuyển, kéo để xoay camera, thu phóng, tạo nhân vật bằng mã và chuyển phòng.
- Tháp màn hình trung tâm có bốn mặt cấu hình riêng, tương tác khi đến gần quầy vé và vé vào rạp miễn phí do máy chủ cấp.
- Socket.IO đồng bộ danh sách người chơi và chuyển động, tách biệt các phòng, hỗ trợ trò chuyện theo phòng, biểu cảm và chỉ định chủ phòng.
- Sơ đồ ghế tương tác và đặt ghế có xác thực ở máy chủ. Người chơi phải ở gần ghế để máy chủ chấp nhận yêu cầu đặt ghế.
- Hồ sơ nhân vật gắn với tài khoản Google, có bản xem trước 3D xoay bằng thao tác kéo. Người chơi có thể chọn màu da, trang phục, tóc và mắt, cũng như kiểu khuôn mặt, tóc, mắt, trang phục và phụ kiện.
- Chủ phòng điều khiển phát YouTube. Trang hỗ trợ nhúng nội dung web qua HTTPS theo chính sách của nhà cung cấp, đồng bộ hàng chờ phát và cho phép chuyển sang nội dung tiếp theo bằng tay khi nguồn phát thiếu sự kiện báo kết thúc.
- Ghế băng ở quảng trường, phòng tụ họp nhiều người chơi và các thao tác tương tác được đồng bộ.
- Trình khởi chạy Windows chỉ cần một thao tác.

## Truy cập cục bộ và qua Internet

`START.bat` chạy máy chủ trên máy tính hiện tại. Để truy cập qua Internet, triển khai dự án Node.js lên dịch vụ lưu trữ cho phép tiến trình web chạy liên tục và hỗ trợ nâng cấp kết nối lên WebSocket. Cấu hình `PORT` do dịch vụ cung cấp, dùng HTTPS, đặt `PUBLIC_ORIGIN` đúng với địa chỉ gốc của trang công khai, rồi kiểm tra phản hồi của `/api/health` và kết nối Socket.IO sau khi triển khai.

Máy chủ hiện chạy một tiến trình Node.js và giữ danh sách người chơi đang trực tuyến, trạng thái ghế, lịch sử trò chuyện và trạng thái phát trong bộ nhớ. Hồ sơ nhân vật được lưu trong `data/state.json`. Để giữ hồ sơ qua các lần khởi động lại, dịch vụ lưu trữ cần cung cấp bộ nhớ lưu trữ bền vững cho tệp này. Chỉ chạy nhiều phiên bản máy chủ sau khi đã cấu hình cơ sở dữ liệu dùng chung và bộ điều hợp Socket.IO. Quyền điều khiển tháp ở quảng trường được xác định bằng cách đối chiếu mã định danh OpenID Connect (`sub`) của tài khoản Google đã đăng nhập với `PLAZA_OWNER_ACCOUNT_ID`. Mã này giữ nguyên qua các lần đăng nhập.

## Đăng nhập Google

1. Trong Google Cloud, cấu hình màn hình yêu cầu cấp quyền và tạo ứng dụng khách OAuth loại **Ứng dụng web**.
2. Khi phát triển cục bộ, đăng ký `http://localhost:3000/auth/google/callback` làm địa chỉ chuyển hướng. Với trang công khai, đăng ký cùng đường dẫn dưới đúng địa chỉ gốc HTTPS đã cấu hình trong `PUBLIC_ORIGIN`.
3. Đặt `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET` trong môi trường máy chủ hoặc tệp `.env` cục bộ. Sau đó khởi động lại eParty.

Cần phiên đăng nhập Google còn hiệu lực để vào rạp và lưu dữ liệu tài khoản. Khách vẫn có thể khám phá quảng trường, vào phòng tụ họp và đọc nội quy. Trình duyệt giữ cookie phiên có thuộc tính `HttpOnly`. Phiên đăng nhập được giữ trong bộ nhớ máy chủ, vì vậy người chơi cần đăng nhập lại sau khi máy chủ khởi động lại. Dữ liệu nhân vật và tủ đồ được lưu theo tài khoản Google trong `data/state.json`. Hồ sơ khách từ phiên bản trước được lưu riêng. Giữ kín mã bí mật OAuth và cơ sở dữ liệu cục bộ.

[Hướng dẫn cấu hình Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)

## Quản trị và kiểm duyệt

Tài khoản Google `phamhuyhoang48692003@gmail.com` được xác minh rồi gắn cố định với ID Google của chủ sở hữu trong lần đăng nhập đầu tiên. Chủ sở hữu có thể bổ nhiệm tài khoản đã đăng ký và xem nhật ký quản trị. Quyền được kiểm tra phía máy chủ ngay khi thực hiện mỗi thao tác.

Quyền, báo cáo, bằng chứng, hạn chế và nhật ký được lưu trong `data/moderation.db`, mã hóa bằng khóa `data/moderation.key`. Giữ cả hai tệp trên ổ lưu trữ lâu dài, giới hạn quyền đọc cho tiến trình eParty và lưu khóa riêng trong bản sao lưu được bảo vệ. Dữ liệu quản trị hiện chạy trên một tiến trình Node.js. Báo cáo lỗi cũ trong `data/reports.json` được nhập vào kho kiểm duyệt ở lần khởi tạo đầu tiên. Góp ý được lưu trong bảng quản trị và cũng được gửi qua email khi SMTP hoạt động.

Cửa hàng lưu số dư Xu, giao dịch và đồ đã mua trong `data/state.json`. Tài khoản thường nhận **80 Xu** ở lần đăng nhập đầu tiên. Bộ vest giá **70 Xu**, cà vạt **10 Xu**, giày tây **40 Xu**, mỗi Jersey World T1 **100 Xu** và mỗi bộ MU **40 Xu**. Giá mặc định của nhóm đồ vest và Jersey World T1 có thể được ghi đè bằng giá nguyên dương theo mã vật phẩm trong đối tượng JSON `SHOP_PRICES`. Jacket World T1 hiển thị “Sắp mở bán” cho mọi tài khoản. Lịch Trang bị T1 được lưu cùng dữ liệu quản trị và hiển thị theo giờ Việt Nam.

Mặc định, địa chỉ IP lấy từ kết nối trực tiếp đến máy chủ. Khi triển khai sau proxy, đặt `TRUSTED_PROXY_CIDRS` bằng các CIDR cụ thể của proxy được phép ghi đè `X-Forwarded-For` và hạn chế truy cập trực tiếp vào cổng Node.js. Nếu không bật proxy tin cậy, máy chủ bỏ qua các header chuyển tiếp IP. Cấm IP sẽ chặn tất cả kết nối từ IP đó. Chủ sở hữu vẫn có thể xác minh lại qua Google để khôi phục quyền truy cập của riêng mình.

Khách có thể đọc chat. Gửi và báo cáo tin nhắn yêu cầu đăng nhập để hạn chế chat tiếp tục có hiệu lực sau khi đăng xuất. Người chơi có thể báo cáo tin nhắn trong vòng 30 phút tại phòng và kênh đã gửi. Bằng chứng chỉ lưu tin nhắn bị báo cáo và tối đa bốn tin nhắn gần đó về mỗi phía trong phạm vi năm phút. IP dùng để chọn lệnh cấm từ hồ sơ tài khoản được giữ tối đa 30 ngày. Nội dung và ảnh của báo cáo đã xử lý hoặc đã bỏ qua được xóa sau 90 ngày. Trạng thái hồ sơ và nhật ký hành động được giữ để tra cứu.

Máy chủ che từ cấm tiếng Việt và tiếng Anh trước khi phát tin nhắn. Có thể thêm từ hoặc cụm từ qua biến `CHAT_PROHIBITED_WORDS`, phân tách bằng dấu phẩy. Văn bản gốc chỉ được đưa vào hồ sơ kiểm duyệt khi có báo cáo.

Để bật đánh giá báo cáo bằng Gemini, thiết lập `GEMINI_MODERATION_ENABLED=1`, `GEMINI_API_KEY` và `GEMINI_MODERATION_MODEL` trên máy chủ. Trước khi bật, xác nhận khu vực, độ tuổi người dùng và điều khoản xử lý dữ liệu của dịch vụ phù hợp với chính sách của dự án. Chỉ các cụm từ đã được lọc ẩn danh và ngữ cảnh tối thiểu được gửi. Báo cáo nhạy cảm, ảnh và văn bản không thể lọc an toàn được chuyển sang duyệt thủ công. Quản trị viên quyết định mọi biện pháp xử lý. [Điều khoản Gemini API](https://ai.google.dev/gemini-api/terms)

## Điều khiển phát trong rạp

Quản trị viên quản lý cả ba phòng trong mục **Điều khiển phòng chiếu** của bảng quản trị. Chủ phòng có thể thêm nội dung vào hàng chờ và dùng các thao tác DVR được cấp quyền trên nguồn HLS đã xác nhận cửa sổ tua. Máy chủ có thể đọc danh sách phát HLS công khai. Trình phát của quản trị viên trong phòng cũng có thể xác nhận nguồn. Khách điều chỉnh âm lượng cá nhân.

Biến máy chủ `YOUTUBE_DATA_API_KEY` cho phép xác nhận loại và thời lượng video qua YouTube Data API. Máy chủ tự chuyển mục khi biết thời lượng đáng tin cậy. Quản trị viên có thể bỏ qua những nguồn thiếu thông tin thời lượng. Khả năng tua và điều khiển phụ thuộc vào API của từng nguồn, đặc biệt với iframe nhúng, YouTube Live và WHEP. Nguồn trực tiếp cần cho phép CORS để hiển thị trong cảnh 3D.

Nút **HD** lưu tùy chọn chất lượng video trên từng trình duyệt. Với HLS nhiều mức, **Ưu tiên độ nét** chọn độ phân giải cao nhất có thể phát. **Ưu tiên nhẹ** để Hls.js tự thích ứng với kết nối trong giới hạn mức phát nhẹ hơn. YouTube tự chọn chất lượng. Tệp video đơn mức, WebRTC và iframe nhúng dùng chất lượng do nguồn cung cấp. [Hls.js](https://github.com/video-dev/hls.js/blob/v1.5.20/docs/API.md#quality-switch-control-api) · [YouTube IFrame API](https://developers.google.com/youtube/iframe_api_revision_history)

## Kiểm thử

Chạy `npm test` để kiểm tra xác thực dữ liệu, di chuyển và chọn ghế, cùng các quy tắc phát trong rạp và kiểm duyệt. YouTube có thể từ chối nhúng video. Trình duyệt có thể yêu cầu người xem tương tác trước khi tự động phát âm thanh.

## Cấu trúc dự án

- `server.js` — Express và Socket.IO, quản lý vòng đời phòng, kiểm tra dữ liệu và lưu hồ sơ vào JSON.
- `google-auth.js` — Xử lý yêu cầu chuyển hướng về từ Google OAuth và quản lý phiên đăng nhập trên trang.
- `public/index.html` — Quảng trường, bảng chọn phòng, trình chỉnh sửa nhân vật, nút điều khiển trong rạp và sơ đồ ghế.
- `public/style.css` — Kiểu hiển thị thích ứng của ứng dụng và các bảng nổi.
- `public/js/app.js` — Giao diện, sự kiện Socket.IO, hồ sơ, trò chuyện, ghế và trình phát YouTube.
- `public/js/scene3d.js` — Quảng trường và rạp bằng Three.js, nhân vật, di chuyển và camera.
- `public/js/shared.js` — Các hàm dùng chung để kiểm tra dữ liệu, ánh xạ ghế và xử lý di chuyển.
- `START.bat` — Trình khởi chạy trên Windows.
- `docs/ANALYSIS.md` — Phân tích video tham khảo và phân loại tính năng trước và sau khi nâng cấp.
- `docs/ALGORITHMS.md` — Ghi chú về thuật toán và các giới hạn hiện tại.
