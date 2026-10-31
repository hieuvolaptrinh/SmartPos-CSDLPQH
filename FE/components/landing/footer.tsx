import React from "react";
import Image from "next/image";
import Link from "next/link";

export function LandingFooter() {
  return (
    <footer className="bg-slate-900 text-slate-300 border-t border-slate-800 text-sm">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-10 border-b border-slate-800">
          {/* Col 1: Brand & Purpose */}
          <div className="space-y-4 md:col-span-1">
            <div className="bg-white px-2.5 py-1.5 inline-block border border-slate-700 rounded-lg">
              <Image
                src="/logo/smartpos-logo.png"
                alt="SmartPOS"
                width={130}
                height={32}
                className="h-7 w-auto object-contain"
              />
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              SmartPOS Internal Management System. Nền tảng quản lý bán hàng, tồn kho và đối soát thanh toán VietQR tự động không qua trung gian.
            </p>
            <div className="text-xs text-blue-400 font-medium">
              &bull; Status: Tất cả dịch vụ hoạt động bình thường
            </div>
          </div>

          {/* Col 2: Navigation Links */}
          <div className="space-y-3 text-xs">
            <p className="font-bold text-white uppercase tracking-wider">Hệ thống &amp; Phân hệ</p>
            <ul className="space-y-2 text-slate-400">
              <li>
                <Link href="/dang-nhap" className="hover:text-white transition-colors">
                  &bull; Màn hình bán hàng (POS)
                </Link>
              </li>
              <li>
                <Link href="/dang-nhap" className="hover:text-white transition-colors">
                  &bull; Quản lý hóa đơn &amp; Đơn hàng
                </Link>
              </li>
              <li>
                <Link href="/dang-nhap" className="hover:text-white transition-colors">
                  &bull; Quản trị kho &amp; Nhập hàng
                </Link>
              </li>
              <li>
                <Link href="/dang-nhap" className="hover:text-white transition-colors">
                  &bull; Báo cáo doanh thu &amp; Lợi nhuận
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 3: Integrations */}
          <div className="space-y-3 text-xs">
            <p className="font-bold text-white uppercase tracking-wider">Giao thức &amp; Tích hợp</p>
            <ul className="space-y-2 text-slate-400">
              <li>&bull; Cổng thanh toán VietQR Napas 24/7</li>
              <li>&bull; Đồng bộ thời gian thực qua WebSocket</li>
              <li>&bull; Khớp lệnh Webhook Callback</li>
              <li>&bull; RESTful API &amp; JSON Payload</li>
            </ul>
          </div>

          {/* Col 4: Technical Support */}
          <div className="space-y-3 text-xs">
            <p className="font-bold text-white uppercase tracking-wider">Hỗ trợ kỹ thuật</p>
            <div className="text-slate-400 space-y-1.5">
              <p>Bộ phận: Phòng Công nghệ Thông tin</p>
              <p>Hotline nội bộ: 1900 8888 (Nhánh 1)</p>
              <p>Email: support@smartpos.internal</p>
              <p className="text-slate-500 pt-1">Thời gian: 08:00 - 22:00 hàng ngày</p>
            </div>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>
            &copy; {new Date().getFullYear()} SmartPOS System. Lưu hành và sử dụng nội bộ.
          </p>
          <div className="flex items-center gap-4">
            <span>Bảo mật nội bộ</span>
            <span>&bull;</span>
            <span>Phiên bản v2.4.0</span>
            <span>&bull;</span>
            <span>ISO/IEC 27001</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
