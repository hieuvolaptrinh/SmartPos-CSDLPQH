# Theo dõi lô FIFO và chốt giá vốn bình quân

Xuất và hoàn kho vẫn theo lô FIFO. Hóa đơn mới chốt giá vốn bình quân khi mặt hàng đã có giá vốn bình quân xác định. Dữ liệu cũ thiếu bình quân dùng giá của lô đã xuất nếu xác định được. Hóa đơn đã chốt giữ giá vốn lịch sử.

Mỗi lần hoàn tất phiếu nhập tạo một lô cho mỗi dòng hàng. Với Excel, thao tác **Nhập kho** trong popup xem trước hoàn tất phiếu ngay.
Mỗi lô
gồm `lotId`, `importReceiptId`, `receivedAt`, `quantity`, `remainingQuantity`
và `importPrice`. Giá của lô đã nhập không thay đổi khi nhập lô mới.
FIFO sử dụng thời điểm nhập kho thực tế (`completedAt`), không dùng ngày tạo
phiếu đang chờ xác nhận. Các lô cùng thời điểm giữ thứ tự dòng trong phiếu.

Ví dụ: nhập 10 món giá 10.000đ, sau đó nhập 10 món giá 20.000đ:

- Tổng chi phí nhập: 300.000đ, cộng từ các phiếu đã hoàn tất và không lỗi.
- Bán 12 món: xuất 10 món từ lô đầu và 2 món từ lô sau, giá vốn theo lô 140.000đ. Hóa đơn mới chốt 180.000đ nếu giá bình quân tại lúc bán là 15.000đ/món.
- Còn 8 món của lô sau, giá trị tồn 160.000đ.
- `lastImportPrice` vẫn là 20.000đ, chỉ là giá tham khảo lần nhập gần nhất.

## Dữ liệu API

API danh sách tồn kho, tra mã vạch và chi tiết sản phẩm theo chi nhánh trả thêm:

- `stockLots`: các lô và số lượng còn lại (bao gồm lô đã hết để hoàn hàng).
- `inventoryValue`: tổng `remainingQuantity × importPrice`, hoặc `null` khi
  còn hàng chưa xác định giá vốn. Tồn bằng 0 có giá trị bằng 0.
- `costingMethod`: `FIFO`.

API tồn kho tổng hợp tất cả chi nhánh trả `inventoryValue` bằng tổng giá trị
các chi nhánh; nếu một chi nhánh còn hàng chưa biết giá vốn thì trả `null`.

Mỗi dòng hóa đơn bán đã hoàn tất lưu `stockAllocations` (lô, số lượng, giá
vốn) và `costOfGoodsSold`. Hóa đơn lưu `totalCostOfGoodsSold`. Đây là dữ liệu
backend; giao diện hiện có chưa hiển thị các trường mới.

Thanh toán tiền mặt và chuyển khoản đã xác nhận đều phân bổ lô FIFO. Trả hàng liên kết hóa đơn gốc, hoàn về lô đã xuất và dùng giá vốn đã chốt. Hóa đơn đã hoàn tất được giữ làm chứng từ gốc.

## Phiếu nhập và điều chỉnh kho

Chỉ phiếu `pending` và không lỗi được xác nhận. Phiếu `processing` khóa các
yêu cầu xác nhận/hủy đồng thời. Phiếu hoàn tất được giữ làm chứng từ gốc. Manager lập điều chỉnh kho để ghi nhận sai lệch và có thể nhập mã phiếu gốc làm tham chiếu.

Điều chỉnh giảm tồn trừ FIFO; điều chỉnh tăng tồn tạo lô điều chỉnh riêng,
dùng giá cung cấp trong yêu cầu hoặc để giá vốn chưa xác định. Chỉnh
`lastImportPrice` không sửa giá các lô cũ.

Excel bắt buộc có `Giá vốn` và số lượng nguyên dương. Giá vốn bằng 0 được
chấp nhận khi ghi rõ 0. Dòng thiếu giá bị báo lỗi/bỏ qua theo cơ chế cảnh báo
hiện có; không còn tự hiểu giá trống là 0.

## Tồn kho trước khi áp dụng FIFO

Không tự suy ra giá/lô lịch sử từ `lastImportPrice`: dữ liệu cũ không đủ xác
định các lô đã xuất. Khi kho cũ được sử dụng lần đầu, số lượng hiện có trở
thành lô đầu kỳ với giá vốn `null`, đứng trước các lần nhập mới. Hóa đơn cũ
chưa có phân bổ khi hoàn hàng cũng tạo lô chưa biết giá vốn. Phiếu nhập cũ
chưa có liên kết lô cần được đối soát trước khi hủy. Không thay đổi tự động
dữ liệu hay tổng tiền các phiếu lịch sử. Kho âm cần điều chỉnh về số lượng
thực tế trước khi sử dụng FIFO.

Đối soát phần tồn chưa biết giá bằng `PUT /v1/stock/:id`, sử dụng ID dòng tồn
kho (`_id` trong danh sách tồn, không phải ID sản phẩm). Quyền truy cập chi
nhánh và vai trò giữ theo API cập nhật kho hiện tại:

```json
{
  "openingLots": [
    { "quantity": 10, "importPrice": 10000, "receivedAt": "2026-10-01T00:00:00+07:00" },
    { "quantity": 10, "importPrice": 20000, "receivedAt": "2026-10-11T00:00:00+07:00" }
  ]
}
```

Tổng số lượng phải bằng số tồn chưa biết giá vốn. API chỉ đối soát phần tồn
chưa biết giá, không sửa giá lô nhập hay giá vốn hóa đơn trước đó. Không gửi
`stock` và `openingLots` cùng một yêu cầu. Nếu hóa đơn cũ sau đó được hoàn,
phần hoàn chưa biết lô cần đối soát riêng.

## Kiểm chứng và giới hạn vận hành

Chạy `npm test` trong `BE/`. Kiểm thử dùng Node test runner, Mongoose và bộ
lưu trữ giả lập để kiểm tra phép tính, phân bổ, hoàn tác và tranh chấp;
không kết nối cơ sở dữ liệu của người dùng hay gọi PayOS.

Cập nhật tồn/lô cho toàn bộ dòng trong một yêu cầu là một phép ghi MongoDB
có điều kiện theo ảnh chụp dữ liệu. Khi tranh chấp, backend đọc lại và thử
lại tối đa 10 lần. Cách này chạy được trên MongoDB standalone.

Phiếu và kho vẫn thuộc hai document khác nhau: các lỗi ghi thông thường có
hoàn tác bù, nhưng tiến trình bị dừng đột ngột giữa hai bước vẫn cần đối soát.
Phiếu bị kẹt ở `processing` cần kiểm tra liên kết lô trước khi xử lý lại.
Lô đang được lưu nhúng trong document chi nhánh; cần theo dõi kích thước
document MongoDB khi lịch sử nhập hàng tăng lớn.
