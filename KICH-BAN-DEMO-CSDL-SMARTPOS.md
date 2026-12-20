# SmartPOS · Kịch bản bảo vệ CSDL trong 5 phút

**Câu mở đầu**

> Thưa thầy, em sẽ theo dõi một mã hàng tại chi nhánh Hải Châu từ lúc đặt hàng đến lúc bán. Trước mỗi thao tác em sẽ dự đoán tồn kho, sau đó mở MongoDB để kiểm chứng và chỉ ra chứng từ nào làm thay đổi số lượng.

## Chuẩn bị trước khi chiếu

- Mở **MongoDB Compass** bên phải và SmartPOS bên trái. Chọn đúng database thử nghiệm mà backend đang dùng theo `DATABASE_NAME`. Mở sẵn các tab `products`, `branchproducts`, `importreceipts`, `receipts`, `stockmovements`. Nếu chưa có sổ kho, làm mới danh sách collection sau lần nhận hàng.
- Dùng **Admin** ở cửa sổ thường để xem kho, nhập hàng và xem báo cáo. Đăng nhập **Staff Hải Châu** ở cửa sổ riêng tư để bán. Nếu có **Manager Hải Châu**, dùng một tài khoản này cho cả luồng. Bản JSON nộp bài chỉ có Admin và Staff.
- Mở sẵn [sơ đồ dữ liệu](diagram/Hinh_2_6_Mo_hinh_du_lieu_MongoDB.drawio) trong draw.io nếu thầy hỏi quan hệ. Ẩn chuỗi kết nối, tệp cấu hình, dữ liệu đăng nhập và khóa payOS. Chỉ chiếu các trường cần thiết.
- Tìm mã vạch **6953440597149**, sản phẩm **Cốc TT có quai delizb -21B**. Trong bản JSON mẫu, Hải Châu còn 1 cái giá nhập 52.000 đ, giá bán 69.000 đ. Ghi lại doanh thu **Hôm nay** của Hải Châu trước khi bán. Nếu đã chạy thử, kiểm tra lại số đầu kỳ vì mỗi lần demo sẽ thay đổi dữ liệu.

## Thao tác và lời nói

| Thời gian | Mở và làm gì | Nói với thầy |
|---|---|---|
| 0:00–0:45 | Compass → `products` rồi `branchproducts`. Trỏ vào cùng một ID sản phẩm và trường `stock`. | “Danh mục sản phẩm dùng chung. Mỗi chi nhánh có một document kho. Mảng `products` lưu số lượng, giá bán và các lô của chi nhánh đó. Cốc này ở Hải Châu đang còn 1 cái.” |
| 0:45–1:30 | Admin → **Quản lý nhập hàng → Tạo phiếu nhập**. Chọn Hải Châu, nhập nhà cung cấp, ngày giao và 3 cốc giá 56.000 đ/cái. Lưu, lấy mã phiếu và tra `importreceipts`. | “Phiếu đang `pending`. Em mới đặt 3 cái, hàng chưa được nhận nên kho vẫn là 1.” |
| 1:30–2:15 | Chọn **Nhập đợt → Nhận đợt này** bằng 3 → **Lưu đợt nhập**. Làm mới phiếu và kho trong Compass. Mở `receivingBatches`, `stockLots`. | “Phiếu đã nhận đủ nên chuyển sang `completed`. Đợt giao có mã riêng. Kho có 1 cái từ lô cũ và 3 cái lô mới, tổng là 4.” |
| 2:15–3:15 | Staff Hải Châu → **Quản lý hóa đơn → Tạo hóa đơn**. Tìm mã vạch, chọn 2 cái, **Tiền mặt**, khách đưa 138.000 đ → **Thanh toán**. Ghi lại mã hóa đơn. | “Giá bán lấy theo chi nhánh. Bán 2 cái giá 69.000 đồng, em dự đoán hóa đơn 138.000 đồng và kho còn 2.” |
| 3:15–4:15 | Compass → `receipts` tra đúng mã vừa tạo. Mở `listProduct[0].stockAllocations`. Làm mới `branchproducts` và `stockmovements`. | “Hóa đơn đã hoàn tất. Hai dòng phân bổ cho thấy hệ thống lấy 1 cái lô cũ trước, rồi 1 cái lô mới. Sổ kho có dòng nhập cộng 3, dòng bán trừ 2. Tồn cuối bằng 1 cộng 3 trừ 2, đúng bằng 2.” |
| 4:15–5:00 | Admin → **Trang quản lý → Hải Châu → Hôm nay**. Làm mới, so với trước bán. | “Giao dịch đóng góp 138.000 đồng doanh thu, 110.000 đồng giá vốn và 28.000 đồng lãi gộp. Từ màn hình báo cáo, em có thể truy ngược về hóa đơn, lô hàng và đợt nhập.” |

**Nếu chỉ có 2 phút**, chuẩn bị sẵn phiếu đã nhận và bắt đầu khi kho còn 4. Bán 2 cái rồi cho thầy xem hóa đơn, dòng xuất kho và tồn còn 2. So sánh số tăng trên báo cáo khi không có giao dịch khác cùng lúc.

**Nếu còn 30 giây**, khi kho còn 2, thử thêm 3 cái vào một giỏ mới để minh họa kiểm tra tồn. Dừng ở cảnh báo và làm mới Compass. “Hệ thống đã chặn số lượng vượt tồn. Kho vẫn còn 2 và sổ kho không phát sinh thêm dòng bán.” Nếu giao diện tự giới hạn số lượng, chỉ ra giới hạn đó và bỏ giỏ thử.

## Bộ lọc MongoDB Compass

Ở tab **Documents**, dán từng dòng vào ô tương ứng rồi bấm **Find**. Sau thao tác trên web, bấm **Find** lại. Các ObjectId dưới đây thuộc bộ dữ liệu nộp bài. Nếu dữ liệu khác, thay ID bằng giá trị trong database demo. Dùng đúng kiểu ObjectId.

**1. Danh mục** · `products` · Filter

```js
{ barcode: "6953440597149" }
```

**2. Kho Hải Châu** · `branchproducts` · Filter

```js
{ branchId: ObjectId("6ae5b319ef12d90d20801189"), "products.productId": ObjectId("6ae5ba038379ee8e5047de8c") }
```

Trong **Options → Project**, chỉ lấy dòng khớp mã hàng. Để so sánh giữa các chi nhánh, bỏ điều kiện `branchId` ở Filter và giữ điều kiện `products.productId`.

```js
{ _id: 0, branchId: 1, "products.$": 1 }
```

**3. Phiếu nhập** · `importreceipts` · Filter. Thay chuỗi bằng mã vừa tạo.

```js
{ code: "MA_PHIEU_NHAP" }
```

**4. Hóa đơn** · `receipts` · Filter. Thay chuỗi bằng mã vừa bán.

```js
{ code: "MA_HOA_DON" }
```

Trong **Options → Project**, giới hạn trường trình chiếu.

```js
{ _id: 0, code: 1, status: 1, branchId: 1, listProduct: 1, totalAmount: 1, totalCostOfGoodsSold: 1, paymentMethod: 1, "paymentInfo.status": 1 }
```

**5. Sổ kho** · `stockmovements` · Filter. Dùng `batchCode` lấy trong `receivingBatches` và mã hóa đơn thực tế. Dòng nhập lưu mã đợt dạng `PN…-D01`.

```js
{ refCode: { $in: ["MA_DOT_NHAP", "MA_HOA_DON"] }, productId: ObjectId("6ae5ba038379ee8e5047de8c") }
```

Bộ JSON nộp bài chưa có tệp sổ kho và các phiếu nhập cũ chưa có `receivingBatches`. Dùng chứng từ mới tạo trên bản chạy thử để minh họa hai phần này.

## Nếu thầy muốn xem truy vấn tổng hợp

Trong `receipts` → **Aggregations** ở chế độ văn bản, thay mã hóa đơn mới bán rồi chạy. Có thể thêm mã khác vào `$in` để cộng nhiều đơn. Ví dụ tính doanh thu các hóa đơn được chọn, có trừ khoản hoàn trả.

```json
[
  { "$match": { "code": { "$in": ["MA_HOA_DON"] }, "status": "completed", "isError": false } },
  { "$group": {
    "_id": "$branchId",
    "soHoaDon": { "$sum": 1 },
    "doanhThu": { "$sum": { "$max": [0, { "$subtract": ["$totalAmount", { "$ifNull": ["$totalReturnedAmount", 0] }] }] } }
  } }
]
```

> Em dùng `$match` để chọn những hóa đơn hoàn tất, không bị đánh dấu lỗi. Sau đó `$group` gom theo chi nhánh, đếm hóa đơn và cộng doanh thu. Với riêng hóa đơn vừa bán, kết quả là 1 hóa đơn và 138.000 đồng.

## Câu hỏi dễ gặp

**Vì sao vừa nhúng vừa tham chiếu?** `productId` tham chiếu sản phẩm dùng chung. Hóa đơn nhúng tên, số lượng và đơn giá lúc bán trong `listProduct`. Khi quản lý đổi giá, hóa đơn cũ vẫn giữ giá lịch sử.

**Xuất FIFO thì vì sao vốn là 110.000 đ?** FIFO quyết định lô nào bị trừ. Ở ví dụ này, giá vốn bình quân là (52.000 + 3 × 56.000) / 4 = 55.000 đ/cái. Dòng bán có `costingMethod = weighted-average`, nên vốn 2 cái bằng 110.000 đ. [Hàm tính giá vốn](BE/src/models/branchProductModel.js#L97)

**Hai người bán cùng lúc thì sao?** Khi ghi kho, backend kiểm tra mảng sản phẩm vẫn giống lúc đọc. Nếu có người vừa ghi, hệ thống đọc lại và kiểm tra lượng còn đủ. Cập nhật này nguyên tử trong một document kho. Hóa đơn và sổ kho được ghi riêng, có xử lý hoàn tác hoặc đánh dấu lỗi để đối soát. [Cập nhật kho](BE/src/models/branchProductModel.js#L70)

**Điểm hạn chế của thiết kế này?** Khi một chi nhánh có nhiều sản phẩm hoặc nhiều quầy cùng bán, việc đọc, so sánh và ghi cả mảng kho có thể tốn chi phí. Một hướng mở rộng là tách tồn theo cặp chi nhánh và sản phẩm, đồng thời thiết kế lại cách ghi đơn nhiều dòng.

**Thầy hỏi payOS thì mở đâu?** [Xử lý webhook](BE/src/services/receiptService.js#L907) và [hoàn tất hóa đơn](BE/src/services/receiptService.js#L114). “Khi hiện QR, đơn có thể đang ở `draft`. Nếu thu ngân lưu trước khi nhận tiền thì đơn sang `pending`. Backend kiểm tra chữ ký webhook, mã đơn, kết quả và số tiền. Chỉ đơn đủ điều kiện mới được chuyển sang `processing`, ghi nhận `paid` và xuất kho. Nếu thành công, đơn sang `completed` và quầy nhận thông báo. Nếu lỗi kho, đơn vẫn ghi nhận đã trả tiền và mang trạng thái `stock_error` để đối soát.”

**Thầy hỏi chỉ mục?** Mở `receipts` → **Indexes** và đối chiếu [schema hóa đơn](BE/src/models/receiptModel.js#L200). Schema khai báo chỉ mục cho `paymentInfo.orderCode` để tìm hóa đơn khi nhận webhook và TTL 900 giây chỉ áp dụng cho `draft`. Kiểm tra chỉ mục thực có trên database đang trình chiếu.
