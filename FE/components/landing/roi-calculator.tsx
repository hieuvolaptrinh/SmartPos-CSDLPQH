"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ArrowRight } from "lucide-react";

export function RoiCalculator() {
  const [ordersPerDay, setOrdersPerDay] = useState(120);

  return (
    <section id="calculator" className="scroll-mt-20 py-16 md:py-24 bg-slate-50 border-b border-slate-200/80">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5 space-y-4 text-left">
            <span className="text-xs font-bold text-blue-600 uppercase tracking-widest bg-blue-50 border border-blue-200 px-3 py-1 rounded-full ">
              Định lượng giá trị vận hành
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-3">
              Doanh nghiệp tiết kiệm được bao nhiêu với SmartPOS?
            </h2>
            <p className="text-slate-600 text-sm leading-relaxed">
              Kéo thanh trượt để ước lượng số giờ làm việc được giải phóng cho thu ngân và chi phí giảm thiểu mỗi tháng khi áp dụng thanh toán số tự động.
            </p>

            <div className="pt-2 space-y-2.5 text-xs text-slate-700">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-blue-600" />
                <span>Cắt giảm 100% thời gian kiểm tra sao kê ngân hàng</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-blue-600" />
                <span>Triệt tiêu hoàn toàn rủi ro khách chuyển sai số tiền</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-blue-600" />
                <span>Tốc độ phục vụ khách hàng nhanh hơn gấp 2.5 lần</span>
              </div>
            </div>
          </div>

          {/* Calculator Box */}
          <div className="lg:col-span-7 bg-white border border-slate-200 p-6 sm:p-8 rounded-2xl shadow-2xs">
            <div className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <label className="text-xs font-bold text-slate-800 uppercase">
                  Số đơn hàng trung bình mỗi ngày:
                </label>
                <span className="text-lg font-bold text-blue-600 bg-blue-50 border border-blue-200 px-3.5 py-1 rounded-lg shadow-2xs">
                  {ordersPerDay} đơn/ngày
                </span>
              </div>

              <input
                type="range"
                min="30"
                max="1000"
                step="10"
                value={ordersPerDay}
                onChange={(e) => setOrdersPerDay(Number(e.target.value))}
                className="w-full h-2 bg-slate-200 appearance-none cursor-pointer accent-blue-600 rounded-full"
              />
              <div className="flex justify-between text-[11px] text-slate-400 mt-1.5">
                <span>30 đơn</span>
                <span>250 đơn</span>
                <span>500 đơn</span>
                <span>1,000+ đơn</span>
              </div>
            </div>

            {/* Calculation Output Cards */}
            <div className="grid sm:grid-cols-3 gap-4 pt-4 border-t border-slate-200">
              <div className="border border-slate-200 p-4 bg-slate-50/60 rounded-xl shadow-2xs">
                <span className="text-[11px] font-semibold text-slate-500 uppercase">
                  Thời gian đối soát tiết kiệm
                </span>
                <p className="text-2xl font-bold text-blue-600 mt-1">
                  {Math.round((ordersPerDay * 0.7 * 30) / 60)} giờ
                </p>
                <span className="text-xs text-slate-500">mỗi tháng cho nhân viên</span>
              </div>

              <div className="border border-slate-200 p-4 bg-slate-50/60 rounded-xl shadow-2xs">
                <span className="text-[11px] font-semibold text-slate-500 uppercase">
                  Giao dịch tự động khớp
                </span>
                <p className="text-2xl font-bold text-slate-900 mt-1">
                  {(ordersPerDay * 30).toLocaleString("vi-VN")}
                </p>
                <span className="text-xs text-slate-500">đơn không cần kiểm tay</span>
              </div>

              <div className="border border-slate-200 p-4 bg-slate-50/60 rounded-xl shadow-2xs">
                <span className="text-[11px] font-semibold text-slate-500 uppercase">
                  Tiết kiệm phí máy quẹt thẻ
                </span>
                <p className="text-2xl font-bold text-emerald-600 mt-1">
                  ~{Math.round((ordersPerDay * 30 * 150000 * 0.015) / 1000000)} triệu
                </p>
                <span className="text-xs text-slate-500">ước tính chi phí/tháng</span>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
              <span className="text-xs text-slate-500">
                * Ước tính dựa trên quy mô điểm bán F&amp;B và bán lẻ tiêu chuẩn.
              </span>
              <Link
                href="/dang-nhap"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-lg transition-colors shadow-xs"
              >
                <span>Trải nghiệm ngay</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
