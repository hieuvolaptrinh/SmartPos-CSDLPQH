import React from "react";
import { Store, QrCode, Package, BarChart3, Users, Layers, Check } from "lucide-react";

export function FeaturesMatrix() {
  return (
    <section id="features" className="scroll-mt-20 py-16 md:py-24 bg-slate-50 border-b border-slate-200/80">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-14 text-center">
          <h2 className="text-center text-balance text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900 tracking-tight">
            Mọi công cụ cần thiết cho vận hành kinh doanh bán lẻ
          </h2>
          <p className="text-slate-600 text-base mt-2">
            Thiết kế trực quan, tốc độ xử lý tức thì, giảm tải tối đa áp lực ca bán hàng cho nhân viên thu ngân và quản trị viên.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Feature 1 */}
          <div className="border border-slate-200/90 p-6 bg-white rounded-2xl hover:border-primary hover:shadow-xs transition-all group">
            <h3 className="mb-2 flex items-center gap-2.5 text-base font-bold text-primary">
              <Store aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span>Quản lý Bán hàng (POS)</span>
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Giao diện bán hàng tốc độ cao, hỗ trợ phím tắt, tìm kiếm sản phẩm qua mã vạch SKU, áp khuyến mại và in hóa đơn tức thì.
            </p>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1.5 text-xs text-slate-500">
              <Check className="h-3.5 w-3.5 text-primary" />
              <span>Tương thích máy in nhiệt K80/K57</span>
            </div>
          </div>

          {/* Feature 2 */}
          <div className="border border-slate-200/90 p-6 bg-white rounded-2xl hover:border-primary hover:shadow-xs transition-all group">
            <h3 className="mb-2 flex items-center gap-2.5 text-base font-bold text-primary">
              <QrCode aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span>Thanh toán VietQR Tự Động</span>
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Tự động sinh mã VietQR động theo đơn, gắn mã tham chiếu duy nhất. Tiền về là hệ thống tự khớp đơn, không cần nhân viên soát tay.
            </p>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1.5 text-xs text-slate-500">
              <Check className="h-3.5 w-3.5 text-primary" />
              <span>Webhook phản hồi 0.3s</span>
            </div>
          </div>

          {/* Feature 3 */}
          <div className="border border-slate-200/90 p-6 bg-white rounded-2xl hover:border-primary hover:shadow-xs transition-all group">
            <h3 className="mb-2 flex items-center gap-2.5 text-base font-bold text-primary">
              <Package aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span>Kiểm soát Kho &amp; Nhập hàng</span>
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Quản lý danh mục nhà cung cấp, tạo phiếu nhập hàng, quản lý giá vốn và tự động cảnh báo khi lượng hàng tồn kho chạm ngưỡng tối thiểu.
            </p>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1.5 text-xs text-slate-500">
              <Check className="h-3.5 w-3.5 text-primary" />
              <span>Trừ kho tức thì sau mỗi bill</span>
            </div>
          </div>

          {/* Feature 4 */}
          <div className="border border-slate-200/90 p-6 bg-white rounded-2xl hover:border-primary hover:shadow-xs transition-all group">
            <h3 className="mb-2 flex items-center gap-2.5 text-base font-bold text-primary">
              <BarChart3 aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span>Báo cáo Doanh thu &amp; Chốt ca</span>
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Tổng hợp doanh số bán lẻ theo ca, ngày, tháng. Phân loại rành mạch tiền mặt, chuyển khoản và thẻ ngân hàng, xuất file Excel nhanh gọn.
            </p>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1.5 text-xs text-slate-500">
              <Check className="h-3.5 w-3.5 text-primary" />
              <span>Biểu đồ thời gian thực trực quan</span>
            </div>
          </div>

          {/* Feature 5 */}
          <div className="border border-slate-200/90 p-6 bg-white rounded-2xl hover:border-primary hover:shadow-xs transition-all group">
            <h3 className="mb-2 flex items-center gap-2.5 text-base font-bold text-primary">
              <Users aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span>Phân quyền Nhân sự &amp; Ca làm việc</span>
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Cấp tài khoản theo vai trò (Quản lý, Thu ngân, Thủ kho). Quản lý phiên làm việc, chống gian lận và lưu lại nhật ký thao tác đầy đủ.
            </p>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1.5 text-xs text-slate-500">
              <Check className="h-3.5 w-3.5 text-primary" />
              <span>Xác thực an toàn cấp doanh nghiệp</span>
            </div>
          </div>

          {/* Feature 6 */}
          <div className="border border-slate-200/90 p-6 bg-white rounded-2xl hover:border-primary hover:shadow-xs transition-all group">
            <h3 className="mb-2 flex items-center gap-2.5 text-base font-bold text-primary">
              <Layers aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span>Kiến trúc Mở &amp; Tích hợp API</span>
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Sẵn sàng kết nối với phần mềm kế toán, hệ thống ERP nội bộ, website bán hàng và thiết bị ngoại vi thông qua bộ API RESTful &amp; WebSocket.
            </p>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1.5 text-xs text-slate-500">
              <Check className="h-3.5 w-3.5 text-primary" />
              <span>SDK &amp; Webhook dễ dàng tích hợp</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
