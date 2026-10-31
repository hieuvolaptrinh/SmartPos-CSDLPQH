import React from "react";
import Image from "next/image";
import { CheckCircle2 } from "lucide-react";

export function ChannelsSection() {
  return (
    <section id="channels" className="scroll-mt-20 py-16 md:py-24 bg-white border-b border-slate-200/80">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mb-12 text-left">
          <span className="text-xs font-bold text-blue-600 uppercase tracking-widest bg-blue-50 border border-blue-200 px-3 py-1 rounded-full">
            Đa dạng giải pháp
          </span>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900 mt-3 tracking-tight">
            Phù hợp cho mọi mô hình kinh doanh &amp; kênh bán hàng
          </h2>
          <p className="text-slate-600 text-base mt-2">
            Tối ưu hóa quy trình bán lẻ cho điểm bán trực tiếp, theo dõi doanh thu tập trung và quản lý giao dịch từ xa linh hoạt.
          </p>
        </div>

        {/* Flat 3-Column Showcase (Không đóng khung khối box, thoáng đãng và phẳng) */}
        <div className="grid md:grid-cols-3 gap-8 lg:gap-12">
          {/* Channel 1: Tại quầy POS */}
          <div className="flex flex-col justify-between space-y-4">
            <div className="h-48 flex items-center justify-center">
              <Image
                src="/payos/counter.svg"
                alt="Thanh toán tại quầy POS"
                width={320}
                height={200}
                className="max-h-44 w-auto object-contain"
              />
            </div>
            <div className="space-y-2">
              <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-full inline-block">
                Quầy thu ngân (POS)
              </span>
              <h3 className="text-lg font-bold text-slate-900">
                Thanh toán VietQR tại quầy
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Màn hình tự sinh mã VietQR động theo từng hóa đơn. Khách quét là tiền về tài khoản tức thì, tự động in bill và trừ kho trong 0.3s.
              </p>
            </div>
            <ul className="space-y-2 pt-3 border-t border-slate-100 text-xs text-slate-700 font-medium">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-blue-600 shrink-0" />
                <span>Không cần nhân viên soát tin nhắn SMS</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-blue-600 shrink-0" />
                <span>Tự động kích hoạt máy in hóa đơn K80</span>
              </li>
            </ul>
          </div>

          {/* Channel 2: Dashboard Realtime */}
          <div className="flex flex-col justify-between space-y-4">
            <div className="h-48 flex items-center justify-center">
              <Image
                src="/payos/dashboard.svg"
                alt="Dashboard Giám sát Dòng tiền"
                width={320}
                height={200}
                className="max-h-44 w-auto object-contain"
              />
            </div>
            <div className="space-y-2">
              <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-full inline-block">
                Quản lý &amp; Chuỗi cửa hàng
              </span>
              <h3 className="text-lg font-bold text-slate-900">
                Dashboard đối soát Realtime
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Báo cáo doanh thu cập nhật theo từng giây, phân loại rành mạch tiền mặt vs chuyển khoản, chốt ca 1 chạm không lo lệch số sách.
              </p>
            </div>
            <ul className="space-y-2 pt-3 border-t border-slate-100 text-xs text-slate-700 font-medium">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-blue-600 shrink-0" />
                <span>Giám sát doanh thu mọi chi nhánh tức thì</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-blue-600 shrink-0" />
                <span>Xuất báo cáo kế toán Excel chuẩn xác</span>
              </li>
            </ul>
          </div>

          {/* Channel 3: Thanh toán từ xa */}
          <div className="flex flex-col justify-between space-y-4">
            <div className="h-48 flex items-center justify-center">
              <Image
                src="/payos/social.png"
                alt="Bán hàng từ xa & Đa kênh"
                width={320}
                height={200}
                className="max-h-44 w-auto object-contain"
              />
            </div>
            <div className="space-y-2">
              <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-full inline-block">
                Bán hàng Online &amp; Giao hàng
              </span>
              <h3 className="text-lg font-bold text-slate-900">
                Link thanh toán &amp; QR từ xa
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Gửi mã VietQR hoặc link thanh toán qua tin nhắn Zalo, Messenger. Khách chuyển khoản là đơn hàng tự động cập nhật và chuyển sang đóng gói.
              </p>
            </div>
            <ul className="space-y-2 pt-3 border-t border-slate-100 text-xs text-slate-700 font-medium">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-blue-600 shrink-0" />
                <span>Triệt tiêu hoàn toàn nguy cơ nhận bill giả</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-blue-600 shrink-0" />
                <span>Khấu trừ tồn kho tự động sau thanh toán</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
