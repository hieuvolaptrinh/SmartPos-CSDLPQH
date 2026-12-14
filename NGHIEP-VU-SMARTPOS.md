# Cách hiểu nghiệp vụ SmartPOS nhiều chi nhánh

**Nghiệp vụ triển khai · 14/12/2026**

Tài liệu này mô tả cách mình hiểu SmartPOS dựa trên file *Đặc tả phân quyền SmartPOS nhiều chi nhánh* và bản web hiện tại. Những mục đánh dấu **Đề xuất** hoặc **Cần chốt** là phần mình diễn giải để bạn xác nhận trước khi sửa. Tài liệu mô tả nghiệp vụ mong muốn. Phần cuối ghi các điểm bản hiện tại đang lệch.

## 1. Mô hình nhiều chi nhánh

SmartPOS dùng chung một danh mục hàng hóa cho toàn chuỗi. Mỗi sản phẩm có một SKU duy nhất và thuộc đúng một danh mục. Ví dụ, cùng một SKU Coca-Cola có thể còn 20 lon, bán 12.000đ ở chi nhánh A và còn 5 lon, bán 14.000đ ở chi nhánh B.

| Dữ liệu | Phạm vi |
| --- | --- |
| Danh mục và sản phẩm | Toàn chuỗi. Admin quản lý tên, SKU, mã vạch, đơn vị và trạng thái. |
| Mặt hàng tại chi nhánh | Mỗi cặp chi nhánh và sản phẩm có một bản ghi tồn, giá bán và giá vốn. |
| Giao dịch | Phiếu nhập, hóa đơn, trả hàng, điều chỉnh kho và lịch sử đổi giá đều thuộc chi nhánh phát sinh. |
| Tài khoản | Admin quản lý toàn chuỗi và không gắn chi nhánh. Mỗi Manager hoặc Staff thuộc một chi nhánh. |

Sản phẩm mới do Admin tạo xuất hiện ở mọi chi nhánh với tồn bằng 0 và giá bán chưa được đặt. Khi mở chi nhánh mới, màn hình tồn kho cũng hiển thị các SKU dùng chung với cùng mặc định. Hệ thống tạo dòng tồn cho SKU khi chi nhánh nhập hàng hoặc đặt giá lần đầu.

## 2. Ai được làm gì

| Nghiệp vụ | Admin | Manager | Staff |
| --- | --- | --- | --- |
| Tạo, sửa, ẩn danh mục và quản lý sản phẩm chung | Có | Xem | Xem |
| Tạo, sửa, khóa tài khoản Manager | Có | — | — |
| Tạo, sửa, khóa tài khoản Staff | Mọi chi nhánh | Chi nhánh mình | — |
| Xem tồn kho, giá vốn, lịch sử giá và báo cáo quản lý | Mọi chi nhánh | Chi nhánh mình | — |
| Tạo và xác nhận phiếu nhập, kiểm kho, điều chỉnh tồn, đặt giá bán | — | Chi nhánh mình | — |
| Lập hóa đơn bán tại quầy | — | Chi nhánh mình | Chi nhánh mình |

Khi Manager tạo tài khoản, hệ thống gán vai trò Staff và chi nhánh của Manager. Khi nhân viên nghỉ việc, khóa tài khoản để giữ liên kết với hóa đơn và các thao tác đã thực hiện.

Backend xác định phạm vi Manager và Staff từ tài khoản đăng nhập. Quy tắc áp dụng cho danh sách, chi tiết, tìm kiếm, báo cáo, xuất Excel và thao tác ghi, kể cả khi mở trực tiếp một bản ghi. Với Admin, bộ lọc chi nhánh dùng để xem số liệu hoặc chọn nơi gán tài khoản.

## 3. Các mục quản lý của Admin

| Mục | Nội dung và thao tác |
| --- | --- |
| **Quản lý sản phẩm** | Danh sách SKU dùng chung, gồm tên, mã, danh mục, đơn vị và trạng thái. Admin tạo, sửa, ngừng kinh doanh và nhập sản phẩm từ Excel. Có thể mở trang **Danh mục sản phẩm** để tạo, sửa hoặc ẩn danh mục. |
| **Tồn kho chi nhánh** | Chọn chi nhánh để xem tồn hiện tại, giá bán, giá nhập gần nhất, giá vốn bình quân và lịch sử kho/giá. Ở chế độ **Tất cả chi nhánh**, hiển thị tổng tồn theo SKU. Giá bán xuất hiện khi chọn một chi nhánh cụ thể. |
| **Nhập hàng** | Admin tra cứu phiếu và số liệu nhập theo chi nhánh. Manager lập và xác nhận phiếu cho chi nhánh mình. |

Ví dụ, cùng SKU `SP001`, Admin chọn A thì thấy tồn 20 và giá bán 12.000đ. Chọn B thì thấy tồn 5 và giá bán 13.000đ. Manager của mỗi chi nhánh cập nhật giá và kiểm kho ở phạm vi chi nhánh mình.

## 4. Luồng vận hành

### Danh mục và sản phẩm

- Admin tạo và sửa danh mục, sản phẩm. Danh mục đang có sản phẩm thì dùng trạng thái ẩn. Sản phẩm đã có giao dịch thì dùng trạng thái ngừng kinh doanh và giữ lịch sử.
- Admin dùng **Nhập sản phẩm từ Excel** tại trang **Quản lý sản phẩm**. Bản xem trước liệt kê sản phẩm và danh mục sẽ tạo. Danh mục còn thiếu có thể tạo cùng sản phẩm. Các cột số lượng, giá nhập và giá bán của file cũ được báo là bỏ qua trong luồng này. Mặt hàng mới xuất hiện ở các chi nhánh với tồn 0 và giá bán chưa đặt.

### Nhập hàng, kiểm kho và điều chỉnh

- Manager lập phiếu cho chi nhánh mình. Mỗi dòng ghi sản phẩm, số lượng và đơn giá nhập thực tế. Phiếu đang chờ xác nhận chưa làm tăng tồn.
- Manager có thể tạo phiếu bằng Excel ở trang **Nhập hàng**. File dùng SKU đã có, kể cả SKU đang tồn 0. Hệ thống báo theo dòng nếu mã thiếu, sai hoặc chưa tồn tại. Sau khi xem trước, Manager bấm **Nhập kho** để hoàn tất phiếu và tăng tồn ngay. Theo mặc định, hệ thống áp dụng giá bán trong tệp cho chi nhánh và ghi lịch sử đổi giá. Manager có thể bỏ chọn trong popup để chỉ cập nhật tồn kho. Ô giá bán để trống thì giữ giá hiện tại.
- Khi xác nhận, tồn tăng, giá vốn bình quân được tính lại theo từng mặt hàng và hệ thống ghi sổ kho. Giá vốn bình quân mới bằng `(tồn cũ × giá vốn cũ + số lượng nhập × giá nhập) / (tồn cũ + số lượng nhập)`.
- Phiếu đã hoàn tất được giữ làm chứng từ gốc. Nếu nhập sai, Manager lập phiếu điều chỉnh tham chiếu phiếu gốc. **Đề xuất** lưu lý do, chênh lệch số lượng, người thực hiện và thời điểm cho mỗi lần kiểm kho hoặc điều chỉnh.
- Nhập, bán, trả hàng và kiểm kho đều có biến động tương ứng trong sổ kho. Xác nhận lặp lại cùng một giao dịch chỉ được làm thay đổi tồn một lần.

### Giá bán và POS

- Manager đặt giá bán riêng cho từng SKU của chi nhánh mình. Giá thấp hơn giá vốn thì hệ thống cảnh báo và vẫn cho lưu. Lịch sử giữ giá cũ, giá mới, thời điểm và người đổi.
- POS chỉ bán mặt hàng đang kinh doanh, đã có giá bán của chi nhánh và đủ tồn cho số lượng yêu cầu. Backend kiểm tra lại tồn và lấy giá hiện hành lúc lập đơn. Hóa đơn giữ giá bán và giá vốn đã chốt để lần đổi giá tiếp theo không làm thay đổi giao dịch cũ.
- Màn hình POS của Staff hiện giá bán của chi nhánh và cho biết số lượng yêu cầu có đủ hàng hay không. Trang danh mục chỉ hiện thông tin sản phẩm chung. Giá vốn, giá nhập, số lượng tồn và báo cáo dành cho Admin và Manager.
- **Đề xuất về giao dịch:** Tiền mặt hoàn tất khi thu tiền. Với chuyển khoản, giao dịch đang chờ xác nhận chưa ghi nhận doanh thu. Khi thanh toán được xác nhận, hoàn tất hóa đơn và ghi giảm tồn một lần.

### Trả hàng và báo cáo

- **Đề xuất** Manager xử lý trả hàng ở chi nhánh phát sinh hóa đơn. Cho phép trả một phần hoặc toàn bộ trong giới hạn số lượng còn được trả. Ghi lý do, người xử lý và khoản hoàn theo giá bán của hóa đơn gốc. Hàng được nhận lại vào tồn có biến động trả hàng tương ứng.
- **Đề xuất** báo cáo dùng giá bán và giá vốn đã ghi trên giao dịch, có tính phần trả hàng. Admin xem toàn chuỗi hoặc lọc từng chi nhánh. Manager chỉ xem số liệu chi nhánh mình.

## 5. Các lựa chọn khi triển khai

1. **Giá vốn khi bán.** Đặc tả quy định cách tính giá vốn bình quân khi nhập. Repo hiện mô tả và dùng [FIFO để tính giá vốn hóa đơn](BE/FIFO.md). Bản triển khai dùng giá vốn bình quân đã có tại lúc bán và vẫn giữ lô FIFO để truy vết. Với tồn cũ chưa xác định được bình quân, giữ cách tính theo lô hiện có nếu dữ liệu cho phép. Với 10 món giá 10.000đ và 10 món giá 20.000đ, bán 12 món sẽ có giá vốn 180.000đ theo bình quân hoặc 140.000đ theo FIFO. Quyết định này ảnh hưởng trực tiếp đến lãi gộp. Dữ liệu hóa đơn lịch sử nên giữ giá vốn đã ghi.
2. **Phạm vi hóa đơn của Staff.** Staff được xem lại hóa đơn do mình lập để tra cứu và in lại, hay được xem mọi hóa đơn của chi nhánh? Bản triển khai cho Staff xem và in lại hóa đơn do mình lập.
3. **Quyền xử lý ngoại lệ.** Đặc tả chưa nói rõ ai được hủy giao dịch, xử lý trả hàng hoặc mở/ngừng hoạt động chi nhánh. Mình hiểu Manager xử lý ngoại lệ giao dịch tại chi nhánh mình, Admin quản lý trạng thái chi nhánh. Với hóa đơn đã hoàn tất, mình đề xuất ghi giao dịch hoàn/điều chỉnh có tham chiếu để giữ chứng từ gốc.
4. **Ẩn danh mục.** Cần chốt ẩn danh mục chỉ làm nhóm đó biến mất khỏi danh sách chọn, hay đồng thời khóa bán các sản phẩm trong nhóm. Mình hiểu quyền bán vẫn do trạng thái sản phẩm và điều kiện tại chi nhánh quyết định.

## 6. Các điểm phát hiện trước khi triển khai

- Admin vẫn có quyền thao tác ở một số luồng nhập, bán, điều chỉnh tồn và đổi giá. Staff vẫn thấy tồn và giá bán ở trang quản lý sản phẩm.
- Luồng nhập Excel hiện có thể tạo danh mục, tạo sản phẩm và cập nhật ảnh. Một số API thống kê còn phụ thuộc vào bộ lọc chi nhánh trong query, nên Manager có thể nhận số liệu toàn chuỗi.
- Bản hiện tại có cả bình quân khi nhập và FIFO khi tính giá vốn bán. Phiếu nhập hoàn tất vẫn có thể hủy trực tiếp. Tài khoản chưa có một số loại lịch sử vẫn có thể bị xóa cứng.

**Kịch bản nghiệm thu đề xuất:** Dùng cùng một SKU ở hai chi nhánh với giá và tồn khác nhau. Manager A nhập và đặt giá tại A. Staff A bán một đơn tại A, sau đó Manager A xử lý trả một phần. Kiểm tra hóa đơn còn giữ giá gốc sau khi đổi giá, sổ kho khớp số lượng xuất/nhập lại, số liệu chi nhánh B giữ nguyên và báo cáo của Admin khớp tổng hai chi nhánh. Chạy thêm các thao tác theo ma trận quyền để kiểm tra cùng một quy tắc ở giao diện và backend.
