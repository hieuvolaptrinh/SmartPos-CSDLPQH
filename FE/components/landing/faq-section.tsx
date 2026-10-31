"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

export function FaqSection() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const faqs = [
    {
      q: "SmartPOS có cần đầu tư máy POS quẹt thẻ vật lý hay cọc thiết bị không?",
      a: "Hoàn toàn không. SmartPOS chạy trực tiếp trên máy tính, máy tính bảng hoặc điện thoại thông minh qua trình duyệt web. Khách hàng quét mã VietQR động trực tiếp trên màn hình, tiền về thẳng tài khoản ngân hàng của bạn theo thời gian thực (A2A - Account to Account) mà không phát sinh chi phí mua hay thuê thiết bị quẹt thẻ đắt đỏ.",
    },
    {
      q: "Cơ chế tự động khớp lệnh thanh toán VietQR hoạt động như thế nào?",
      a: "Mỗi hóa đơn tạo ra sẽ kèm theo một mã VietQR động chứa chính xác số tiền và mã hóa đơn tham chiếu duy nhất. Khi khách chuyển khoản, hệ thống ngân hàng bắn webhook về SmartPOS trong 0.3 giây. Hệ thống tự động xác nhận đơn đã thanh toán, trừ tồn kho và lệnh in hóa đơn ngay lập tức, thu ngân không cần kiểm tra số dư điện thoại.",
    },
    {
      q: "Dữ liệu bán hàng và tồn kho đa chi nhánh đồng bộ như thế nào?",
      a: "Tất cả giao dịch bán lẻ, phiếu nhập kho và kiểm kê đều được đồng bộ tức thời qua Socket.IO và cơ sở dữ liệu phân tán. Chủ cửa hàng và các cấp quản lý có thể giám sát doanh số, tồn kho từng mã SKU và hoạt động của từng nhân viên theo thời gian thực.",
    },
    {
      q: "Phân quyền nhân viên có chặt chẽ và bảo vệ dữ liệu doanh nghiệp không?",
      a: "SmartPOS thiết lập phân quyền ma trận nghiêm ngặt: Thu ngân chỉ thấy màn hình bán hàng và chốt ca của mình; Quản lý kho phụ trách xuất nhập; chỉ Quản trị viên mới được quyền xem toàn bộ báo cáo doanh thu, lãi lỗ và thiết lập hệ thống.",
    },
  ];

  return (
    <section id="faq" className="scroll-mt-20 py-16 md:py-24 bg-slate-50 border-b border-slate-200/80">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-xs font-bold text-blue-600 uppercase tracking-widest bg-blue-50 border border-blue-200 px-3 py-1 rounded-full">
            Giải đáp thắc mắc
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-3 tracking-tight">
            Câu hỏi thường gặp về SmartPOS
          </h2>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs divide-y divide-slate-200 overflow-hidden">
          {faqs.map((faq, index) => {
            const isOpen = openFaq === index;
            return (
              <div key={index} className="p-5 sm:p-6">
                <button
                  onClick={() => setOpenFaq(isOpen ? null : index)}
                  className="w-full flex items-center justify-between text-left gap-4 hover:text-blue-600 transition-colors"
                >
                  <span className="font-bold text-base text-slate-900">
                    {faq.q}
                  </span>
                  <span className="p-1.5 border border-slate-200 rounded-lg text-slate-500 flex-shrink-0">
                    {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </span>
                </button>
                {isOpen && (
                  <div className="pt-3 text-sm text-slate-600 leading-relaxed font-normal">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
