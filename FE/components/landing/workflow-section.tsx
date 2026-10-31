import React from "react";
import { Zap, QrCode, CheckCircle2, ChevronsRight, ChevronsDown } from "lucide-react";

export function WorkflowSection() {
  return (
    <section id="workflow" className="scroll-mt-20 py-16 md:py-24 bg-white border-b border-slate-200/80">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <span className="text-xs font-bold text-blue-600 uppercase tracking-widest bg-blue-50 border border-blue-200 px-3 py-1 rounded-full">
            Quy trình tinh gọn
          </span>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900 mt-3 tracking-tight">
            Vận hành 1 giao dịch chỉ với 3 bước đơn giản
          </h2>
          <p className="text-slate-600 text-sm sm:text-base mt-2">
            Không cần thu ngân cầm điện thoại kiểm tra tin nhắn biến động số dư, không cần khách hàng đọc lại nội dung chuyển khoản.
          </p>
        </div>

        {/* Workflow Container with Dynamic Arrow Connections */}
        <div className="relative">
          <div className="grid lg:grid-cols-11 gap-4 items-stretch">
            {/* Step 1 Card (3 cols) */}
            <div className="lg:col-span-3 bg-slate-50 border border-slate-200 p-7 rounded-2xl shadow-2xs flex flex-col justify-between hover:border-blue-500 hover:shadow-xs transition-all">
              <div>
                <div className="flex items-center justify-between mb-5">
                  <span className="text-3xl font-extrabold text-blue-600">
                    01
                  </span>
                  <span className="text-xs font-semibold bg-white border border-slate-200 px-2.5 py-1 rounded-md text-slate-600">
                    Tạo đơn hàng
                  </span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-2">
                  Lập đơn bán hàng tại quầy
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed mb-4">
                  Thu ngân quét barcode sản phẩm hoặc chọn trên màn hình POS. Hệ thống tính tổng tiền, chiết khấu và tự động tạo đơn.
                </p>
              </div>
              <div className="p-3 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-blue-700 flex items-center gap-2">
                <Zap className="h-4 w-4 text-blue-600 shrink-0" />
                <span>Khởi tạo hóa đơn tức thì &bull; 0.1s hoàn tất</span>
              </div>
            </div>

            {/* Animated Flow Arrow 1 -> 2 (1 col desktop / mobile downward) */}
            <div className="lg:col-span-1 flex flex-col items-center justify-center py-2 lg:py-0">
              {/* Desktop horizontal flow arrow */}
              <div className="hidden lg:flex flex-col items-center justify-center gap-1.5 w-full">
                <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">
                  Tiếp theo
                </span>
                <div className="w-full flex items-center justify-center">
                  <div className="h-0.5 w-8 bg-gradient-to-r from-blue-300 via-blue-600 to-blue-300 rounded-full"></div>
                  <div className="animate-arrow-flow flex items-center -ml-1 text-blue-600">
                    <ChevronsRight className="h-6 w-6 stroke-[2.5]" />
                  </div>
                </div>
              </div>

              {/* Mobile downward flow arrow */}
              <div className="flex lg:hidden items-center justify-center py-2 text-blue-600 animate-pulse">
                <ChevronsDown className="h-6 w-6" />
              </div>
            </div>

            {/* Step 2 Card (3 cols) */}
            <div className="lg:col-span-3 bg-slate-50 border border-slate-200 p-7 rounded-2xl shadow-2xs flex flex-col justify-between hover:border-blue-500 hover:shadow-xs transition-all">
              <div>
                <div className="flex items-center justify-between mb-5">
                  <span className="text-3xl font-extrabold text-blue-600">
                    02
                  </span>
                  <span className="text-xs font-semibold bg-white border border-slate-200 px-2.5 py-1 rounded-md text-slate-600">
                    Quét mã QR
                  </span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-2">
                  Khách quét mã VietQR động
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed mb-4">
                  Mã VietQR hiển thị trực tiếp trên màn hình bán hàng. Khách mở bất kỳ app ngân hàng nào để quét mã, số tiền và nội dung đã điền sẵn 100%.
                </p>
              </div>
              <div className="p-3 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 flex items-center gap-2">
                <QrCode className="h-4 w-4 text-blue-600 shrink-0" />
                <span>Chuẩn Napas 24/7 &bull; Không thể chuyển sai tiền</span>
              </div>
            </div>

            {/* Animated Flow Arrow 2 -> 3 (1 col desktop / mobile downward) */}
            <div className="lg:col-span-1 flex flex-col items-center justify-center py-2 lg:py-0">
              {/* Desktop horizontal flow arrow */}
              <div className="hidden lg:flex flex-col items-center justify-center gap-1.5 w-full">
                <span className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">
                  Tự động
                </span>
                <div className="w-full flex items-center justify-center">
                  <div className="h-0.5 w-8 bg-gradient-to-r from-emerald-300 via-emerald-600 to-emerald-300 rounded-full"></div>
                  <div className="animate-arrow-flow flex items-center -ml-1 text-emerald-600">
                    <ChevronsRight className="h-6 w-6 stroke-[2.5]" />
                  </div>
                </div>
              </div>

              {/* Mobile downward flow arrow */}
              <div className="flex lg:hidden items-center justify-center py-2 text-emerald-600 animate-pulse">
                <ChevronsDown className="h-6 w-6" />
              </div>
            </div>

            {/* Step 3 Card (3 cols) */}
            <div className="lg:col-span-3 bg-slate-50 border border-slate-200 p-7 rounded-2xl shadow-2xs flex flex-col justify-between hover:border-blue-500 hover:shadow-xs transition-all">
              <div>
                <div className="flex items-center justify-between mb-5">
                  <span className="text-3xl font-extrabold text-blue-600">
                    03
                  </span>
                  <span className="text-xs font-semibold bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-md border border-emerald-200">
                    Tự động khớp
                  </span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-2">
                  Webhook khớp tiền &amp; In hóa đơn
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed mb-4">
                  Ngân hàng gửi thông báo, SmartPOS xác nhận giao dịch trong 0.3s, tự động cập nhật trạng thái đơn, trừ kho và in bill nhiệt cho khách.
                </p>
              </div>
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-700 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>Tự động khớp lệnh &bull; Thu ngân rảnh tay 100%</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
