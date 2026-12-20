# SmartPOS — Tổng quan dự án từ frontend đến backend

> **Phạm vi** · Mã nguồn tại commit `b581975b`, nhánh `production`. Tài liệu mô tả cách ứng dụng được lập trình, bao gồm nhập hàng từng đợt. Các ví dụ dùng dữ liệu giả định. Cấu hình trong Git không xác nhận phiên bản đang chạy trên máy chủ.

SmartPOS quản lý bán hàng tại quầy cho nhiều chi nhánh. Các chi nhánh dùng chung danh mục sản phẩm, nhưng mỗi nơi có số lượng tồn, lô hàng, giá bán và ngưỡng cảnh báo riêng. Một mặt hàng có thể bán được ở chi nhánh A trong khi chi nhánh B chưa nhập hoặc chưa đặt giá.

**Ba câu hỏi giúp đọc đúng dữ liệu**

| Muốn biết | Đọc ở đâu | Điểm cần nhớ |
|---|---|---|
| Đã đặt bao nhiêu, đã nhận bao nhiêu? | `ImportReceipt.listProduct` và `receivingBatches` | Lập phiếu chưa làm tăng tồn. Chỉ hàng được chấp nhận mới vào kho. |
| Hiện còn gì để bán? | `BranchProduct.products[]` của chi nhánh | Xem số lượng, lô, trạng thái và giá bán tại nơi giao dịch. |
| Vì sao tồn thay đổi, bán có lãi bao nhiêu? | `StockMovement`, `StockAdjustment` và `Receipt` | Truy biến động theo chứng từ. Tính lãi từ giá vốn đã lưu lúc bán và phần trả lại. |

## Mục lục

1. [Kiến trúc và cấu trúc kho mã](#kien-truc)
2. [Vai trò và phạm vi dữ liệu](#phan-quyen)
3. [Frontend và bản đồ màn hình](#frontend)
4. [Backend và phiên đăng nhập](#backend)
5. [Mô hình dữ liệu MongoDB](#du-lieu)
6. [Danh mục, chi nhánh và người dùng](#danh-muc)
7. [Đặt hàng và nhận hàng từng đợt](#nhap-hang)
8. [Kho, FIFO, giá vốn và điều chỉnh](#ton-kho)
9. [Bán tại quầy, PayOS, in và trả hàng](#ban-hang)
10. [Báo cáo và cách đối soát](#bao-cao)
11. [Tra cứu API theo nhóm](#api)
12. [Cấu hình, chạy cục bộ và triển khai](#van-hanh)
13. [Kiểm thử, xử lý sự cố và tài liệu liên quan](#kiem-thu)

<a id="kien-truc"></a>
## 1. Kiến trúc và cấu trúc kho mã

```mermaid
flowchart LR
    U["Trình duyệt tại quầy / máy quản lý"] --> FE["Next.js · giao diện"]
    U -->|"HTTP /v1 · cookie"| BE["Express · API"]
    U <-->|"Socket.IO"| WS["Thông báo thanh toán"]
    WS --- BE
    BE --> SV["Dịch vụ nghiệp vụ"]
    SV --> M["Mongoose"]
    M --> DB[("MongoDB")]
    SV -->|"Tạo hoặc tra cứu giao dịch"| P["PayOS"]
    P -->|"Webhook"| BE
    SV -->|"Ảnh"| C["Cloudinary"]
    U -->|"Lệnh in"| PR["Máy in tại quầy"]
```

Frontend (FE) phục vụ giao diện. Sau khi trang tải, mã phía trình duyệt dùng URL API và Socket.IO đã cấu hình để gọi backend (BE). Express và Socket.IO dùng chung HTTP server. Khi triển khai với Nginx, proxy tiếp nhận kết nối trước khi chuyển đến từng dịch vụ.

| Vị trí | Trách nhiệm | Điểm bắt đầu |
|---|---|---|
| [FE](FE/) | Next.js 16.1.1 App Router, React 19.2.3, TypeScript, Tailwind CSS 4 | [Cấu hình gói](FE/package.json), [layout gốc](FE/app/layout.tsx) |
| [BE](BE/) | Node.js, JavaScript ES modules, Express 5, Mongoose 8, Joi, JWT, bcrypt, Socket.IO | [Cấu hình gói](BE/package.json), [server.js](BE/src/server.js) |
| [mongodb-dev](mongodb-dev/) | MongoDB 7 cho môi trường phát triển, cấu hình riêng | [Compose MongoDB](mongodb-dev/docker-compose.yml) |
| [nginx](nginx/) và [deploy](deploy/) | Reverse proxy, cấu hình bản phát hành, triển khai VPS | [Compose ứng dụng](docker-compose.yml), [workflow](.github/workflows/main.yml) |
| [diagram](diagram/) | Sơ đồ kiến trúc, use case, dữ liệu và quy trình nhập hàng | [Kiến trúc PNG](diagram/Hinh_2_1_Kien_truc_he_thong.png), [use case PNG](diagram/Hinh_2_2_Use_case_tong_quat.png) |

### Theo dấu một thao tác từ màn hình đến cơ sở dữ liệu

Ví dụ khi Manager bấm nhận hàng, có thể mở lần lượt các tệp dưới đây để tìm nơi dữ liệu thay đổi.

| Bước | Tệp | Cần xem |
|---|---|---|
| 1 | [Trang nhập hàng](FE/app/trang-quan-ly/nhap-hang/page.tsx) và [các hộp thoại](FE/components/import-receipt/) | Phiếu đang chọn, dòng còn thiếu, số lượng thực nhận và lý do từ chối |
| 2 | [Dịch vụ FE](FE/service/import-receipt.service.ts) và [fetch](FE/lib/fetch.ts) | Dữ liệu gửi lên, URL, cookie, xử lý lỗi |
| 3 | [Router nhập hàng](BE/src/routes/v1/importReceiptRouter.js) và [validation](BE/src/validations/receiptValidation.js) | Phương thức HTTP, quyền, định dạng đầu vào |
| 4 | [Controller](BE/src/controllers/importReceiptController.js) và [dịch vụ nhận hàng](BE/src/services/receivingService.js) | Người nhận, chi nhánh, phiên bản phiếu, đợt đã xử lý |
| 5 | [Kho](BE/src/models/branchProductModel.js), [sổ biến động](BE/src/models/stockMovementModel.js), [phiếu nhập](BE/src/models/importReceiptModel.js) | Lô mới, bút toán tăng kho, số đã nhận và trạng thái trả về |

<a id="phan-quyen"></a>
## 2. Vai trò và phạm vi dữ liệu

Bảng thể hiện quyền **nghiệp vụ** trên các route chính. Admin có phạm vi toàn hệ thống. Manager và Staff gắn với chi nhánh tài khoản. Với API đọc danh mục dùng chung, phạm vi cụ thể còn phụ thuộc cách từng controller lọc dữ liệu.

| Thao tác | Admin | Manager | Staff |
|---|---|---|---|
| Dashboard | Toàn hệ thống hoặc chọn chi nhánh | Chi nhánh mình | Chuyển đến POS |
| Quản lý chi nhánh | Tạo, sửa, xóa mềm, khôi phục, xét xóa vĩnh viễn | Tra cứu phục vụ nghiệp vụ | Không có menu quản trị |
| Người dùng | Quản lý tài khoản theo ràng buộc hệ thống | Quản lý nhân viên thuộc chi nhánh mình | Không |
| Loại và sản phẩm chung | Xem, tạo, sửa, xóa, nhập danh mục Excel | Xem | Xem thông tin bán hàng đã lọc |
| Tồn kho và lịch sử | Xem từng chi nhánh và tổng hợp | Xem tại chi nhánh mình | Kiểm tra có đủ số lượng khi bán |
| Đặt giá bán chi nhánh, sửa ngưỡng, điều chỉnh tồn | Không | Có | Không |
| Lập, sửa, nhận từng đợt, nhận đủ, chốt thiếu, hủy phiếu nhập hợp lệ | Mọi chi nhánh | Chi nhánh mình | Không |
| Nhập kho từ Excel | Có, chọn chi nhánh | Có, được áp dụng giá bán đề xuất | Không |
| Đánh dấu lỗi phiếu nhập đang chờ | Có | Có | Không |
| Xóa phiếu nhập đã đánh dấu lỗi | Không | Có | Không |
| Bán tại quầy, tạo QR | Không | Có | Có |
| Tra cứu hóa đơn bán | Mọi chi nhánh | Chi nhánh mình | Hóa đơn mình tạo |
| Hủy, xử lý lỗi, nhận hàng trả, xóa hóa đơn đủ điều kiện | Không | Có | Không |
| Xuất sản phẩm, tồn kho | Có cả tồn tổng hợp | Theo quyền chi nhánh | Không |

[Sidebar](FE/components/ui/app-sidebar.tsx) lọc menu. [ProtectedRoute](FE/components/common/ProtectedRoute.tsx) kiểm tra phiên và có thể giới hạn vai trò khi được truyền `allowedRoles`. Phía máy chủ, [authMiddleware](BE/src/middlewares/authMiddleware.js) kiểm tra danh tính và `authorize` kiểm tra vai trò. [branchMiddleware](BE/src/middlewares/branchMiddleware.js) cùng [branchSecurity](BE/src/utils/branchSecurity.js) kiểm tra chi nhánh trong yêu cầu và trên bản ghi thực tế.

**Hai điểm cần chú ý khi đọc code**

- Các API đọc cơ bản của `/branch` yêu cầu đăng nhập dù menu quản trị chỉ xuất hiện với Admin.
- [Tab phiếu nhập lỗi](FE/components/import-receipt/error-receipts-tab.tsx) đặt `canDelete = isAdmin || isManager`. Trong [router nhập hàng](BE/src/routes/v1/importReceiptRouter.js), `DELETE /import-receipt/errors/:id` yêu cầu riêng `authorize("manager")`. Admin có thể thấy nút xóa nhưng sẽ bị API từ chối.

<a id="frontend"></a>
## 3. Frontend và bản đồ màn hình

### Định tuyến

[App Router](FE/app/) xác định đường dẫn thật. [routes.config.ts](FE/configs/routes.config.ts) tập hợp các đường dẫn thường dùng, còn [navigation.config.ts](FE/configs/navigation.config.ts) định nghĩa nhãn và biểu tượng menu. Trong bảng, `QL` viết tắt cho `/trang-quan-ly`.

| Đường dẫn | Màn hình và hành động | Dịch vụ hoặc hook chính |
|---|---|---|
| [`/`](FE/app/page.tsx) | Trang giới thiệu, tính năng, quy trình, công cụ ước tính và câu hỏi thường gặp | [landing](FE/components/landing/) |
| [`/dang-nhap`](FE/app/%28auth%29/dang-nhap/page.tsx) | Đăng nhập, cập nhật phiên | [auth.service](FE/service/auth.service.ts) |
| [`QL`](FE/app/trang-quan-ly/page.tsx) | Chọn kỳ, chi nhánh, theo dõi doanh thu, lợi nhuận và cảnh báo | [dashboard.service](FE/service/dashboard.service.ts) |
| [`QL/loai-san-pham`](FE/app/trang-quan-ly/loai-san-pham/page.tsx) | Danh sách và trạng thái loại hàng | [category.service](FE/service/category.service.ts) |
| [`QL/san-pham`](FE/app/trang-quan-ly/san-pham/page.tsx) | Tra tên, mã vạch, loại, ảnh, nhập và xuất danh mục | [product.service](FE/service/product.service.ts) |
| [`QL/ton-kho`](FE/app/trang-quan-ly/ton-kho/page.tsx) | Giá, tồn, kiểm kê, lô và lịch sử | [stock.service](FE/service/stock.service.ts) |
| [`QL/nhap-hang`](FE/app/trang-quan-ly/nhap-hang/page.tsx) | Lọc phiếu, xem chi tiết, nhận hàng, chốt thiếu, nhập Excel | [import-receipt.service](FE/service/import-receipt.service.ts), [import.service](FE/service/import.service.ts) |
| [`QL/nhap-hang/tao-moi`](FE/app/trang-quan-ly/nhap-hang/tao-moi/page.tsx) | Tạo phiếu hoặc nạp phiếu được phép sửa | [import-receipt.service](FE/service/import-receipt.service.ts), [useProductSearch](FE/hooks/useProductSearch.ts) |
| [`QL/hoa-don`](FE/app/trang-quan-ly/hoa-don/page.tsx) | Tra cứu, lọc, xử lý hóa đơn theo quyền | [receipt.service](FE/service/receipt.service.ts) |
| [`QL/hoa-don/tao-moi`](FE/app/trang-quan-ly/hoa-don/tao-moi/page.tsx) | Quầy bán, giỏ hàng, tiền mặt, QR và in | [useCart](FE/hooks/useCart.ts), [useQRDraft](FE/hooks/useQRDraft.ts) |
| [`QL/hoa-don/[code]`](FE/app/trang-quan-ly/hoa-don/%5Bcode%5D/page.tsx) | Chi tiết hóa đơn theo mã, lắng nghe thanh toán | [useSocket](FE/hooks/useSocket.ts) |
| [`QL/nguoi-dung`](FE/app/trang-quan-ly/nguoi-dung/page.tsx) | Tìm, tạo, cập nhật và khóa tài khoản | [user.service](FE/service/user.service.ts) |
| [`QL/chi-nhanh`](FE/app/trang-quan-ly/chi-nhanh/page.tsx) | Quản trị chi nhánh và cấu hình liên quan | [branch.service](FE/service/branch.service.ts) |

### Cách tổ chức giao diện

- [Layout quản lý](FE/app/trang-quan-ly/layout.tsx) bao các trang bằng lớp kiểm tra đăng nhập, bộ nghe thanh toán toàn cục, thanh bên và tiêu đề. Khi Staff vào trang tổng quan, trang chuyển đến quầy tạo hóa đơn.
- [components/ui](FE/components/ui/) chứa các thành phần giao diện cơ bản. [common](FE/components/common/) và [forms](FE/components/forms/) phục vụ nhiều trang. Những phần có nghiệp vụ riêng nằm trong [receipt](FE/components/receipt/), [stock](FE/components/stock/), [import-receipt](FE/components/import-receipt/) và [dashboard](FE/components/dashboard/).
- [hooks](FE/hooks/) tách trạng thái và tương tác. Ví dụ `useTableData` hỗ trợ bảng, `useDebounce` trì hoãn tìm kiếm, `useProductSearch` tra tên hoặc mã vạch, `useEnterFlow` điều khiển thao tác bàn phím tại quầy. Dự án có TanStack Table, React Hook Form, Zod và Recharts cho bảng, biểu mẫu, kiểm tra dữ liệu và biểu đồ.
- [service](FE/service/) tập trung hàm gọi API và kiểu dữ liệu theo từng nghiệp vụ. [api.service.ts](FE/service/api.service.ts) cung cấp giao diện tương thích với thư viện [fetch](FE/lib/fetch.ts). Khi sửa một trường, kiểm tra cả kiểu TypeScript, dữ liệu gửi đi, validation phía BE và cách hiển thị sau khi tải lại.
- [service-url.ts](FE/constants/service-url.ts) chuẩn hóa đường dẫn API có một hậu tố `/v1`, đồng nhất `localhost` và `127.0.0.1` với host của trang khi phát triển. Lớp fetch gửi cookie, xử lý timeout, chuyển lỗi HTTP thành `FetchError` và xử lý phiên hết hạn trên trang được bảo vệ.

<a id="backend"></a>
## 4. Backend và phiên đăng nhập

### Một yêu cầu đi qua những lớp nào?

[server.js](BE/src/server.js) kết nối [MongoDB](BE/src/config/mongodb.js), cấu hình CORS, JSON, cookie, gắn [router phiên bản 1](BE/src/routes/v1/index.js), sau đó xử lý đường dẫn không tồn tại và lỗi. Socket.IO dùng chung chính sách origin. Tiến trình còn chạy đối soát các đợt nhập bị gián đoạn.

| Lớp | Vai trò | Ví dụ khi tạo hóa đơn |
|---|---|---|
| [routes/v1](BE/src/routes/v1/) | Ánh xạ URL, thứ tự middleware và quyền | `POST /v1/receipt` cho Manager, Staff |
| [middlewares](BE/src/middlewares/) | Xác thực, phạm vi chi nhánh, giới hạn tần suất và tải tệp | Gắn `req.user`, kiểm tra `branchId` |
| [validations](BE/src/validations/) | Joi kiểm tra và chuẩn hóa đầu vào trên các route có gắn validation | Kiểm tra sản phẩm, lượng, phương thức trả tiền |
| [controllers](BE/src/controllers/) | Đọc tham số, gọi service, chọn mã HTTP, lọc phản hồi | `receiptController` hạn chế thông tin giá vốn gửi cho Staff |
| [services](BE/src/services/) | Thực thi quy tắc nghiệp vụ, phối hợp các model và dịch vụ ngoài | `receiptService` tra giá, kiểm tra tồn, lập hóa đơn và ghi biến động |
| [models](BE/src/models/) | Schema, chỉ mục, truy vấn, ghi có điều kiện và tổng hợp | `Receipt` giữ chứng từ, `BranchProduct` phân bổ lô |
| [utils](BE/src/utils/) | Thuật toán và hàm hỗ trợ | [FIFO](BE/src/utils/fifoInventory.js), [ngày giờ](BE/src/utils/dateUtils.js), [đọc Excel](BE/src/utils/excelParser.js) |

Một số quy tắc nằm trực tiếp trong các hàm tĩnh của model. Khi sửa tồn kho hay báo cáo, cần đọc cả service lẫn model. Khi xác định API đang dùng được, bắt đầu từ router đã gắn vào `/v1`.

### Vòng đời của phiên

1. FE gọi `POST /v1/auth/login`. [authService](BE/src/services/authService.js) xác thực tài khoản. [userModel](BE/src/models/userModel.js) dùng bcrypt cho mật khẩu. Nhóm auth và đăng nhập có [giới hạn tần suất](BE/src/middlewares/rateLimitMiddleware.js).
2. [authController](BE/src/controllers/authController.js) đặt cookie `access_token` với `HttpOnly`, đồng thời trả token trong JSON. Cookie có thời hạn 7 ngày. Production dùng `Secure` và `SameSite=None`, môi trường phát triển dùng `SameSite=Lax`.
3. [AuthProvider](FE/contexts/auth-context.tsx) lấy người dùng hiện tại qua `GET /v1/auth/me` và đồng bộ thay đổi đăng nhập, đăng xuất, thông tin người dùng giữa các tab bằng `BroadcastChannel` khi trình duyệt hỗ trợ.
4. Với request được bảo vệ, BE ưu tiên `Authorization: Bearer …` rồi mới đến cookie. Sau khi xác minh JWT, middleware tải lại tài khoản, kiểm tra trạng thái và chi nhánh của Manager/Staff. Việc khóa tài khoản có hiệu lực khi xác thực yêu cầu HTTP tiếp theo.
5. `POST /v1/auth/logout` xóa cookie. [jwt.js](BE/src/config/jwt.js) hiện đặt thời hạn token cố định `7d`. Cả `/auth/refresh` và `/auth/refresh_token` trả `501`. Khi hết phiên, luồng hiện tại yêu cầu đăng nhập lại.

**Cách đọc lỗi**

[Middleware xử lý lỗi](BE/src/middlewares/errorHandlingMiddlewares.js) chuẩn hóa lỗi ứng dụng, lỗi trùng khóa MongoDB và lỗi xác thực dữ liệu. Thường gặp `400` khi dữ liệu sai, `401` khi phiên không hợp lệ, `403` khi thiếu quyền, `404` khi không tìm thấy, `409` khi trạng thái đã thay đổi. Với `409`, tải lại bản ghi trước khi quyết định gửi thao tác mới.

<a id="du-lieu"></a>
## 5. Mô hình dữ liệu MongoDB

Sơ đồ thể hiện **quan hệ nghiệp vụ**. Các dòng sản phẩm, lô, đợt nhập và lần trả hàng được nhúng trong chứng từ cha. Quan hệ qua ObjectId do mã ứng dụng và Mongoose quản lý.

```mermaid
erDiagram
    BRANCH ||--o{ USER : "phân công"
    CATEGORY ||--o{ PRODUCT : "phân loại"
    BRANCH ||--o| BRANCH_PRODUCT : "có kho"
    BRANCH_PRODUCT ||--o{ STOCK_ITEM : "nhúng products"
    PRODUCT ||--o{ STOCK_ITEM : "tham chiếu"
    STOCK_ITEM ||--o{ STOCK_LOT : "nhúng stockLots"
    BRANCH ||--o{ IMPORT_RECEIPT : "nhận"
    IMPORT_RECEIPT ||--o{ RECEIVING_BATCH : "nhúng receivingBatches"
    BRANCH ||--o{ RECEIPT : "bán"
    RECEIPT ||--o{ RETURN_RECORD : "nhúng returns"
    BRANCH ||--o{ STOCK_MOVEMENT : "ghi biến động"
    PRODUCT ||--o{ STOCK_MOVEMENT : "phát sinh"
    PRODUCT ||--o{ PRICE_HISTORY : "đổi giá tại chi nhánh"
    PRODUCT ||--o{ STOCK_ADJUSTMENT : "kiểm kê tại chi nhánh"
```

| Model và mã nguồn | Trường quan trọng | Cách hiểu |
|---|---|---|
| [User](BE/src/models/userModel.js) | `userName`, `password`, `role`, `branchId`, `status` | Tên đăng nhập duy nhất. Admin có thể hoạt động trên nhiều chi nhánh. |
| [Branch](BE/src/models/branchModel.js) | `branchName`, `address`, `contactInfo`, `isDeleted`, `deletedAt` | Chi nhánh có thể có bộ cấu hình PayOS riêng. |
| [Category](BE/src/models/categoryModel.js) | `name`, `status` | Phân nhóm hàng cho tìm kiếm và báo cáo. |
| [Product](BE/src/models/productModel.js) | `barcode`, `categoryId`, `name`, `unit`, `images`, `currentSalePrice`, `status` | Mã vạch duy nhất. Giá dùng tại POS lấy theo chi nhánh. |
| [BranchProduct](BE/src/models/branchProductModel.js) | `branchId` duy nhất, `products[]` | Một tài liệu kho cho mỗi chi nhánh đã có kho. Mỗi dòng có `productId`, `stock`, `salePrice`, `minStock`, `lastImportPrice`, `avgCost`, `stockLots`. |
| [ImportReceipt](BE/src/models/importReceiptModel.js) | `code`, `barcode`, `supplierName`, `listProduct`, `receivingBatches`, `revision` | Phiếu đặt, lịch sử thực nhận và thông tin chốt thiếu. Nhà cung cấp được lưu bằng tên trên phiếu. |
| [Receipt](BE/src/models/receiptModel.js) | `code`, `createdBy`, `listProduct`, `totalAmount`, `paymentInfo`, `returns` | Hóa đơn giữ tên, giá bán, phân bổ lô và chi phí tại thời điểm giao dịch. |
| [StockMovement](BE/src/models/stockMovementModel.js) | `branchId`, `productId`, `qty`, `type`, `refId`, `refCode` | Nhật ký tăng giảm. Số dương là nhập lại kho, số âm là xuất khỏi kho. |
| [StockAdjustment](BE/src/models/stockAdjustmentModel.js) | `previousStock`, `newStock`, `difference`, `reason`, `sourceReceiptCode`, `adjustedBy` | Giải trình chênh lệch kiểm kê và liên kết phiếu nhập nếu có. |
| [PriceHistory](BE/src/models/priceHistoryModel.js) | `oldPrice`, `newPrice`, `avgCostAtChange`, `isBelowCost`, `changedBy`, `changedAt` | Theo dõi thay đổi giá bán và so sánh với vốn tại thời điểm đổi. |

[stockLotSchema.js](BE/src/models/stockLotSchema.js) định nghĩa hai kiểu dữ liệu nhúng. `stockLots[]` giữ số lượng ban đầu và còn lại của lô. `stockAllocations[]` ghi số lượng đã lấy từ từng `lotId` và giá nhập tương ứng trên dòng hóa đơn hoặc dòng trả.

**Phân biệt các mã**

`Product._id` định danh hàng chung. `BranchProduct.products[i]._id` định danh dòng kho dùng cho `PUT /stock/:id`. `ImportReceipt._id` định danh phiếu nhập, còn `batchCode` định danh từng đợt. `Receipt.code` là mã hóa đơn hiển thị, `paymentInfo.orderCode` là mã đối soát PayOS.

<a id="danh-muc"></a>
## 6. Danh mục, chi nhánh và người dùng

### Chuẩn bị một chi nhánh để bán

1. Admin tạo chi nhánh và tài khoản Manager phụ trách. Khi cần thanh toán QR, chuẩn bị cấu hình PayOS của chi nhánh hoặc bộ cấu hình chung trên máy chủ.
2. Admin tạo loại hàng và sản phẩm, khai báo mã vạch, đơn vị, hình ảnh, trạng thái. [productService](BE/src/services/productService.js) xử lý danh mục. [uploadController](BE/src/controllers/uploadController.js) và [cloudinaryService](BE/src/services/cloudinaryService.js) xử lý ảnh.
3. Admin hoặc Manager lập phiếu và nhận hàng vào đúng chi nhánh. Manager kiểm tra giá bán, ngưỡng tồn tối thiểu và trạng thái kinh doanh của từng mặt hàng. Ngưỡng mặc định trong model là 10.
4. Manager tạo tài khoản Staff tại chi nhánh. Staff có thể tìm mặt hàng, kiểm tra đủ số lượng và thu tiền. [productController](BE/src/controllers/productController.js) trả `inStock` khi có dữ liệu tồn, cùng thông tin bán hàng đã lọc cho Staff.

[branchService](BE/src/services/branchService.js) hỗ trợ xóa mềm và khôi phục. Khi xét xóa vĩnh viễn, dịch vụ kiểm tra hóa đơn, phiếu nhập, kho, người dùng và điều chỉnh kho liên quan. [userService](BE/src/services/userService.js) giới hạn Manager khi tạo, sửa hoặc khóa tài khoản, có kiểm tra riêng cho tài khoản quản trị mặc định và việc tự đổi vai trò.

### Ba thao tác liên quan đến tệp

| Nhu cầu | Cách thực hiện | Kết quả |
|---|---|---|
| Tạo hoặc cập nhật danh mục | Admin xem trước `POST /import/preview` rồi gửi `POST /import/products` | [importService](BE/src/services/importService.js) kiểm tra mã, tên, loại, tạo loại còn thiếu và xử lý mã trùng theo `updateExisting`. |
| Nhận hàng tại chi nhánh | Xem trước `POST /import/receipt/preview` rồi gửi `POST /import/receipt` | [importReceiptService](BE/src/services/importReceiptService.js) tạo và nhận phiếu cho sản phẩm đã có. |
| Xuất Excel | Chọn mẫu, danh mục, nhóm hàng, tồn chi nhánh hoặc tồn tổng hợp | [export.service](FE/service/export.service.ts) tải tệp do [exportService](BE/src/services/exportService.js) tạo. |

Các đường dẫn API rút gọn trong tài liệu đều dùng tiền tố `/v1`. Ảnh dùng trường `image`, Excel dùng `file` trong `multipart/form-data`. [Multer](BE/src/middlewares/uploadMiddleware.js) đọc vào bộ nhớ và giới hạn mỗi tệp 5 MiB. Kiểm tra ở middleware còn được áp dụng dù Nginx có giới hạn lớn hơn.

<a id="nhap-hang"></a>
## 7. Đặt hàng và nhận hàng từng đợt

**Một phiếu có thể có nhiều lần giao.** Trên phiếu, `quantity` là lượng đặt. Trong dòng của một đợt, `quantity` là lượng chấp nhận lần này. Cùng một tên trường nhưng khác cấp dữ liệu.

```mermaid
stateDiagram-v2
    [*] --> pending : Lập phiếu
    pending --> cancelled : Hủy trước khi vào kho
    pending --> processing : Ghi đợt
    partially_received --> processing : Ghi thêm hoặc nhận hết
    processing --> pending : Chỉ từ chối và chưa từng nhận
    processing --> partially_received : Đã nhận và còn thiếu
    processing --> completed : Nhận đủ
    partially_received --> completed : Chốt thiếu có lý do
    completed --> [*]
    cancelled --> [*]
```

| Hành động | Điều kiện | Kết quả |
|---|---|---|
| Lập phiếu | Chọn chi nhánh và ít nhất một dòng có lượng nguyên dương, giá nhập không âm | `pending`, lưu giá trị đặt `totalAmount`, chưa tăng kho |
| Sửa phiếu | Đang chờ, chưa có đợt, chưa đánh dấu lỗi | Đổi nội dung đơn, giữ chi nhánh gốc |
| Đổi ngày hẹn | Phiếu mở, chưa lỗi | Cập nhật `expectedDeliveryDate`. Ngày dạng `YYYY-MM-DD` kết thúc lúc 23:59:59.999 giờ Việt Nam |
| Nhận một phần | Có lượng nhận hợp lệ và vẫn thiếu hàng | Tạo đợt, tăng kho theo lượng nhận, chuyển `partially_received` |
| Từ chối hàng | Ghi `rejectedQuantity` và có thể kèm `rejectReason` | Lưu lịch sử, phần bị từ chối vẫn còn thiếu. Nếu đợt đầu chỉ từ chối, phiếu vẫn `pending` nhưng đã khóa sửa toàn phiếu |
| Nhận đủ phần còn lại | Dùng `PATCH /import-receipt/:id/confirm` | Tạo đợt cho lượng còn thiếu của từng dòng theo giá đặt và hoàn tất |
| Chốt thiếu | Chỉ `partially_received`, lý do dài 3–500 ký tự | `completed`, `closedShort=true`, lưu lý do và người chốt, giữ nguyên kho |
| Hủy hoặc đánh dấu lỗi | `pending`, chưa đánh dấu lỗi | Hủy chuyển `cancelled`. Đánh dấu lỗi dùng cờ `isError` riêng |

`isOverdue` được tính khi phiếu mở, chưa lỗi và đã qua ngày hẹn. Truy vấn `GET /v1/import-receipt?overdue=true` lọc nhóm này. Sau khi hàng đã vào kho, nếu phát hiện sai, giữ phiếu gốc và lập điều chỉnh kho.

### Ví dụ gửi một đợt

Giả sử dòng đầu đặt 20 sản phẩm, chưa nhận, phiên bản phiếu đang là 0. Nhà cung cấp giao 12, cửa hàng nhận 10 và từ chối 2. FE gọi `POST /v1/import-receipt/:id/receive-batch` với dữ liệu sau.

```json
{
  "requestId": "b44bb256-9cb6-432f-bd83-956c3c894ae3",
  "revision": 0,
  "items": [
    {
      "lineIndex": 0,
      "quantity": 10,
      "importPrice": 10000,
      "rejectedQuantity": 2,
      "rejectReason": "Bao bì bị rách"
    }
  ],
  "note": "Giao lần đầu"
}
```

Sau đợt này, kho tăng 10, giá trị thực nhận tăng 100.000 đồng. Phiếu còn thiếu **10** vì 2 sản phẩm bị từ chối vẫn nằm trong nghĩa vụ giao hàng. Nếu chỉ giao bù 8 rồi chốt thiếu thì tổng nhận là 18, còn thiếu 2 và phiếu kết thúc.

- `lineIndex` bắt đầu từ 0. Khi cùng sản phẩm xuất hiện trên nhiều dòng, dùng chỉ số dòng để xác định đúng giá và lượng còn thiếu. Chỉ gửi `productId` khi có đúng một dòng khớp. Một đợt không được lặp chỉ số dòng.
- `remainingQuantity = quantity đặt − receivedQuantity`. Số chấp nhận trong đợt không vượt phần còn thiếu. Ít nhất một dòng phải có lượng nhận hoặc từ chối dương. Giá riêng của đợt chỉ áp dụng cho hàng vừa nhận.
- `receivedAmount` cộng giá trị thực nhận của các đợt. `totalAmount` giữ giá trị đặt. Với phiếu hoàn tất cũ chưa có lịch sử đợt, model suy ra lượng và tiền đã nhận từ dữ liệu cũ.
- `revision` và `requestId` là các trường tùy chọn trong validation. Nên gửi phiên bản vừa đọc và một mã duy nhất cho mỗi lần nhận. Nếu mất kết nối, gửi lại cùng mã và nội dung. Mã đã ghi với dữ liệu khác gây xung đột.

### Điều gì xảy ra khi hai người cùng nhận hàng?

[receivingService.js](BE/src/services/receivingService.js) đọc phiếu, kiểm tra quyền và nhận diện đợt gửi lại. Sau đó BE cập nhật có điều kiện theo phiên bản và trạng thái để chỉ một yêu cầu giành quyền xử lý trên cùng bản cũ.

1. Lưu `processingBatch` và chuyển phiếu sang `processing`.
2. Cộng các dòng được chấp nhận vào kho. Mã đợt có dạng `PN001-D01`. Mỗi dòng nhận tạo lô riêng, kể cả khi nhiều dòng trùng sản phẩm.
3. Ghi `StockMovement` loại `import`, với `refId` trỏ về phiếu và `refCode` là mã đợt. ID của dòng nhận đồng thời là khóa ghi sổ, cho phép ghi lại an toàn khi phục hồi.
4. Cập nhật tổng nhận, lịch sử đợt, phiên bản và trạng thái. Khi gặp lỗi, dịch vụ kiểm tra kết quả và cố hoàn tác riêng đợt đang xử lý.
5. Lúc khởi động và mỗi 60 giây, `recoverBatches` tìm phiếu `processing` có đợt tạm và đã ngừng cập nhật hơn 10 phút. Nếu tìm thấy lô tương ứng, dịch vụ bổ sung sổ và hoàn tất. Nếu phải nhập hàng nhưng chưa có lô, dịch vụ dọn bút toán đợt và mở lại phiếu.

Các bước trên ghi vào nhiều tài liệu MongoDB. Cơ chế bảo vệ gồm cập nhật có điều kiện, ghi bù và đối soát. Khi điều tra lỗi giữa chừng, cần xem đồng thời phiếu, lô và sổ biến động.

### Nhập kho từ Excel

FE gửi tệp xem trước, kèm chi nhánh. BE đối chiếu mã vạch với sản phẩm đang kinh doanh, kiểm tra số lượng nguyên dương, giá nhập không âm, giá bán đề xuất dương nếu có. Một mã có nhiều giá bán đề xuất khác nhau sẽ bị báo lỗi.

Nút **Nhập kho** tạo phiếu rồi xác nhận đủ ngay trong một đợt. `importKey` theo chi nhánh giúp lần thử lại tìm đúng phiếu. [importController](BE/src/controllers/importController.js) chỉ cho Manager áp dụng giá đề xuất. Nếu giá chưa áp dụng được, kiểm tra `priceWarnings` và tồn đã ghi trước khi thao tác tiếp.

<a id="ton-kho"></a>
## 8. Kho, FIFO, giá vốn và điều chỉnh

### Số lượng hàng và giá trị hàng

| Đại lượng | Quy tắc |
|---|---|
| Tồn hiện tại `stock` | Khi các lô đã được đối soát, bằng tổng `remainingQuantity` của các lô |
| Xuất hàng | `consumeLots` lấy trước từ lô có `receivedAt` sớm hơn. Dòng bán giữ `stockAllocations` |
| Giá nhập gần nhất | `lastImportPrice` mô tả lần nhập gần nhất |
| Giá vốn bình quân | Khi đủ dữ liệu, lấy tổng giá trị tồn trước nhập cộng giá trị nhập mới, chia cho số lượng sau nhập |
| Giá vốn dòng bán | `saleCost` dùng `Math.round(avgCost × quantity)` nếu bình quân và giá trị lô hợp lệ. Nếu không, lấy chi phí phân bổ FIFO khi tính được |
| Dữ liệu thiếu vốn | `null` thể hiện chưa biết giá. Lô có giá nhập 0 hợp lệ vẫn mang giá 0. Một dòng thiếu vốn có thể khiến tổng vốn hóa đơn là `null` |

### Ví dụ từ lúc nhập đến lúc bán

Tiếp tục ví dụ trên theo phương án nhà cung cấp giao đủ 10 sản phẩm còn thiếu. Giả sử tồn đầu bằng 0, giá đặt 10.000 đồng mỗi đơn vị. Đợt hai cửa hàng đồng ý nhận với giá 20.000 đồng mỗi đơn vị.

| Sự kiện | Lô 1 còn | Lô 2 còn | Tồn | Giá trị liên quan |
|---|---:|---:|---:|---|
| Đặt 20 | 0 | 0 | 0 | Giá trị đặt 200.000 đ |
| Nhận 10 giá 10.000 đ | 10 | 0 | 10 | Thực nhận lũy kế 100.000 đ |
| Nhận 10 giá 20.000 đ | 10 | 10 | 20 | Thực nhận 300.000 đ, bình quân 15.000 đ |
| Bán 12 giá 25.000 đ | 0 | 8 | 8 | Doanh thu 300.000 đ, giá vốn bình quân 180.000 đ, lãi gộp 120.000 đ |

Lượng xuất theo FIFO lấy 10 ở lô đầu và 2 ở lô sau. Tổng giá nhập của các đơn vị được phân bổ là 140.000 đồng. Hóa đơn dùng `weighted-average` trong tình huống này nên ghi 180.000 đồng giá vốn. Khi đối chiếu lãi, đọc `costingMethod` và `costOfGoodsSold` trên dòng bán thay vì tự tính lại từ giá nhập gần nhất.

### Kiểm kê và thay đổi giá

- Manager gửi `PUT /stock/:id` với `stock` là số đếm **thực tế sau kiểm kê**. Ví dụ hệ thống có 8, thực tế 7, gửi `stock=7` và `expectedStock=8`. Nếu số hiện có đã thay đổi, BE có thể trả `409`.
- [branchProductService](BE/src/services/branchProductService.js) tính chênh lệch −1, lưu `StockAdjustment` và ghi `StockMovement` loại `adjustment`. Lý do hỗ trợ gồm kiểm kê, hư hỏng, thất thoát, hết hạn, hàng mẫu và lý do khác.
- Khi có `sourceReceiptCode`, BE kiểm tra phiếu cùng chi nhánh và sản phẩm đã thực nhập. Thao tác đối soát `openingLots` cho tồn đầu kỳ phải tách riêng với thay đổi số lượng.
- Giá bán, ngưỡng tối thiểu, ghi chú, trạng thái có endpoint riêng. Tra `/stock/price-history` khi cần xác định giá trước và sau, người đổi và cờ bán dưới vốn.

**Bảo vệ khi nhiều quầy cùng bán**

Trong [branchProductModel](BE/src/models/branchProductModel.js), `mutateInventory` đọc bản kho, tính lại các dòng rồi chỉ ghi khi mảng sản phẩm vẫn khớp bản đã đọc. Nếu bị thay đổi, hàm thử lại tối đa 10 lượt. Cách này giúp xử lý nhiều sản phẩm trên cùng tài liệu kho, nhưng các quầy của cùng chi nhánh vẫn có thể tranh chấp khi ghi đồng thời.

<a id="ban-hang"></a>
## 9. Bán tại quầy, PayOS, in và trả hàng

### Từ giỏ hàng đến chứng từ

Tại [trang POS](FE/app/trang-quan-ly/hoa-don/tao-moi/page.tsx), nhân viên tìm theo tên hoặc mã vạch, chọn số lượng và hình thức thanh toán. [useProductSearch](FE/hooks/useProductSearch.ts) tra sản phẩm, [useCart](FE/hooks/useCart.ts) quản lý số lượng. Với Staff, hook gọi API kiểm tra đủ hàng trước khi tăng số lượng.

[receiptService](BE/src/services/receiptService.js) kiểm tra lại sản phẩm và dòng kho đang hoạt động, tồn khả dụng, giá bán hợp lệ của chi nhánh, rồi tính tổng trên máy chủ. [Validation tạo hóa đơn](BE/src/validations/receiptValidation.js) hỗ trợ `cash` và `transfer`. Dù schema có giá trị `card`, quy trình tạo hóa đơn hiện tại chỉ nhận hai lựa chọn trên.

### Tiền mặt

1. FE dựng trước nội dung in thông qua [optimistic-print](FE/utils/optimistic-print.ts), gửi `POST /receipt`. Nếu có khai số tiền khách đưa thì số đó phải đủ thanh toán.
2. BE gọi `reserveReceiptItems` để phân bổ lô và trừ tồn, tạo `Receipt` ở trạng thái `completed` cùng giá vốn, sau đó ghi các dòng `sale` âm vào sổ kho.
3. Nếu lưu hóa đơn thất bại, BE cố khôi phục các lô. Nếu đã có hóa đơn nhưng ghi sổ bị lỗi, hóa đơn chuyển `stock_error`. Phải đối soát trước khi bán lại để tránh trừ kho hai lần.
4. Sau phản hồi thành công, FE dùng mã hóa đơn thật để kích hoạt in. [useReceiptPrint](FE/hooks/useReceiptPrint.ts), [fast-print](FE/utils/fast-print.ts) và [print-queue](FE/utils/print-queue.ts) hỗ trợ in, gồm cả phiếu QR. Nếu máy in lỗi, kiểm tra hóa đơn đã tạo trước khi in lại.

### Chuyển khoản QR

```mermaid
sequenceDiagram
    participant Q as Quầy bán
    participant B as Express
    participant D as MongoDB
    participant P as PayOS
    Q->>B: POST /receipt/preview-qr
    B->>P: Tạo yêu cầu thanh toán
    B->>D: Lưu hóa đơn draft
    B-->>Q: QR, orderCode, thời hạn
    opt Xác nhận trước khi tiền về
        Q->>B: POST /receipt/confirm-preview
        B->>D: draft chuyển thành pending
    end
    P->>B: Webhook thanh toán
    B->>B: Xác minh chữ ký, mã và số tiền
    B->>D: Nhận xử lý một lần, ghi paid và processing
    alt Xuất kho và ghi sổ thành công
        B->>D: Lưu phân bổ lô, giá vốn, completed
        B-->>Q: Socket.IO payment:success
    else Gặp lỗi kho
        B->>D: Ghi stock_error, giữ paid
    end
```

- [useQRDraft](FE/hooks/useQRDraft.ts) điều khiển tạo mã, thay đổi giỏ, đếm ngược, xác nhận và hủy bản nháp. Một nháp có thời hạn 15 phút. [receiptModel](BE/src/models/receiptModel.js) có chỉ mục TTL theo `createdAt` chỉ áp dụng cho `draft`. MongoDB có thể dọn nháp sau thời điểm hết hạn.
- [payosService](BE/src/services/payosService.js) kết nối PayOS. BE ưu tiên bộ khóa đầy đủ trên chi nhánh, có thể dùng cấu hình môi trường khi chi nhánh chưa có đủ. API tạo hóa đơn thông thường với `paymentMethod=transfer` cũng có thể tạo hóa đơn `pending` trực tiếp.
- **Xác nhận QR đưa đơn sang chờ thanh toán**. Hàng chỉ được trừ khi BE xác minh tiền về. Webhook có thể đến cả lúc hóa đơn còn `draft`. `GET /receipt/payment-status/:orderCode` cũng có thể cập nhật trạng thái từ PayOS.
- Webhook không dùng phiên đăng nhập của thu ngân. BE xác minh dữ liệu PayOS, đối chiếu mã và chặn số tiền thiếu. `completePaidReceipt` chỉ nhận xử lý hóa đơn `draft` hoặc `pending` chưa thanh toán, chưa lỗi. Điều kiện này hạn chế ghi trùng khi webhook và yêu cầu kiểm tra cùng đến.
- [socketService](BE/src/services/socketService.js) xác minh token lúc kết nối và phát `payment:success` tới phòng `branch:<id>` và `branch:all` của Admin. [socket.service](FE/service/socket.service.ts) kết nối với cookie. [Bộ nghe toàn cục](FE/components/common/global-socket-listener.tsx) nhường trang POS tự xử lý âm thanh và thông báo để tránh lặp.
- Khi `paymentInfo.status=paid` và `status=stock_error`, phải đối soát cả giao dịch tiền và kho. Tránh yêu cầu khách thanh toán thêm chỉ vì quầy chưa thấy thông báo thành công.

### Trả hàng, hủy và xử lý lỗi

| Nhu cầu | Hành vi của hệ thống |
|---|---|
| Bỏ bản nháp QR | `POST /receipt/cancel-preview` cố hủy liên kết PayOS, chỉ xóa nháp khi chưa được thanh toán. |
| Hủy hóa đơn | Manager có thể hủy `pending` hoặc `draft` đủ điều kiện. Hóa đơn đã hoàn tất chuyển sang quy trình trả hàng. |
| Sửa chứng từ đã lập | Route `PATCH /receipt/:id` tồn tại, nhưng service trả `409` để giữ chứng từ gốc. |
| Đánh dấu lỗi hoặc xóa | Chặn đánh dấu lỗi khi đã hoàn tất hoặc đã trả tiền. Xóa thông thường chỉ dành cho hóa đơn đã hủy hoặc đã đánh dấu lỗi. |
| Trả một phần hoặc toàn bộ | Manager chọn hàng trong [hộp thoại trả hàng](FE/components/receipt/return-receipt-dialog.tsx), gửi `POST /receipt/:id/return` với `items` và `reason`. |

Hàm `returnItems` kiểm tra chi nhánh, hóa đơn đã hoàn tất, chưa lỗi và chưa trả hết. BE gộp sản phẩm trùng trong yêu cầu, khóa tạm hóa đơn bằng trạng thái `processing`, trừ đi lượng đã trả trước đó khi xác định phần có thể hoàn. Tiền hoàn dựa trên giá bán gốc. Giá vốn trả được tính theo phân bổ hoặc phần vốn bình quân của dòng bán.

Kết quả gồm bản ghi trong `returns[]` có mã dạng `HD001-TH01`, số lượng đã trả trên dòng, `totalReturnedAmount`, `totalReturnedCostOfGoodsSold` và `returnStatus` từ `none` sang `partial` hoặc `full`. Kho được phục hồi theo phân bổ lô khi có dữ liệu và sổ ghi `return` dương. Luồng này ghi nhận tiền hoàn trên chứng từ, chưa thấy lệnh tự chuyển tiền hoàn qua PayOS trong `returnItems`.

<a id="bao-cao"></a>
## 10. Báo cáo và cách đối soát

[Trang tổng quan](FE/app/trang-quan-ly/page.tsx) gọi nhiều API riêng cho thẻ số liệu, biểu đồ và cảnh báo. [dashboardService](BE/src/services/dashboardService.js) cũng cung cấp `/dashboard/full` để lấy một nhóm dữ liệu cùng lúc. FE gọi doanh thu theo chi nhánh cho Admin. Khi lọc một chi nhánh, tổng sản phẩm dựa trên dòng kho đang hoạt động. Khi xem toàn hệ thống, chỉ tiêu này đếm sản phẩm đang hoạt động trong danh mục.

Các kỳ trong [dateUtils](BE/src/utils/dateUtils.js) gồm `today`, `yesterday`, `week`, `month`, `last_month`, `3month`, `6month`, `year` và `custom`. Đối chiếu mốc ngày theo giờ Việt Nam. Báo cáo bán dựa trên `createdAt` hóa đơn. Giá trị nhập thực tế theo `receivedAt` của từng đợt.

| Chỉ tiêu | Cách tính hoặc phạm vi |
|---|---|
| Doanh thu tổng quan và theo ngày | Lấy hóa đơn `completed`, `isError=false`, cộng `max(0, totalAmount − totalReturnedAmount)` |
| Giá vốn thuần | Với hóa đơn biết vốn, lấy `max(0, totalCostOfGoodsSold − totalReturnedCostOfGoodsSold)` |
| Lãi gộp | Doanh thu thuần của nhóm biết vốn trừ giá vốn thuần của nhóm đó |
| Biên lãi gộp | Lãi gộp chia doanh thu của nhóm biết vốn, tính theo phần trăm khi mẫu số dương |
| Đơn thiếu vốn | `uncostedOrders` giúp nhận ra phần doanh thu chưa đủ dữ liệu để tính lãi |
| Tổng nhập trong kỳ | Chỉ cộng đợt có hàng được chấp nhận trong kỳ, đếm mỗi phiếu một lần trong khoảng lọc. Phiếu hoàn tất cũ chưa có đợt dùng ngày tạo |
| Phiếu đặt và phiếu thực nhận | Thống kê lập phiếu theo ngày tạo có thể khác thống kê nhập thực tế. Một phiếu nhận qua hai tháng đóng góp tiền vào cả hai tháng |

**Vì sao các biểu đồ có thể lệch nhau?** Trong [receiptModel](BE/src/models/receiptModel.js), `getRevenueByDateRange` và `getDailyRevenue` trừ phần trả hàng. Các hàm theo chi nhánh, phương thức thanh toán, sản phẩm và loại hàng vẫn dùng tổng tiền hoặc lượng bán gốc. Vì phần trả được lưu trên hóa đơn, báo cáo thuần của kỳ tạo hóa đơn có thể thay đổi khi khách trả hàng ở kỳ sau.

Ví dụ hóa đơn ở mục 8 bán 12 sản phẩm thu 300.000 đồng. Khách trả 2, được hoàn 50.000 đồng và hoàn vốn 30.000 đồng. Kho tăng từ 8 lên 10. Tổng quan còn 250.000 đồng doanh thu, 150.000 đồng giá vốn, lãi gộp 100.000 đồng. Báo cáo theo phương thức thanh toán vẫn có thể ghi 300.000 đồng.

<a id="api"></a>
## 11. Tra cứu API theo nhóm

Ghép `/v1`, nhóm và đường dẫn trong bảng. Chẳng hạn, nhóm `/stock` với đường dẫn `/movements` tạo thành `GET /v1/stock/movements`. Dấu `/` đứng riêng chỉ gốc của nhóm. Tham số như `:id` cần thay bằng giá trị thực tế. Nhấp tên nhóm để đọc router và thứ tự middleware.

[Router gốc](BE/src/routes/v1/index.js) khai báo thêm `GET /v1/status` và gắn cùng router bán hàng cho `/receipt` lẫn `/receipts`. Bảng liệt kê 132 cặp phương thức và đường dẫn thuộc 12 nhóm, chỉ tính một lần cho hai tên này. Một route được khai báo vẫn chịu ràng buộc về phiên, quyền và trạng thái chứng từ.

| Nhóm | HTTP | Đường dẫn trong nhóm |
|---|---|---|
| [`/auth`](BE/src/routes/v1/authRouter.js) | POST | `/login`, `/logout`, `/refresh`, `/refresh_token` |
| `/auth` | GET | `/me` |
| `/auth` | PATCH | `/change-password` |
| [`/user`](BE/src/routes/v1/userRouter.js) | GET | `/`, `/stats`, `/search`, `/:id` |
| `/user` | POST | `/`, `/bulk-toggle-status` |
| `/user` | PATCH | `/update/:id`, `/toggle-status/:id` |
| [`/branch`](BE/src/routes/v1/branchRouter.js) | GET | `/stats`, `/`, `/search`, `/:id`, `/:id/can-delete` |
| `/branch` | POST | `/`, `/delete-many` |
| `/branch` | PUT | `/:id` |
| `/branch` | DELETE | `/:id`, `/:id/permanent` |
| `/branch` | PATCH | `/:id/restore` |
| [`/stock`](BE/src/routes/v1/stockRouter.js) | GET | `/branch/:branchId/product/:productId/check`, `/branch/:branchId`, `/branch/:branchId/barcode/:barcode`, `/stats`, `/adjustments`, `/movements`, `/price-history`, `/aggregated`, `/product/:productId`, `/branch/:branchId/product/:productId`, `/branch/:branchId/low-stock`, `/` |
| `/stock` | PATCH | `/branch/:branchId/product/:productId/min-stock`, `/:id/note`, `/product/:productId/sale-price`, `/:id/sale-price`, `/:id/min-stock`, `/:id/status` |
| `/stock` | PUT | `/:id` |
| [`/category`](BE/src/routes/v1/categoryRouter.js) | GET | `/stats`, `/`, `/search`, `/:id` |
| `/category` | POST | `/`, `/delete-many` |
| `/category` | PUT | `/:id` |
| `/category` | PATCH | `/:id/status` |
| `/category` | DELETE | `/:id` |
| [`/product`](BE/src/routes/v1/productRouter.js) | GET | `/next-barcode`, `/stats`, `/stats/category`, `/`, `/search`, `/barcode/:barcode`, `/category/:categoryId`, `/:id` |
| `/product` | POST | `/` |
| `/product` | PUT | `/:id` |
| `/product` | DELETE | `/bulk`, `/:id` |
| [`/import-receipt`](BE/src/routes/v1/importReceiptRouter.js) | GET | `/`, `/date-range`, `/total`, `/errors`, `/errors/stats`, `/code/:code`, `/barcode/:barcode`, `/branch/:branchId`, `/stats`, `/:id` |
| `/import-receipt` | POST | `/`, `/:id/receive-batch` |
| `/import-receipt` | PUT | `/:id` |
| `/import-receipt` | PATCH | `/:id/expected-date`, `/:id/close-short`, `/:id/confirm`, `/:id/cancel`, `/:id/mark-error` |
| `/import-receipt` | DELETE | `/errors/:id` |
| [`/receipt`](BE/src/routes/v1/receiptRouter.js) | POST | `/webhook/payos`, `/preview-qr`, `/cancel-preview`, `/confirm-preview`, `/:id/return`, `/delete-many`, `/delete-by-month`, `/` |
| `/receipt` | GET | `/preview-qr/:orderCode`, `/`, `/errors`, `/errors/stats`, `/date-range`, `/revenue`, `/daily-revenue`, `/top-products`, `/stats`, `/payment-status/:orderCode`, `/code/:code`, `/branch/:branchId`, `/:id` |
| `/receipt` | PUT | `/preview-qr/:orderCode` |
| `/receipt` | PATCH | `/:id/mark-error`, `/:id/cancel`, `/:id` |
| `/receipt` | DELETE | `/errors/:id`, `/:id` |
| [`/dashboard`](BE/src/routes/v1/dashboardRouter.js) | GET | `/summary`, `/daily-stats`, `/top-products`, `/least-selling-products`, `/sales-by-category`, `/payment-stats`, `/low-stock`, `/low-stock/:branchId`, `/full`, `/`, `/revenue-by-branch` |
| [`/upload`](BE/src/routes/v1/uploadRouter.js) | POST | `/image` |
| [`/import`](BE/src/routes/v1/importRouter.js) | POST | `/preview`, `/products`, `/receipt/preview`, `/receipt` |
| [`/export`](BE/src/routes/v1/exportRouter.js) | GET | `/products`, `/template`, `/products/by-category`, `/stock/aggregated`, `/stock/branch/:branchId` |

**Tạo nhanh sản phẩm khi lập phiếu nhập**

Khi Admin chọn **Thêm sản phẩm mới** trên [trang tạo phiếu nhập](FE/app/trang-quan-ly/nhap-hang/tao-moi/page.tsx) và đã có chi nhánh đích, hàm xử lý gọi `stockService.createProductWithStock`. [Dịch vụ FE](FE/service/stock.service.ts) gửi `POST /stock/with-product`, nhưng [stockRouter](BE/src/routes/v1/stockRouter.js) chưa đăng ký route này. Yêu cầu có thể trả `404`. Luồng có API đầy đủ là Admin tạo sản phẩm trong danh mục rồi lập phiếu nhập cho mã đã tồn tại.

<a id="van-hanh"></a>
## 12. Cấu hình, chạy cục bộ và triển khai

### Biến môi trường

Dùng [BE/.env.example](BE/.env.example) và [FE/.env.example](FE/.env.example) khi chạy hai ứng dụng riêng. Compose ứng dụng dùng [.env.example](.env.example) làm mẫu cho `.env` tại gốc. Chỉ đặt giá trị thật trong môi trường phù hợp và giữ khóa bí mật ngoài Git. Các biến `NEXT_PUBLIC_*` có thể được đưa vào mã chạy trên trình duyệt.

| Nơi cấu hình | Biến cần biết | Mục đích |
|---|---|---|
| BE | `MONGO_DB_URI`, `DATABASE_NAME` | URI kết nối và tên cơ sở dữ liệu mà Mongoose mở |
| BE | `APP_HOST`, `APP_PORT`, `CLIENT_URL`, `NODE_ENV` | Host, cổng, origin của FE và chế độ chạy |
| BE | `JWT_SECRET` | Ký và xác minh token. Các biến thời hạn và refresh trong mẫu cần đối chiếu với mục 4 |
| BE | `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY` | Thanh toán và xác minh webhook khi dùng cấu hình chung |
| BE | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER` | Lưu ảnh |
| FE | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL`, `NEXT_PUBLIC_APP_URL` | URL REST, Socket.IO và giao diện |
| MongoDB dev | [mongodb-dev/.env.example](mongodb-dev/.env.example) | Cấu hình MongoDB cục bộ. Biến `MONGODB_URI` trong mẫu này khác tên `MONGO_DB_URI` mà BE đọc |

### Chạy riêng FE và BE

Dùng Node.js 22 để thống nhất với hai Dockerfile, npm và một MongoDB dùng riêng cho phát triển. Mở PowerShell tại thư mục gốc. Các lệnh dưới đây dùng lockfile của từng ứng dụng và chỉ tạo tệp môi trường khi chưa có.

```powershell
if (-not (Test-Path BE/.env)) { Copy-Item BE/.env.example BE/.env }
if (-not (Test-Path FE/.env.local)) { Copy-Item FE/.env.example FE/.env.local }
npm ci --prefix BE
npm ci --prefix FE
```

Điền URI và tên database thử nghiệm, khóa JWT riêng và thông tin dịch vụ cần dùng. Một cấu hình local đồng nhất có thể dùng `APP_HOST=127.0.0.1`, `APP_PORT=8081`, `CLIENT_URL=http://127.0.0.1:3000`. FE trỏ API tới `http://127.0.0.1:8081/v1`, Socket tới `http://127.0.0.1:8081` và ứng dụng tới `http://127.0.0.1:3000`.

Nếu sử dụng Docker cho MongoDB, chuẩn bị `mongodb-dev/.env` theo mẫu, xem [init-mongo.js](mongodb-dev/init-mongo.js) và chạy `docker compose -f mongodb-dev/docker-compose.yml up -d`. Cấu hình hiện ánh xạ cổng 27017. Kiểm tra database và thông tin xác thực thực tế trước khi cấu hình BE.

| Thứ tự | Lệnh từ thư mục gốc | Kết quả mong đợi |
|---|---|---|
| 1 | `npm --prefix BE run dev` | BE kết nối MongoDB, khởi động HTTP và Socket.IO |
| 2 | `Invoke-RestMethod http://127.0.0.1:8081/v1/status` | Router phản hồi. Đây là kiểm tra ứng dụng cơ bản, chưa kiểm thử thanh toán hay ghi kho |
| 3 | `npm --prefix FE run dev` ở terminal khác | Mở `http://127.0.0.1:3000/dang-nhap` |
| 4 | Đăng nhập tài khoản thử nghiệm | Kiểm tra `/auth/me`, vai trò, menu và chi nhánh |

**Dữ liệu khởi tạo**

Với database thử nghiệm trống, xem [seedUser.js](BE/src/scripts/seedUser.js) trước khi chạy `node src/scripts/seedUser.js` từ thư mục `BE`. Script có thông tin tài khoản khởi tạo, cần thay mật khẩu sau khi dùng. [seedFullDemo.js](BE/src/scripts/seedFullDemo.js) có thao tác xóa phiếu nhập, hóa đơn và dữ liệu ngoài danh mục mẫu. [seedOrders.js](BE/src/scripts/seedOrders.js) có cờ `--clean` xóa hóa đơn. Chỉ dùng các script tạo dữ liệu mẫu trên database có thể bỏ đi.

### Triển khai

- [BE/Dockerfile](BE/Dockerfile) chạy `node src/server.js` trên cổng 8081. [FE/Dockerfile](FE/Dockerfile) build nhiều giai đoạn và chạy đầu ra `standalone` của [Next.js](FE/next.config.ts) trên cổng 3000. Nếu đổi URL công khai, kiểm tra cả biến lúc build và xây dựng lại FE.
- [docker-compose.yml](docker-compose.yml) dùng mạng ngoài `smartpos-network`. Mạng này cần có trước khi khởi chạy Compose. MongoDB được kết nối qua URI và có cấu hình riêng. Nginx thuộc profile `standalone-proxy`.
- [nginx.conf](nginx/nginx.conf) mô tả hai host cho trang web và API, TLS, chuyển tiếp WebSocket và giới hạn nội dung. Khi cấu hình PayOS cần trỏ webhook tới URL BE công khai đúng đường dẫn `/v1/receipt/webhook/payos` hoặc tên tương đương `/v1/receipts/webhook/payos`.
- [GitHub Actions](.github/workflows/main.yml) nhận push vào `production` hoặc chạy thủ công với điều kiện nhánh production. Quy trình kiểm tra Compose và cú pháp Bash, build thử image của hai dịch vụ rồi triển khai qua SSH. Workflow này chưa khai báo riêng bước `npm test`.
- [vps.sh](deploy/vps.sh) chuẩn bị bản phát hành theo commit, kết hợp [compose.release.yml](deploy/compose.release.yml), build trên VPS, khởi động FE và BE, kiểm tra `/v1/status` và `/` trước khi kích hoạt. Khi thất bại, script có cơ chế thử khởi động bản trước. Việc quay lại bản ứng dụng không tự phục hồi dữ liệu MongoDB.

<a id="kiem-thu"></a>
## 13. Kiểm thử, xử lý sự cố và tài liệu liên quan

### Kiểm tra tự động

Chạy ba lệnh đầu từ gốc dự án và lệnh kiểm tra TypeScript từ thư mục `FE`.

| Lệnh | Phạm vi |
|---|---|
| `npm --prefix BE test` | Chạy từ gốc dự án bằng Node test runner. [fifoInventory.test.js](BE/test/fifoInventory.test.js) kiểm tra lô, giá vốn, đồng thời, nhập từng đợt, gửi lại và hoàn tác. [userPasswordUpdate.test.js](BE/test/userPasswordUpdate.test.js) kiểm tra cập nhật mật khẩu. |
| `npm --prefix FE run lint` | ESLint phía FE |
| `npm --prefix FE run build` | Build Next.js. [Layout gốc](FE/app/layout.tsx) dùng `next/font/google` nên lưu ý kết nối khi tải font. |
| `node ./node_modules/typescript/bin/tsc --noEmit --incremental false` | Chạy **trong thư mục FE** để kiểm tra kiểu mà không xuất tệp. |

Ở mốc mã nguồn ghi đầu tài liệu, đã chạy lại 41 kiểm thử BE, tất cả đều đạt. Kiểm tra TypeScript phía FE cũng đạt. Các kết quả này chưa xác nhận một giao dịch PayOS thật, lệnh in trên thiết bị vật lý hay việc triển khai lên VPS.

### Kịch bản kiểm tra xuyên suốt trên dữ liệu thử nghiệm

| Tình huống | Kết quả cần đối chiếu |
|---|---|
| Admin lập phiếu cho A, Manager B mở phiếu A | Manager B bị từ chối. Kho A chưa đổi khi mới lập phiếu. |
| Nhận đợt đầu rồi gửi lại cùng `requestId` và nội dung | Chỉ một đợt được lưu, lượng tồn và số dòng sổ không tăng thêm. |
| Chỉ từ chối hàng, sau đó nhận một phần và chốt thiếu | Đợt từ chối không tăng tồn. Số lượng thiếu được bảo toàn khi chốt. |
| Hai thu ngân bán cùng đơn vị cuối | Chỉ một giao dịch được phép tiêu thụ đơn vị đó. Kiểm tra tồn, hóa đơn và biến động bán. |
| Webhook và truy vấn tình trạng thanh toán cùng về | Chỉ xuất kho một lần. Kiểm tra `orderCode`, trạng thái trả tiền và trạng thái hóa đơn riêng. |
| Trả hàng hai lần trên cùng hóa đơn | Tổng trả từng sản phẩm không vượt lượng đã bán. Lô phục hồi và doanh thu thuần thay đổi tương ứng. |
| Điều chỉnh gắn phiếu nhập cũ | Phiếu gốc giữ nguyên. Lịch sử kiểm kê có mã nguồn, người chỉnh và chênh lệch. |

### Khi số liệu hoặc màn hình có vấn đề

| Dấu hiệu | Nên kiểm tra trước |
|---|---|
| Đăng nhập xong lại về trang đăng nhập | Cookie `access_token`, host FE/BE, origin, HTTPS và phản hồi `/auth/me` |
| Thấy nút nhưng bị `403` | Vai trò trên router, chi nhánh người dùng, chi nhánh chứng từ và người tạo hóa đơn |
| Nhận hàng bị `409` | Tải lại `revision`, lịch sử đợt và trạng thái. Trước khi tạo mã yêu cầu mới, kiểm tra lần gửi cũ đã vào kho chưa |
| Phiếu nhập kẹt `processing` | Xem thời điểm cập nhật, `processingBatch`, lô, sổ và log `recoverBatches` |
| Khách đã trả tiền, quầy chưa báo | Tra PayOS theo `orderCode`, kiểm tra webhook, `paymentInfo.status`, `status`, sau đó kiểm tra Socket.IO và phòng chi nhánh |
| Doanh thu lệch hoặc thiếu lãi | So sánh chi nhánh, kỳ, trả hàng, `uncostedOrders` và công thức từng báo cáo ở mục 10 |

### Tài liệu đọc thêm

- [Nghiệp vụ SmartPOS](NGHIEP-VU-SMARTPOS.md) và [báo cáo sửa lỗi](BAO-CAO-SUA-LOI-SMARTPOS.md) cung cấp bối cảnh thiết kế và lịch sử thay đổi.
- [Đặc tả nhập từng đợt](DD_Nhap_Hang_Tung_Dot.md), [ảnh quy trình](diagram/Hinh_Nhap_Hang_Tung_Dot.png) và [bản draw.io](diagram/Hinh_Nhap_Hang_Tung_Dot.drawio) phục vụ trao đổi nghiệp vụ.
- [Tài liệu FIFO](BE/FIFO.md) và [sơ đồ dữ liệu MongoDB](diagram/Hinh_2_6_Mo_hinh_du_lieu_MongoDB.drawio) giúp đọc sâu phần kho.

Khi đặc tả và hành vi khác nhau, kiểm tra router, validation, service, model và kiểm thử ở cùng phiên bản. Những điểm cần chú ý nhất là quyền ghi theo chi nhánh, cách tính giá vốn và thời điểm hàng thực sự vào hoặc ra khỏi kho.
