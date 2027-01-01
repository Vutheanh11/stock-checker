# Stock Check

Trang tra cứu stock theo size theo tên hoặc link sản phẩm của Gymshark, YoungLA, Breathe Divinity và Darc Sport. Chọn thương hiệu, khu vực, tên sản phẩm rồi lọc các kết quả đã tải theo size hoặc tình trạng còn hàng.

GitHub Pages phục vụ giao diện từ nhánh `main`. Cloudflare Worker đọc catalog qua `/v1/stock`. Trình duyệt đọc thêm số lượng công khai trên trang sản phẩm rồi đối chiếu theo mã size. Bảng hiển thị số lượng cạnh tình trạng hàng. Dấu `+` biểu thị mức tối thiểu, còn `—` là chưa có số xác nhận.

Với Darc Sport, bấm **Thêm** ở các size còn hàng, mở danh sách size đã chọn để chỉnh số mua rồi bấm **Guest Checkout**. Shopify tạo một giỏ khách riêng và xác nhận từng size cùng số lượng trước khi trang mở checkout Darc Sport.

Nếu có extension Quick Checkout 1.21.3 trở lên, nút **Thiết lập tự điền** mở phần lưu delivery, thẻ và coupon. Extension điền thông tin trên checkout Darc Sport. Stock Check chỉ gửi mã size và số lượng qua extension.
