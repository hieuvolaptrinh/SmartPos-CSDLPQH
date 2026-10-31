import React from "react";
import Link from "next/link";
import { ShieldCheck, LogIn, ArrowRight } from "lucide-react";

export function CtaSection() {
  return (
    <section className="py-16 md:py-20 bg-blue-600 text-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="border border-blue-400/50 p-8 sm:p-12 lg:p-14 rounded-2xl flex flex-col lg:flex-row items-center justify-between gap-8 bg-blue-700/40 shadow-lg">
          <div className="max-w-2xl text-left space-y-3">
            <div className="inline-flex items-center gap-2 border border-blue-300/40 bg-blue-500/30 px-3 py-1 rounded-full text-xs tracking-wider">
              <ShieldCheck className="h-4 w-4" />
              <span>Cổng quản trị nội bộ SmartPOS</span>
            </div>
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
              Sẵn sàng tối ưu hóa ca làm việc của bạn?
            </h2>
            <p className="text-blue-100 text-sm sm:text-base leading-relaxed">
              Đăng nhập tài khoản nội bộ để truy cập quầy POS bán hàng, quản lý hóa đơn, kiểm tra tồn kho và theo dõi doanh thu thời gian thực.
            </p>
          </div>

          <div className="flex-shrink-0 flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
            <Link
              href="/dang-nhap"
              className="inline-flex items-center justify-center gap-2.5 h-12 px-8 bg-white text-blue-700 hover:bg-slate-100 font-bold text-sm rounded-xl transition-colors shadow-sm"
            >
              <LogIn className="h-4 w-4" />
              <span>Đăng nhập hệ thống</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
