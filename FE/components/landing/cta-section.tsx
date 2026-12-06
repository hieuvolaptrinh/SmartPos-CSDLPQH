import React from "react";
import Link from "next/link";
import { LogIn, ArrowRight } from "lucide-react";

export function CtaSection() {
  return (
    <section className="py-16 md:py-20 bg-primary text-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="p-8  rounded-2xl flex flex-col items-center gap-8 ">
          <div className="text-center space-y-3">
            <h2 className="text-center text-balance text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
              Sẵn sàng tối ưu hóa ca làm việc của bạn?
            </h2>
            <p className="text-white text-sm sm:text-base leading-relaxed">
              Đăng nhập tài khoản nội bộ để truy cập quầy POS bán hàng, quản lý hóa đơn, kiểm tra tồn kho và theo dõi doanh thu thời gian thực.
            </p>
          </div>

          <div className="flex-shrink-0 flex justify-center flex-col sm:flex-row gap-3 w-full lg:w-auto">
            <Link
              href="/dang-nhap"
              className="inline-flex items-center justify-center gap-2.5 h-12 px-8 bg-white text-primary hover:bg-slate-100 font-bold text-sm rounded-xl transition-colors shadow-sm"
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
