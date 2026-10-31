import React from "react";
import Image from "next/image";
import { Check } from "lucide-react";

export function CorePillarsSection() {
  return (
    <section className="py-16 md:py-24 bg-slate-50 border-b border-slate-200/80">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mb-14 text-left">
          <span className="text-xs font-bold text-blue-600 uppercase tracking-widest bg-blue-50 border border-blue-200 px-3 py-1 rounded-full">
            Lợi thế cốt lõi
          </span>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900 mt-3 tracking-tight">
            Vì sao các chuỗi bán lẻ tin tưởng SmartPOS?
          </h2>
          <p className="text-slate-600 text-base mt-2">
            Ứng dụng mô hình công nghệ thanh toán A2A trực tiếp, loại bỏ chi phí rườm rà và tự động hóa toàn diện cho doanh nghiệp.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {/* Pillar 1 with model.svg */}
          <div className="border border-slate-200/90 p-7 bg-white rounded-2xl hover:border-blue-500 transition-colors flex flex-col justify-between group">
            <div>
              <div className="h-28 mb-5 flex items-center justify-center">
                <Image
                  src="/payos/model.svg"
                  alt="Mô hình thanh toán trực tiếp A2A"
                  width={180}
                  height={100}
                  className="h-24 w-auto object-contain"
                />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">
                Tiền về trực tiếp tài khoản (A2A)
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Tiền thanh toán của khách chuyển thẳng vào số tài khoản ngân hàng của chủ cửa hàng theo thời gian thực (0.3 giây), không qua đơn vị trung gian giữ tiền, tạm biệt chu kỳ T+1 hay T+3.
              </p>
            </div>
            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center gap-2 text-xs font-semibold text-blue-600">
              <Check className="h-4 w-4" />
              <span>Chủ động dòng tiền 100% 24/7</span>
            </div>
          </div>

          {/* Pillar 2 with simple.svg */}
          <div className="border border-slate-200/90 p-7 bg-white rounded-2xl hover:border-blue-500 transition-colors flex flex-col justify-between group">
            <div>
              <div className="h-28 mb-5 flex items-center justify-center">
                <Image
                  src="/payos/simple.svg"
                  alt="Vận hành tinh gọn 3 bước"
                  width={180}
                  height={100}
                  className="h-24 w-auto object-contain"
                />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">
                Vận hành tinh gọn &amp; Tiết kiệm 99%
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Không tốn chi phí mua máy POS quẹt thẻ hàng triệu đồng, không mất phí cà thẻ 1.5% - 2.5% cho mỗi đơn hàng. Tối ưu tối đa lợi nhuận ròng cho mỗi điểm bán.
              </p>
            </div>
            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center gap-2 text-xs font-semibold text-blue-600">
              <Check className="h-4 w-4" />
              <span>0đ phí thiết bị &bull; 0đ chiết khấu thẻ</span>
            </div>
          </div>

          {/* Pillar 3 with cashless.svg */}
          <div className="border border-slate-200/90 p-7 bg-white rounded-2xl hover:border-blue-500 transition-colors flex flex-col justify-between group">
            <div>
              <div className="h-28 mb-5 flex items-center justify-center">
                <Image
                  src="/payos/cashless.svg"
                  alt="Thanh toán không tiền mặt tự động"
                  width={180}
                  height={100}
                  className="h-24 w-auto object-contain"
                />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">
                Đối soát tự động &amp; Trừ kho tức thì
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Mã VietQR động chứa chính xác số tiền và mã hóa đơn tham chiếu. Khách quét là webhook ngân hàng xác thực ngay, tự động trừ tồn kho và in bill nhiệt.
              </p>
            </div>
            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center gap-2 text-xs font-semibold text-emerald-600">
              <Check className="h-4 w-4" />
              <span>Triệt tiêu hoàn toàn nguy cơ bill giả</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
