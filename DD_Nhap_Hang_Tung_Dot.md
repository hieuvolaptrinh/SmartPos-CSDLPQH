# Detailed Design (DD): Nghiệp vụ Nhập Hàng Từng Đợt (Partial / Multi-Batch Receiving)

- **Hệ thống:** SmartPOS — Quản lý bán hàng đa chi nhánh
- **Phân hệ:** Quản lý nhập hàng (`ImportReceipt`), Tồn kho FIFO & Sổ kho (`BranchProduct`, `StockMovement`)
- **Phiên bản:** 1.0
- **Ngày tạo:** 16/12/2026
- **Mục tiêu:** Cho phép 1 phiếu nhập hàng (đặt hàng từ nhà cung cấp) được nhận hàng qua **nhiều đợt giao khác nhau**, theo dõi chính xác tiến độ nhận theo **từng sản phẩm (item)**, tự động tạo lô FIFO, tính lại giá vốn bình quân (`avgCost`) và ghi Sổ kho (`stockmovements`) theo đúng từng đợt thực nhận.

---

## 1. Bối cảnh & Phạm vi (Scope)

### 1.1 Vấn đề hiện tại
Hiện tại `ImportReceipt` chỉ hỗ trợ xác nhận nhập kho 1 lần duy nhất (`pending` → `completed`). Trong thực tế vận hành bán lẻ:
- Nhà cung cấp (NCC) thường giao thiếu ở đợt 1 (VD: đặt 100 thùng nước ngọt, đợt 1 giao 60 thùng, đợt 2 giao tiếp 40 thùng sau 2 ngày).
- Một số trường hợp NCC báo hết hàng, không thể giao phần còn lại → quản lý cần chốt kết thúc phiếu theo đúng số lượng thực tế đã nhận.

### 1.2 Phạm vi triển khai
- **Backend (`BE/`):** Mở rộng schema `ImportReceipt`, bổ sung API nhập đợt (`receive-batch`) và chốt kết thúc phiếu thiếu (`close-short`), giữ nguyên tương thích ngược với API `confirm`, các phiếu cũ đã `completed` và toàn bộ 31 unit test hiện có (`BE/test/fifoInventory.test.js`).
- **Frontend (`FE/`):** Bổ sung trạng thái `Nhập một phần`, hiển thị tiến độ nhận, Modal **Nhập hàng theo đợt**, Modal **Chốt kết thúc phiếu thiếu**, và bảng **Lịch sử các đợt nhập** trong chi tiết phiếu.
- **Không tạo collection mới:** Lưu `receivingBatches[]` và `receivedQuantity` trực tiếp trong document `ImportReceipt` để đảm bảo tính nguyên tử (atomic) trên MongoDB.

### 1.3 Ngoài phạm vi (Out of Scope — Giai đoạn này chưa triển khai)
- **Công nợ nhà cung cấp & thanh toán từng đợt** (`unpaid` / `partial_paid` / `paid`).
- **Nhập vượt số lượng đặt (Over-delivery)**: hệ thống luôn chặn nhận vượt `quantity` ban đầu (nếu NCC giao dư cần tạo phiếu nhập bổ sung riêng).
- **Quản lý Hạn sử dụng (HSD / Expiry Date) theo từng lô**.
- **In biên bản nhập kho PDF theo từng đợt** (có thể bổ sung ở giai đoạn sau).

---

## 2. Phân quyền thao tác (RBAC)

| Chức năng | Admin | Manager | Staff |
| :--- | :---: | :---: | :---: |
| Xem danh sách & chi tiết phiếu nhập (gồm tiến độ & lịch sử đợt) | Mọi chi nhánh | Chi nhánh mình | Không |
| Tạo phiếu nhập (`pending`) | Mọi chi nhánh | Chi nhánh mình | Không |
| **Nhập hàng từng đợt (`receive-batch`)** | Mọi chi nhánh | Chi nhánh mình | Không |
| **Xác nhận nhập đủ phần còn lại (`confirm`)** | Mọi chi nhánh | Chi nhánh mình | Không |
| **Chốt kết thúc phiếu thiếu (`close-short`)** | Mọi chi nhánh | Chi nhánh mình | Không |
| Hủy phiếu (`cancel`) — chỉ khi `pending` | Mọi chi nhánh | Chi nhánh mình | Không |
| Đánh dấu lỗi (`mark-error`) | Mọi chi nhánh | Chi nhánh mình | Không |

> **Lưu ý bảo mật:** Backend luôn lấy `branchId` của `manager` từ bản ghi `User` đang đăng nhập (`authMiddleware` + `validateBranchAccess`), không tin `branchId` do client gửi lên.

---

## 3. Sơ đồ trạng thái phiếu nhập (State Machine)

```mermaid
stateDiagram-v2
    [*] --> pending : Tạo phiếu nhập (đặt hàng)
    pending --> processing : Lock atomic
    partially_received --> processing : Lock atomic

    processing --> partially_received : Nhập đợt 1..N (còn ít nhất 1 item chưa đủ)
    processing --> completed : Tất cả item đã nhận đủ HOẶC Chốt kết thúc thiếu (close-short)
    processing --> pending : Rollback khi lỗi (nếu trước đó là pending)

    pending --> cancelled : Hủy phiếu (kèm cancelReason)
    completed --> [*]
    cancelled --> [*]
```

### Bảng ý nghĩa trạng thái

| Trạng thái (`status`) | Nhãn hiển thị UI | Ý nghĩa |
| :--- | :--- | :--- |
| `pending` | Chờ xử lý | Phiếu mới tạo, chưa nhận đợt hàng nào, chưa cộng tồn kho. |
| `processing` | *(Nội bộ)* | Khóa tạm thời (atomic lock) khi đang cập nhật tồn kho FIFO để chống race condition. |
| `partially_received` | Nhập một phần | Đã nhận ít nhất 1 đợt, nhưng vẫn còn ít nhất 1 dòng sản phẩm chưa nhận đủ số lượng đặt. |
| `completed` | Hoàn thành | Tất cả dòng sản phẩm đã nhận đủ 100%, **hoặc** đã được chốt kết thúc thiếu (`closedShort = true`). |
| `cancelled` | Đã hủy | Phiếu đã bị hủy khi chưa nhận đợt hàng nào. |

---

## 4. Quy tắc nghiệp vụ chi tiết (Business Rules)

### BR-01: Kiểm tra chặt chẽ theo từng dòng sản phẩm (Per-Item Validation)
- Mỗi dòng sản phẩm `item` trong `listProduct` có:
  - `quantity`: Số lượng đặt ban đầu (bất biến sau khi tạo phiếu).
  - `receivedQuantity`: Tổng số lượng đã nhận tích lũy qua các đợt (mặc định `0`).
  - `remainingQuantity = item.quantity - item.receivedQuantity`: Số lượng còn thiếu.
- Khi nhập 1 đợt mới:
  - Phải có **ít nhất 1 sản phẩm** có số lượng nhập đợt này (`batchQty`) là **số nguyên > 0**.
  - Với mọi sản phẩm trong đợt: bắt buộc `batchQty <= remainingQuantity`. **Tuyệt đối không cho nhập vượt số lượng đặt** của từng item (kể cả khi item khác đang thiếu).
  - Nếu trong 1 phiếu có 2 dòng trùng `productId`, định danh dòng theo `lineIndex` (hoặc `_id` của subdocument) để cộng đúng dòng.

### BR-02: Điều kiện tự động chuyển sang `completed`
- Sau khi cộng `receivedQuantity += batchQty` cho các dòng nhận trong đợt:
  - Kiểm tra **từng dòng sản phẩm**:
    ```js
    const isAllCompleted = listProduct.every(
      (item) => (item.receivedQuantity || 0) >= item.quantity
    );
    ```
  - Nếu `isAllCompleted === true` → chuyển `status = "completed"`, ghi `completedAt = new Date()`.
  - Nếu còn dù chỉ **1 dòng** có `receivedQuantity < quantity` → giữ `status = "partially_received"`.

### BR-03: Chốt kết thúc phiếu giao thiếu (`close-short`)
- Chỉ áp dụng cho phiếu ở trạng thái `partially_received` và `isError !== true`.
- Bắt buộc nhập lý do (`closeShortReason`, tối thiểu 3 ký tự — VD: *"NCC báo hết hàng, không giao phần còn lại"*).
- Khi chốt kết thúc:
  - **Không cộng thêm tồn kho** (chỉ giữ nguyên số hàng đã thực nhận ở các đợt trước).
  - Cập nhật `status = "completed"`, `closedShort = true`, `closeShortReason`, `closedBy`, `closedAt`, `completedAt = new Date()`.
  - Giá trị thực nhập của phiếu là `receivedAmount` (tổng tiền các đợt đã thực nhận), vẫn giữ nguyên `totalAmount` ban đầu để đối chiếu chênh lệch đặt vs thực nhập.

### BR-04: Xác nhận nhập đủ nhanh (`confirm`)
- Giữ nguyên nút **"Xác nhận nhập đủ"** để thao tác nhanh khi NCC giao đủ 1 lần:
  - Nếu phiếu đang `pending`: tạo 1 đợt duy nhất nhận toàn bộ `quantity` của mọi item → cộng tồn kho FIFO → `completed`.
  - Nếu phiếu đang `partially_received`: tạo 1 đợt cuối nhận toàn bộ `remainingQuantity` của các item còn thiếu → cộng tồn kho FIFO → `completed`.

### BR-05: Tích hợp Kho FIFO, Giá vốn bình quân & Sổ kho (`StockMovement`)
- **Mỗi đợt nhận hàng** tạo ra một mã đợt duy nhất: `${receipt.code}-D${String(batchIndex).padStart(2, "0")}` (VD: `PN20261216001-D01`, `PN20261216001-D02`).
- Khi nhận 1 đợt:
  1. Gọi `BranchProduct.bulkIncreaseStock(branchId, batchItems, receipt._id, receivedAt)` **chỉ với các sản phẩm có `batchQty > 0`** (lưu ý: `lot` mới tạo mang `importReceiptId: receipt._id` và `receivedAt` đúng thời điểm của đợt đó; cần đảm bảo `bulkIncreaseStock` hỗ trợ thêm lô mới cùng `importReceiptId` khác `batchCode` / `lotId` — xem mục 5.3).
  2. Giá vốn bình quân `avgCost` được tính lại ngay theo công thức:
     $$\text{avgCost}_{\text{mới}} = \frac{\text{tồn cũ} \times \text{avgCost}_{\text{cũ}} + \text{batchQty} \times \text{importPrice}}{\text{tồn cũ} + \text{batchQty}}$$
  3. Ghi vào collection **Sổ kho (`stockmovements`)**:
     - `type: "import"`
     - `qty: batchQty`
     - `unitCost: importPrice`
     - `refId: receipt._id`
     - `refCode: batchCode` (VD: `PN001-D01`)
     - `note`: `Nhập hàng đợt ${batchIndex} phiếu ${receipt.code}` (+ ghi chú đợt nếu có)
     - `createdBy`: `user.userId`

### BR-06: Quy tắc Hủy phiếu (`cancel`) & Đánh dấu lỗi (`mark-error`)
- **Hủy phiếu (`cancel`):** **Chỉ cho phép khi `status === "pending"`** (chưa nhận đợt nào). Nếu `status === "partially_received"`, trả lỗi `409 Conflict`: *"Phiếu đã có đợt nhập kho, không thể hủy trực tiếp. Vui lòng chốt kết thúc phiếu hoặc đánh dấu lỗi."*
- **Đánh dấu lỗi (`mark-error`):** Nếu phiếu ở trạng thái `partially_received` hoặc `completed`, khi đánh dấu lỗi sẽ kiểm tra & thu hồi toàn bộ các lô FIFO đã nhập của phiếu đó; nếu bất kỳ lô nào đã được bán ra, **chặn hoàn tác** (giữ nguyên rule FIFO hiện tại).

### BR-07: Chống race condition (Atomic Lock)
- Trước khi cộng tồn kho ở bất kỳ API nào (`receive-batch`, `confirm`, `close-short`), dùng `ImportReceipt.findOneAndUpdate` để khóa trạng thái sang `"processing"`:
  ```js
  const claimed = await ImportReceipt.findOneAndUpdate(
    { _id: id, status: { $in: ["pending", "partially_received"] }, isError: { $ne: true } },
    { $set: { status: "processing" } },
    { new: false } // trả về document trước khi lock để biết previousStatus khi rollback
  );
  ```
- Nếu không claim được → trả `409 Conflict`: *"Phiếu nhập đang được xử lý hoặc trạng thái đã thay đổi"*.
- Nếu ghi kho thất bại → khôi phục lại đúng `previousStatus` (`pending` hoặc `partially_received`).

### BR-08: Theo dõi & Cảnh báo Quá hạn giao hàng (`Overdue`)
- Khi tạo phiếu nhập, quản lý có thể nhập **Ngày dự kiến giao hàng (`expectedDeliveryDate`)** (tùy chọn; tính theo múi giờ Việt Nam `Asia/Ho_Chi_Minh`, cuối ngày `23:59:59+07:00` nếu chỉ chọn ngày).
- **Điều kiện xác định quá hạn (tính động — không ghi đè `status`):**
  - Một phiếu được coi là **Quá hạn (`isOverdue = true`)** khi thỏa đồng thời:
    1. `status` thuộc `["pending", "partially_received"]`
    2. `isError !== true`
    3. `expectedDeliveryDate != null` và `new Date() > expectedDeliveryDate`
  - Số ngày quá hạn: `overdueDays = Math.max(1, Math.floor((now - expectedDeliveryDate) / 86400000))`.
- **Lý do không dùng `status = "overdue"`:** Phiếu quá hạn vẫn cần giữ nguyên trạng thái thực tế (`pending` — chưa giao đợt nào, hoặc `partially_received` — đã giao một phần nhưng trễ hẹn phần còn lại) và **vẫn cho phép** nhận đợt mới (`receive-batch`), xác nhận đủ (`confirm`) hoặc chốt kết thúc thiếu (`close-short`) mà không cần cron job quét DB.
- Khi phiếu chuyển sang `completed` hoặc `cancelled`, cờ `isOverdue` tự động trở về `false`.
- Hỗ trợ gia hạn `expectedDeliveryDate` (tùy chọn) cho phiếu `pending` / `partially_received` nếu NCC báo lùi lịch giao.

### BR-09: Biến động giá nhập thực tế giữa các đợt (Price Variance)
- Khi nhận một đợt, mỗi dòng sản phẩm mặc định lấy `importPrice` từ phiếu đặt ban đầu, nhưng **cho phép sửa `importPrice` thực tế của đợt đó** (số >= 0) nếu NCC thay đổi giá ở đợt giao sau.
- Lô FIFO của đợt đó, giá vốn bình quân (`avgCost`), `batchTotalAmount`, `receivedAmount` và dòng **Sổ kho (`stockmovements.unitCost`)** đều tính theo **giá thực nhập của đợt** (không sửa ngược giá của các đợt đã nhập trước đó và không ghi đè giá đặt gốc trên `listProduct`).

### BR-10: Ghi nhận hàng hư hỏng / từ chối nhận tại chỗ (`rejectedQuantity`)
- Trong 1 đợt giao, nếu NCC chở hàng tới nhưng có một phần bị móp/vỡ/lỗi không đạt tiêu chuẩn, người nhận có thể ghi thêm `rejectedQuantity` (số nguyên >= 0) và `rejectReason` (tùy chọn) trên dòng sản phẩm của đợt đó.
- **Quy tắc tính toán:**
  - `rejectedQuantity` **không cộng vào tồn kho** (`BranchProduct`), **không cộng vào `receivedQuantity`** và **không tính vào `batchTotalAmount` / `receivedAmount`**.
  - Phần bị từ chối vẫn được tính là **chưa nhận (`remainingQuantity`)** để NCC giao bù ở đợt tiếp theo (hoặc chốt thiếu bằng `close-short`).
  - Cho phép 1 đợt chỉ ghi nhận hàng bị từ chối (`quantity = 0` và `rejectedQuantity > 0`) để lưu vết đối soát với NCC (trường hợp này không gọi `bulkIncreaseStock` và không ghi Sổ kho, nhưng vẫn lưu vào `receivingBatches[]`).

### BR-11: Chỉnh sửa phiếu nhập khi còn `pending`
- Khi phiếu ở trạng thái **`pending`** (chưa nhận đợt nào, chưa tác động kho): cho phép `Admin`/`Manager` chỉnh sửa danh sách sản phẩm đặt, số lượng đặt, giá nhập dự kiến, nhà cung cấp, ghi chú và `expectedDeliveryDate`.
- Ngay khi phiếu đã có ít nhất 1 đợt nhận (**`partially_received`** trở đi): **khóa cứng** danh sách sản phẩm đặt (`listProduct`) — không cho sửa/xóa dòng đặt để bảo toàn đối chiếu và lịch sử FIFO (chỉ cho phép nhập đợt tiếp, gia hạn `expectedDeliveryDate`, hoặc chốt kết thúc thiếu).

---

## 5. Thiết kế Cơ sở dữ liệu (MongoDB / Mongoose)

### 5.1 Cập nhật `BE/src/models/importReceiptModel.js`

#### A. Mở rộng `importProductSchema`
Bỏ `{ _id: false }` hoặc giữ `_id` (khuyến nghị giữ `_id` mặc định cho subdocument hoặc match theo `lineIndex`) và thêm `receivedQuantity`:

```js
const importProductSchema = new mongoose.Schema({
  productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  barcode: { type: String, default: "" },
  productName: { type: String, required: true },
  quantity: { type: Number, required: true, min: 0, validate: Number.isInteger },
  receivedQuantity: { type: Number, default: 0, min: 0, validate: Number.isInteger }, // MỚI
  importPrice: { type: Number, required: true, min: 0, validate: Number.isFinite },
  subtotal: { type: Number, required: true, validate: Number.isFinite },
});
```

#### B. Thêm `receivingBatchItemSchema` và `receivingBatchSchema`
```js
const receivingBatchItemSchema = new mongoose.Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    productName: { type: String, required: true },
    barcode: { type: String, default: "" },
    quantity: { type: Number, required: true, min: 0, validate: Number.isInteger }, // SL thực nhập vào kho
    rejectedQuantity: { type: Number, default: 0, min: 0, validate: Number.isInteger }, // MỚI: SL từ chối nhận tại chỗ
    rejectReason: { type: String, trim: true, maxlength: 300, default: "" }, // MỚI: Lý do từ chối
    importPrice: { type: Number, required: true, min: 0, validate: Number.isFinite }, // Giá thực nhập của đợt
    subtotal: { type: Number, required: true, min: 0, validate: Number.isFinite }, // = quantity * importPrice
  },
  { _id: false }
);

const receivingBatchSchema = new mongoose.Schema(
  {
    batchCode: { type: String, required: true }, // VD: PN20261216001-D01
    batchNumber: { type: Number, required: true, min: 1 },
    items: { type: [receivingBatchItemSchema], required: true },
    batchTotalAmount: { type: Number, required: true, min: 0 },
    note: { type: String, trim: true, maxlength: 500, default: "" },
    receivedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    receivedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);
```

#### C. Mở rộng `importReceiptSchema`
```js
status: {
  type: String,
  enum: ["pending", "processing", "partially_received", "completed", "cancelled"], // THÊM partially_received
  default: "pending",
},
receivedAmount: {
  type: Number,
  default: 0,
  min: 0,
  validate: Number.isFinite,
},
receivingBatches: {
  type: [receivingBatchSchema],
  default: [],
},
closedShort: {
  type: Boolean,
  default: false,
},
closeShortReason: {
  type: String,
  trim: true,
  maxlength: 500,
  default: "",
},
closedBy: {
  type: Schema.Types.ObjectId,
  ref: "User",
  default: null,
},
closedAt: {
  type: Date,
  default: null,
},
expectedDeliveryDate: {
  type: Date,
  default: null, // MỚI: Ngày dự kiến giao hàng để tính quá hạn (Overdue)
},
```
> **Index đề xuất:** Thêm index `{ branchId: 1, status: 1, expectedDeliveryDate: 1 }` trên `importreceipts` để truy vấn nhanh danh sách phiếu quá hạn theo chi nhánh.

### 5.2 Tương thích ngược với dữ liệu cũ
Với các phiếu nhập đã `completed` trước khi nâng cấp (chưa có `receivedQuantity` và `receivedAmount`):
- Khi hiển thị ở BE/FE, áp dụng fallback:
  - `effectiveReceivedQty = receipt.status === "completed" && !receipt.closedShort && item.receivedQuantity == null ? item.quantity : (item.receivedQuantity || 0)`
  - `effectiveReceivedAmount = receipt.status === "completed" && !receipt.closedShort && !receipt.receivedAmount ? receipt.totalAmount : (receipt.receivedAmount || 0)`

### 5.3 Lưu ý quan trọng về FIFO (`BE/src/utils/fifoInventory.js` & `branchProductModel.js`)
- Hiện tại `BranchProduct.bulkIncreaseStock` tạo lot với `importReceiptId: receiptId` và `lotId` (kiểm tra cơ chế chống duplicate lot theo `importReceiptId` trong `fifoInventory.js`!).
- **Bắt buộc cập nhật `addImportLot` / `bulkIncreaseStock`:**
  - Cho phép truyền thêm `batchId` (hoặc `batchCode`) tùy chọn để làm khóa chống trùng theo từng đợt (`importReceiptId + batchCode`) thay vì chỉ chặn trùng theo `importReceiptId`, để Đợt 1 và Đợt 2 của cùng 1 phiếu nhập đều tạo được 2 lô FIFO riêng biệt với `receivedAt` riêng biệt.
  - Khi gọi `bulkDecreaseStock(branchId, items, receiptId)` (dùng khi đánh dấu lỗi), thu hồi tất cả các lô có `importReceiptId === receiptId` (nếu tất cả đều chưa bị tiêu thụ).

---

## 6. Thiết kế API (Backend REST Endpoints)

### 6.1 `POST /v1/import-receipt/:id/receive-batch` — Nhập hàng 1 đợt
- **Middleware:** `authMiddleware`, `authorize("admin", "manager")`
- **Request Body:**
```json
{
  "items": [
    {
      "productId": "674a...01",
      "quantity": 55,
      "rejectedQuantity": 5,
      "rejectReason": "Thùng bị móp, trả lại tài xế",
      "importPrice": 10500
    },
    {
      "productId": "674a...02",
      "quantity": 20
    }
  ],
  "note": "NCC giao đợt 1, hẹn giao bù phần còn lại thứ 5"
}
```
> *Ghi chú:* `importPrice` là tùy chọn (mặc định dùng giá đặt trên phiếu nếu không truyền); `rejectedQuantity` mặc định `0`. Phải có ít nhất 1 dòng có `quantity > 0` hoặc `rejectedQuantity > 0`.
- **Response `200 OK`:**
```json
{
  "success": true,
  "message": "Đã nhập đợt 1 (PN20261216001-D01) thành công",
  "data": {
    "receipt": { "...ImportReceipt đã cập nhật..." },
    "batch": {
      "batchCode": "PN20261216001-D01",
      "batchNumber": 1,
      "batchTotalAmount": 1200000,
      "items": [ "..." ],
      "receivedAt": "2026-12-16T07:15:00.000Z"
    }
  }
}
```
- **Mã lỗi:**
  - `400`: Danh sách `items` rỗng, số lượng không phải số nguyên dương, sản phẩm không thuộc phiếu nhập, hoặc số lượng nhập vượt quá số lượng còn thiếu của sản phẩm đó.
  - `403`: Không có quyền truy cập chi nhánh của phiếu nhập.
  - `404`: Không tìm thấy phiếu nhập.
  - `409`: Phiếu đã hoàn thành / đã hủy / đang được xử lý / đã đánh dấu lỗi.

### 6.2 `PATCH /v1/import-receipt/:id/close-short` — Chốt kết thúc phiếu giao thiếu
- **Middleware:** `authMiddleware`, `authorize("admin", "manager")`
- **Request Body:**
```json
{
  "reason": "Nhà cung cấp hết hàng, thống nhất chốt đơn theo số thực giao"
}
```
- **Response `200 OK`:**
```json
{
  "success": true,
  "message": "Đã chốt kết thúc phiếu nhập theo số lượng thực nhận",
  "data": { "...ImportReceipt với status: 'completed', closedShort: true..." }
}
```
- **Mã lỗi:**
  - `400`: Thiếu lý do chốt kết thúc (`reason` rỗng hoặc < 3 ký tự).
  - `409`: Chỉ được chốt kết thúc khi phiếu đang ở trạng thái `partially_received`.

### 6.3 Cập nhật `PATCH /v1/import-receipt/:id/confirm`
- Nếu phiếu đang `pending` hoặc `partially_received`, tự động gom toàn bộ `remainingQuantity > 0` của các item thành 1 đợt cuối, cộng tồn kho FIFO, ghi Sổ kho và chuyển `status = "completed"`.

### 6.4 Cập nhật `POST /v1/import-receipt`, `GET /v1/import-receipt` & `GET /v1/import-receipt/stats`
- `POST /v1/import-receipt`: nhận thêm trường tùy chọn `expectedDeliveryDate` (ISO date string).
- `GET /v1/import-receipt`:
  - Hỗ trợ filter `?status=partially_received`.
  - Hỗ trợ filter `?overdue=true` → thêm điều kiện MongoDB:
    ```js
    {
      status: { $in: ["pending", "partially_received"] },
      isError: { $ne: true },
      expectedDeliveryDate: { $ne: null, $lt: new Date() },
    }
    ```
  - Mỗi item trả về tự tính kèm `isOverdue: boolean` và `overdueDays: number`.
- `GET /v1/import-receipt/stats`:
  - Bổ sung `partiallyReceivedCount` và `overdueCount` (số phiếu đang quá hạn giao).
  - **Quan trọng về thống kê chi phí nhập (`totalImportValue`):** tính tổng theo `receivedAmount` (fallback `totalAmount` cho phiếu cũ) của các phiếu `completed` và `partially_received` (`isError: false`), để Dashboard & thống kê phản ánh đúng số tiền hàng thực tế đã nhập kho!
- *(Tùy chọn)* `PATCH /v1/import-receipt/:id/expected-date`: cho phép `Admin`/`Manager` cập nhật/gia hạn `expectedDeliveryDate` khi phiếu còn `pending` hoặc `partially_received`.
- `PUT /v1/import-receipt/:id`: cho phép `Admin`/`Manager` sửa thông tin phiếu nhập (`supplierName`, `note`, `expectedDeliveryDate`, `listProduct`) **chỉ khi `status === "pending"`** và `isError !== true` (nếu đã `partially_received` / `completed` / `cancelled` trả `409 Conflict`).

### 6.5 Luồng xử lý chi tiết (Sequence Diagram)

```mermaid
sequenceDiagram
    actor User as Manager / Admin
    participant FE as Next.js Frontend
    participant API as ImportReceipt API
    participant DB as MongoDB (ImportReceipt)
    participant Stock as BranchProduct (FIFO + avgCost)
    participant Ledger as StockMovement (Sổ kho)

    User->>FE: Mở modal "Nhập đợt", nhập SL thực nhận từng SP
    FE->>API: POST /v1/import-receipt/:id/receive-batch
    API->>API: Validate branchAccess + per-item (0 < qty <= remaining)
    API->>DB: Atomic lock status -> "processing"
    API->>Stock: bulkIncreaseStock(branchId, batchItems, receiptId, receivedAt, batchCode)
    alt Lỗi cập nhật tồn kho
        API->>DB: Rollback status -> previousStatus
        API-->>FE: 500 / 409 Error
    else Thành công
        API->>DB: Cập nhật receivedQuantity từng item, push receivingBatches, cập nhật status (partially_received / completed)
        API->>Ledger: insertMany(type: "import", qty, unitCost, refCode: batchCode)
        API-->>FE: 200 OK (receipt + batch)
        FE-->>User: Toast thành công & cập nhật bảng tiến độ
    end
```

---

## 7. Thiết kế Giao diện Frontend (UI/UX)

### 7.1 Danh sách file cần tạo / cập nhật
1. `FE/service/import-receipt.service.ts`:
   - Cập nhật type `ImportReceipt["status"]` thêm `"partially_received"`.
   - Thêm type `ReceivingBatch`, `ReceiveBatchRequest`, `receivedQuantity`, `receivedAmount`, `closedShort`, `closeShortReason`.
   - Thêm 2 hàm:
     - `receiveBatch(id: string, data: ReceiveBatchRequest)`
     - `closeShort(id: string, reason: string)`
2. `FE/components/import-receipt/receive-batch-dialog.tsx` *(Tạo mới)*:
   - Hiển thị thông tin phiếu (`code`, `supplierName`, tiến độ hiện tại).
   - Bảng từng sản phẩm trong phiếu gồm các cột:
     - **Sản phẩm** (tên + mã vạch)
     - **Đã đặt** (`quantity`)
     - **Đã nhận** (`receivedQuantity`)
     - **Còn thiếu** (`remainingQuantity`)
     - **Nhập đợt này** (`Input type="number"`, `min={0}`, `max={remainingQuantity}`, mặc định điền sẵn `remainingQuantity` hoặc có nút nhanh **"Điền đủ phần còn lại"** / **"Đặt về 0"**)
     - **Giá nhập đợt này** (`Input type="number"`, `min={0}`, mặc định bằng giá đặt ban đầu — cho phép sửa nếu NCC đổi giá)
     - **Từ chối nhận (lỗi/vỡ)** *(tùy chọn, có thể ẩn/hiện gọn)*: nhập `rejectedQuantity` + `rejectReason`
     - **Thành tiền đợt** (`batchQty * batchImportPrice`)
   - Ô **Ghi chú đợt giao** (`Textarea`, tùy chọn).
   - Hiển thị **Tổng số lượng đợt này** và **Tổng tiền đợt này** ở footer.
   - Chặn bấm lưu nếu tổng số lượng đợt này = 0 hoặc có dòng vượt `remainingQuantity`.
3. `FE/components/import-receipt/close-short-dialog.tsx` *(Tạo mới)*:
   - Hiện danh sách tóm tắt các sản phẩm còn thiếu (VD: *Pepsi lon: thiếu 40*).
   - Ô nhập **Lý do chốt kết thúc** (bắt buộc).
   - Cảnh báo rõ: *"Sau khi chốt, phiếu sẽ chuyển sang Hoàn thành theo số lượng thực nhận và không thể nhập thêm đợt nữa."*
4. `FE/components/import-receipt/import-receipt-detail-table.tsx` *(Cập nhật)*:
   - Bổ sung cột **Đã nhận** và **Còn thiếu** bên cạnh cột **SL đặt**.
   - Nếu phiếu có `receivingBatches.length > 0`, hiển thị thêm phần **Lịch sử các đợt nhập hàng** (mã đợt, thời gian, người nhận, số mặt hàng, tổng tiền đợt, ghi chú, mở rộng xem chi tiết sản phẩm trong đợt).
   - Nếu `closedShort === true`, hiển thị banner vàng ghi lý do chốt thiếu và người chốt.
5. `FE/app/trang-quan-ly/nhap-hang/page.tsx` *(Cập nhật)*:
   - Thêm trạng thái `partially_received` vào badge màu cam/vàng (**"Nhập một phần"**) và dropdown lọc trạng thái (thêm tùy chọn **"Quá hạn giao"** gọi `?overdue=true`).
   - Thêm thẻ thống kê hoặc cảnh báo nổi bật hiển thị số **Phiếu quá hạn (`overdueCount`)** (bấm vào sẽ lọc nhanh các phiếu quá hạn).
   - Thêm cột **Tiến độ nhập** (VD: `60/100` kèm thanh progress nhỏ) và **Ngày dự kiến giao**: nếu `isOverdue === true`, hiện badge đỏ **`Quá hạn X ngày`** ngay bên cạnh trạng thái và tô nền đỏ nhạt cho dòng phiếu.
   - Ở cột **Thao tác** (chỉ hiện với `isAdmin || isManager`):
     - Khi `pending`: **Xem**, **Sửa phiếu**, **Nhập đợt**, **Xác nhận nhập đủ**, **Hủy phiếu**.
     - Khi `partially_received`: **Xem**, **Nhập đợt tiếp**, **Chốt kết thúc thiếu**, **Xác nhận nhập đủ phần còn lại**.
     - Khi `completed`: **Xem**, **Đánh dấu lỗi** (trong 1 tiếng).
6. `FE/app/trang-quan-ly/nhap-hang/tao-moi/page.tsx` *(Cập nhật)*:
   - Bổ sung ô chọn **Ngày dự kiến giao hàng (`expectedDeliveryDate`)** (Date picker, tùy chọn) ngay dưới ô Nhà cung cấp.

---

## 8. Kịch bản kiểm thử & Tiêu chí nghiệm thu (Test Plan & DoD)

### 8.1 Test Cases bắt buộc

| ID | Kịch bản kiểm thử | Kết quả mong đợi |
| :-: | :--- | :--- |
| **TC-01** | Tạo phiếu nhập gồm SP A (đặt 100) và SP B (đặt 50) → trạng thái `pending` | Tồn kho chưa tăng, `receivedQuantity = 0` cả 2 dòng. |
| **TC-02** | Nhập đợt 1: SP A nhận 60, SP B nhận 50 | Phiếu chuyển `partially_received` (vì SP A còn thiếu 40); kho cộng +60 A, +50 B; Sổ kho ghi 2 dòng `PN...-D01`. |
| **TC-03** | Nhập đợt 2 cố tình nhập SP A = 45 (vượt 40 còn lại) | Backend trả `400`, kho không đổi, phiếu giữ nguyên `partially_received`. |
| **TC-04** | Nhập đợt 2 cố tình nhập SP B = 1 (SP B đã đủ 50/50) | Backend trả `400`, chặn nhập vượt. |
| **TC-05** | Nhập đợt 2: SP A nhận đúng 40 | Tất cả item đều đủ → phiếu tự chuyển `completed`, `completedAt` được ghi, Sổ kho ghi `PN...-D02`, `avgCost` được tính lại. |
| **TC-06** | Phiếu đang `partially_received`, bấm **Chốt kết thúc thiếu** không nhập lý do | Trả `400` yêu cầu nhập lý do. |
| **TC-07** | Phiếu đang `partially_received`, bấm **Chốt kết thúc thiếu** có lý do hợp lệ | Chuyển `completed`, `closedShort = true`, tồn kho **không** thay đổi thêm, không cho nhập đợt tiếp. |
| **TC-08** | Phiếu đang `partially_received`, gọi `PATCH /:id/cancel` | Trả `409 Conflict` chặn hủy trực tiếp. |
| **TC-09** | Gửi 2 request `receive-batch` đồng thời cùng lúc (concurrency test) | Chỉ 1 request thành công, request còn lại nhận `409`, không cộng kho 2 lần. |
| **TC-10** | `Manager` chi nhánh A gọi `receive-batch` lên phiếu của chi nhánh B | Trả `403` (*"Bạn không có quyền thao tác trên dữ liệu của chi nhánh khác"*). |
| **TC-11** | `Staff` gọi `receive-batch` hoặc `close-short` | Trả `403` (*"Bạn không có quyền thực hiện thao tác này"*). |
| **TC-12** | Chạy lại toàn bộ unit test hiện có (`cd BE && npm test`) | **31/31 test cũ pass** + toàn bộ test mới cho nhập đợt pass. |
| **TC-13** | Phiếu `pending` hoặc `partially_received` có `expectedDeliveryDate` < ngày hiện tại | `GET /import-receipt?overdue=true` trả về đúng phiếu đó với `isOverdue: true`, `overdueDays >= 1`; `stats.overdueCount` tăng tương ứng; UI hiện badge đỏ **Quá hạn X ngày**. |
| **TC-14** | Phiếu đang quá hạn được nhập đủ (`completed`) hoặc chốt thiếu (`close-short`) hoặc hủy (`cancelled`) | `isOverdue` tự động chuyển về `false`, biến mất khỏi bộ lọc `overdue=true` và `overdueCount` giảm đi 1. |
| **TC-15** | Đợt 1 nhập giá `10.000đ`, đợt 2 sửa giá thực nhập `11.000đ` | Lô FIFO đợt 1 giữ `10.000đ`, lô FIFO đợt 2 lưu `11.000đ`, `avgCost` và `receivedAmount` tính đúng theo giá từng đợt. |
| **TC-16** | Đợt 1 nhập `quantity = 55`, `rejectedQuantity = 5` (đặt 100) | Kho chỉ cộng `+55`, `receivedQuantity = 55`, `remainingQuantity = 45`, `receivingBatches[0]` lưu rõ 5 sản phẩm bị từ chối kèm lý do. |
| **TC-17** | Sửa phiếu nhập (`PUT /:id`) khi `pending` vs khi đã `partially_received` | `pending` cập nhật thành công `200`; `partially_received` bị chặn trả `409 Conflict`. |

### 8.2 Tiêu chí nghiệm thu (Definition of Done)
- [ ] Pass 100% unit test (31 test cũ + test mới cho `receive-batch`, `close-short`, concurrency).
- [ ] Tất cả thông báo lỗi & thành công ở BE và FE đều bằng **tiếng Việt**.
- [ ] `docker compose up -d --build` build sạch cả Backend và Frontend (0 lỗi TypeScript).
- [ ] Kiểm tra tương thích ngược: các phiếu nhập `completed` cũ trong DB vẫn hiển thị đầy đủ tiến độ và tổng tiền không bị `0` hoặc `NaN`.
