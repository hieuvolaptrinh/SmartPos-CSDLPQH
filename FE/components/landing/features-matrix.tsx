import React from "react";
import { Store, QrCode, Package, BarChart3, Users, Layers, Check } from "lucide-react";

export function FeaturesMatrix() {
  return (
    <section id="features" className="scroll-mt-20 py-16 md:py-24 bg-slate-50 border-b border-slate-200/80">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mb-14 text-left">
          <span className="text-xs font-bold text-blue-600 uppercase tracking-widest bg-blue-50 border border-blue-200 px-3 py-1 rounded-full">
            Tính năng toàn diện
          </span>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900 mt-3 tracking-tight">
            Mọi công cụ cần thiết cho vận hành kinh doanh bán lẻ
          </h2>
          <p className="text-slate-600 text-base mt-2">
            Thiết kế trực quan, tốc độ xử lý tức thì, giảm tải tối đa áp lực ca bán hàng cho nhân viên thu ngân và quản trị viên.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Feature 1 */}
          <div className="border border-slate-200/90 p-6 bg-white rounded-2xl hover:border-blue-500 hover:shadow-xs transition-all group">
            <div className="w-11 h-11 bg-blue-50 border border-blue-100 rounded-xl flex items-center justify-center text-blue-600 mb-4 group-hover:bg-blue-600 group-hover:text-white transition-colors">
              <Store className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-2 group-hover:text-blue-600 transition-colors">
              Quản lý Bán hàng (POS)
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Giao diện bán hàng tốc độ cao, hỗ trợ phím tắt, tìm kiếm sản phẩm qua mã vạch SKU, áp khuyến mại và in hóa đơn tức thì.
            </p>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1.5 text-xs text-slate-500">
              <Check className="h-3.5 w-3.5 text-blue-600" />
              <span>Tương thích máy in nhiệt K80/K57</span>
            </div>
          </div>

          {/* Feature 2 */}
          <div className="border border-slate-200/90 p-6 bg-white rounded-2xl hover:border-blue-500 hover:shadow-xs transition-all group">
            <div className="w-11 h-11 bg-blue-50 border border-blue-100 rounded-xl flex items-center justify-center text-blue-600 mb-4 group-hover:bg-blue-600 group-hover:text-white transition-colors">
              <QrCode className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-2 group-hover:text-blue-600 transition-colors">
              Thanh toán VietQR Tự Động
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Tự động sinh mã VietQR động theo đơn, gắn mã tham chiếu duy nhất. Tiền về là hệ thống tự khớp đơn, không cần nhân viên soát tay.
            </p>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1.5 text-xs text-slate-500">
              <Check className="h-3.5 w-3.5 text-blue-600" />
              <span>Webhook phản hồi 0.3s</span>
            </div>
          </div>

          {/* Feature 3 */}
          <div className="border border-slate-200/90 p-6 bg-white rounded-2xl hover:border-blue-500 hover:shadow-xs transition-all group">
            <div className="w-11 h-11 bg-blue-50 border border-blue-100 rounded-xl flex items-center justify-center text-blue-600 mb-4 group-hover:bg-blue-600 group-hover:text-white transition-colors">
              <Package className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-2 group-hover:text-blue-600 transition-colors">
              Kiểm soát Kho &amp; Nhập hàng
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Quản lý danh mục nhà cung cấp, tạo phiếu nhập hàng, quản lý giá vốn và tự động cảnh báo khi lượng hàng tồn kho chạm ngưỡng tối thiểu.
            </p>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1.5 text-xs text-slate-500">
              <Check className="h-3.5 w-3.5 text-blue-600" />
              <span>Trừ kho tức thì sau mỗi bill</span>
            </div>
          </div>

          {/* Feature 4 */}
          <div className="border border-slate-200/90 p-6 bg-white rounded-2xl hover:border-blue-500 hover:shadow-xs transition-all group">
            <div className="w-11 h-11 bg-blue-50 border border-blue-100 rounded-xl flex items-center justify-center text-blue-600 mb-4 group-hover:bg-blue-600 group-hover:text-white transition-colors">
              <BarChart3 className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-2 group-hover:text-blue-600 transition-colors">
              Báo cáo Doanh thu &amp; Chốt ca
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Tổng hợp doanh số bán lẻ theo ca, ngày, tháng. Phân loại rành mạch tiền mặt, chuyển khoản và thẻ ngân hàng, xuất file Excel nhanh gọn.
            </p>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1.5 text-xs text-slate-500">
              <Check className="h-3.5 w-3.5 text-blue-600" />
              <span>Biểu đồ thời gian thực trực quan</span>
            </div>
          </div>

          {/* Feature 5 */}
          <div className="border border-slate-200/90 p-6 bg-white rounded-2xl hover:border-blue-500 hover:shadow-xs transition-all group">
            <div className="w-11 h-11 bg-blue-50 border border-blue-100 rounded-xl flex items-center justify-center text-blue-600 mb-4 group-hover:bg-blue-600 group-hover:text-white transition-colors">
              <Users className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-2 group-hover:text-blue-600 transition-colors">
              Phân quyền Nhân sự &amp; Ca làm việc
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Cấp tài khoản theo vai trò (Quản lý, Thu ngân, Thủ kho). Quản lý phiên làm việc, chống gian lận và lưu lại nhật ký thao tác đầy đủ.
            </p>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1.5 text-xs text-slate-500">
              <Check className="h-3.5 w-3.5 text-blue-600" />
              <span>Xác thực an toàn cấp doanh nghiệp</span>
            </div>
          </div>

          {/* Feature 6 */}
          <div className="border border-slate-200/90 p-6 bg-white rounded-2xl hover:border-blue-500 hover:shadow-xs transition-all group">
            <div className="w-11 h-11 bg-blue-50 border border-blue-100 rounded-xl flex items-center justify-center text-blue-600 mb-4 group-hover:bg-blue-600 group-hover:text-white transition-colors">
              <Layers className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-2 group-hover:text-blue-600 transition-colors">
              Kiến trúc Mở &amp; Tích hợp API
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Sẵn sàng kết nối với phần mềm kế toán, hệ thống ERP nội bộ, website bán hàng và thiết bị ngoại vi thông qua bộ API RESTful &amp; WebSocket.
            </p>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1.5 text-xs text-slate-500">
              <Check className="h-3.5 w-3.5 text-blue-600" />
              <span>SDK &amp; Webhook dễ dàng tích hợp</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
