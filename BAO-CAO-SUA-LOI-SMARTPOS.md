# Báo cáo sửa lỗi SmartPOS nhiều chi nhánh

Tài liệu ghi lại các lỗi phát hiện trong đợt rà soát, cách đã sửa và kết quả đã kiểm chứng trên môi trường demo. Các thay đổi hiện có trong workspace. Bản online chưa được triển khai trong đợt này. Xem thêm [nghiệp vụ SmartPOS](NGHIEP-VU-SMARTPOS.md).

## Phân quyền và dữ liệu theo chi nhánh

### Phạm vi thống kê của Manager

**Trước sửa**

Một số thống kê kho, phiếu nhập và hóa đơn có thể trả số liệu toàn chuỗi cho Manager. Backend ghi phạm vi chi nhánh vào `req.query`, nhưng Express 5 tạo lại đối tượng query khi đọc.

**Sau sửa**

Các controller liên quan lấy chi nhánh trực tiếp từ tài khoản đăng nhập. Admin vẫn chọn được phạm vi báo cáo theo chi nhánh.

[Middleware chi nhánh](BE/src/middlewares/branchMiddleware.js) · [Controller kho](BE/src/controllers/branchProductController.js) · [Controller phiếu nhập](BE/src/controllers/importReceiptController.js)

### Quyền vận hành của Admin

**Trước sửa**

Admin vẫn có thể mở màn hình bán hàng, tạo phiếu nhập hoặc thao tác giá và tồn.

**Sau sửa**

Giới hạn quyền trên cả route và giao diện. Admin quản lý danh mục, sản phẩm, tài khoản và xem số liệu. Manager nhập hàng, đổi giá và điều chỉnh tồn tại chi nhánh mình. Manager và Staff được bán tại quầy.

[Route tồn kho](BE/src/routes/v1/stockRouter.js) · [Route phiếu nhập](BE/src/routes/v1/importReceiptRouter.js) · [Route hóa đơn](BE/src/routes/v1/receiptRouter.js)

### Dữ liệu tồn kho hiển thị cho Staff

**Trước sửa**

Staff thấy tồn chi tiết và giá trên trang quản lý sản phẩm. POS cũng hiện số tồn chính xác.

**Sau sửa**

Trang sản phẩm của Staff hiển thị thông tin danh mục chung. Khi bán tại quầy, Staff thấy giá bán và trạng thái còn/hết hàng. Khi tăng số lượng, POS hỏi backend xem có đủ hàng cho số lượng yêu cầu. API trả trạng thái khả dụng cho Staff và backend kiểm tra lại khi chốt đơn.

[Dữ liệu sản phẩm](BE/src/controllers/productController.js) · [Giỏ hàng POS](FE/hooks/useCart.ts)

### Quyền xem hóa đơn và khóa tài khoản

**Trước sửa**

Danh sách hóa đơn của Staff chưa giới hạn theo người lập. Hệ thống còn cho xóa cứng một số tài khoản nhân viên.

**Sau sửa**

Staff tra cứu và in lại hóa đơn do mình lập. Phản hồi hóa đơn dành cho Staff ẩn giá vốn và phân bổ lô. Quản trị tài khoản dùng khóa/mở khóa, và phiên đang đăng nhập mất quyền truy cập sau khi tài khoản bị khóa.

[Controller hóa đơn](BE/src/controllers/receiptController.js) · [Route tài khoản](BE/src/routes/v1/userRouter.js)

## Sản phẩm, Excel và giá bán

### Menu Quản lý sản phẩm và Tồn kho chi nhánh

**Trước sửa**

Quản lý sản phẩm chung và xem tồn theo chi nhánh nằm chung màn hình. Sau khi tách, mục **Tồn kho chi nhánh** bị bộ lọc menu bỏ sót.

**Sau sửa**

Tách thành **Quản lý sản phẩm** và **Tồn kho chi nhánh**. Thêm mục tồn kho vào nhóm **Sản phẩm & Kho** dành cho Admin và Manager.

[Menu](FE/components/ui/nav-main.tsx) · [Trang sản phẩm](FE/app/trang-quan-ly/san-pham/page.tsx) · [Trang tồn kho](FE/app/trang-quan-ly/ton-kho/page.tsx)

### Nhập danh mục và phiếu nhập từ Excel

**Trước sửa**

Manager nhập Excel có thể tự tạo hoặc sửa danh mục chung. Luồng Excel cũ xác nhận nhập kho ngay.

**Sau sửa**

Admin nhập Excel tại **Quản lý sản phẩm** để tạo sản phẩm và danh mục còn thiếu. Các cột giá và số lượng được bỏ qua. Excel của Manager tra SKU đã có, báo lỗi theo dòng và tạo phiếu chờ xác nhận. Manager có thể chọn áp dụng giá bán trong file cho chi nhánh khi xác nhận.

[Excel danh mục](BE/src/services/importService.js) · [Excel phiếu nhập](BE/src/services/importReceiptService.js)

### Hiển thị SKU ở chi nhánh mới

**Trước sửa**

Chi nhánh mới chưa có dòng tồn nên không hiển thị các SKU đã tồn tại trong danh mục chung.

**Sau sửa**

Trang tồn ghép danh mục chung với dữ liệu chi nhánh. SKU chưa có dòng tồn vẫn hiện với tồn `0` và giá bán chưa đặt. Nhập hàng hoặc đặt giá lần đầu có thể tạo dòng tồn cho SKU.

[Truy vấn tồn theo chi nhánh](BE/src/models/branchProductModel.js)

### Trùng ID dòng tồn giữa các chi nhánh

**Trước sửa**

Các dòng tồn của cùng một SKU từng có thể trùng ID nội bộ. Manager có thể bị báo sai quyền khi đổi giá của chính chi nhánh mình.

**Sau sửa**

Tạo ID riêng khi đồng bộ sản phẩm mới. Tra và ghi dòng tồn theo cả chi nhánh lẫn ID để dữ liệu cũ có ID trùng vẫn hoạt động.

[Cập nhật giá theo chi nhánh](BE/src/services/branchProductService.js) · [Test chống tái phát](BE/test/fifoInventory.test.js)

### Thao tác đặt và đổi giá bán

**Trước sửa**

Manager khó tìm chỗ sửa giá. Nút cũ chỉ là biểu tượng ở cuối dòng, và bước nhảy của ô nhập giá có thể chặn mức giá hợp lệ như 12.000đ.

**Sau sửa**

Thêm đường dẫn từ trang **Sản phẩm** và nút **Đặt giá** hoặc **Đổi giá** ngay cạnh giá hiện tại trong bảng tồn kho. Cho phép đặt giá khi tồn bằng 0, kể cả SKU chưa có dòng tồn. Sửa ràng buộc của ô nhập giá và giữ lịch sử đổi giá.

[Trang tồn kho](FE/app/trang-quan-ly/ton-kho/page.tsx) · [Hộp thoại giá bán](FE/components/stock/sale-price-dialog.tsx)

### Cột giá trong file xuất tồn kho

**Trước sửa**

Excel tổng chuỗi ghi `Giá bán = 0` dù một SKU có thể có nhiều mức giá.

**Sau sửa**

Bỏ cột giá bán và giá nhập gần nhất khỏi file tổng chuỗi. File từng chi nhánh giữ giá riêng, thêm giá vốn bình quân và để trống giá bán chưa đặt.

[Xuất Excel](BE/src/services/exportService.js)

## Chứng từ, giá vốn và giao diện

### Xử lý phiếu nhập và hóa đơn đã hoàn tất

**Trước sửa**

Phiếu nhập hoàn tất vẫn có thể hủy trực tiếp.

**Sau sửa**

Giữ phiếu hoàn tất để tra cứu. Nếu có sai lệch, Manager lập điều chỉnh tồn và có thể ghi mã phiếu gốc. Hóa đơn đã hoàn tất được xử lý qua luồng trả hàng.

[Phiếu nhập](BE/src/services/importReceiptService.js) · [Điều chỉnh tồn](BE/src/services/branchProductService.js) · [Hóa đơn](BE/src/services/receiptService.js)

### Cách chốt giá vốn trên hóa đơn

**Trước sửa**

Giá vốn bình quân khi nhập và giá vốn FIFO trên hóa đơn có thể cho hai kết quả khác nhau.

**Sau sửa**

Hóa đơn mới chốt giá vốn bình quân khi có đủ dữ liệu. Hệ thống vẫn theo dõi lô FIFO để xuất và hoàn hàng. Trả hàng dùng giá vốn đã chốt trên đơn gốc. Giá vốn trên hóa đơn cũ được giữ nguyên.

[Quy tắc giá vốn và FIFO](BE/FIFO.md)

### Lỗi hiển thị mã vạch CODE128

**Trước sửa**

Một số mã SKU làm thư viện CODE128 báo `RangeError` ở trang tồn kho hoặc chi tiết phiếu nhập.

**Sau sửa**

Chỉ tạo ảnh mã vạch cho ký tự phù hợp. SKU ngoài phạm vi hiển thị nguyên văn, mã trống hiển thị `—`.

[Component mã vạch](FE/components/common/product-barcode.tsx)

### Trang chủ trên mobile và chuyển hướng Staff

**Trước sửa**

Trang chủ tràn ngang ở chiều rộng 390 px. Một số trang gọi API trước khi chuyển Staff về POS.

**Sau sửa**

Thu gọn khoảng cách ở header trên màn hình nhỏ. Kiểm tra vai trò trước khi tải các màn hình và dữ liệu bị giới hạn.

[Header trang chủ](FE/components/landing/header.tsx) · [Dashboard](FE/app/trang-quan-ly/page.tsx)

## Kết quả kiểm chứng

- Backend qua **32/32 test**. TypeScript và build production đạt trong lượt kiểm tra gần nhất.
- Lượt rà hệ thống trên Chrome bao phủ **43 lượt mở trang** với Admin, hai Manager ở hai chi nhánh, Staff và khách chưa đăng nhập. Sau đó chạy lại ca mới cho nút giá bán và POS của Staff.
- Cùng một SKU bán 12.000đ và 15.000đ ở hai chi nhánh. Báo cáo doanh thu, lãi gộp và phần trả hàng khớp với dữ liệu giao dịch demo. Ca giá vốn bán 12 món ghi 180.000đ, trả 2 món ghi 30.000đ giá vốn hoàn.
- Manager của chi nhánh mới đặt được giá 12.000đ cho SKU tồn 0. Sau khi nhập 2 món, Staff bị chặn chọn 3 món và bán được 2 món với tổng 24.000đ. File Excel từng chi nhánh và file tổng chuỗi đã được mở và kiểm tra dữ liệu.

## Phần còn cần xác nhận

- **PayOS/VietQR và máy in thật.** Backend đã có kiểm thử giả lập thanh toán chuyển khoản. Chưa chạy thanh toán thật hoặc thử thiết bị in thật.
- **Ghi sổ kho trên MongoDB standalone.** Một số luồng có xử lý hoàn tác khi lỗi ghi. Nếu tiến trình dừng giữa các lần ghi chứng từ, tồn và sổ kho, dữ liệu vẫn có thể cần đối soát.
- **Lint frontend.** Lượt lint toàn frontend gần nhất ghi nhận 87 lỗi và 59 cảnh báo. Con số này được ghi ở lượt rà hệ thống, trước đợt chỉnh màn hình đặt giá và POS sau cùng.
