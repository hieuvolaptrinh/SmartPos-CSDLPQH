"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Percent, QrCode, Wallet, Zap } from "lucide-react";

import terminalBanner from "@/public/images/smartpos-terminal.webp";
import qrBanner from "@/public/images/smartpos-qr.webp";
import retailBanner from "@/public/images/smartpos-retail.webp";

const banners = [
  { src: terminalBanner, alt: "Máy SmartPOS in hóa đơn sau khi thanh toán thành công" },
  { src: qrBanner, alt: "Khách hàng quét mã QR trên máy POS tại quán cà phê" },
  { src: retailBanner, alt: "Biểu đồ doanh số và máy in hóa đơn tại quầy bán lẻ" },
];

export function HeroSection() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: number;
    const schedule = () => {
      window.clearInterval(timer);
      if (!motion.matches) {
        timer = window.setInterval(() => setActive(index => (index + 1) % banners.length), 5000);
      }
    };
    schedule();
    motion.addEventListener("change", schedule);
    return () => {
      window.clearInterval(timer);
      motion.removeEventListener("change", schedule);
    };
  }, []);

  return (
    <section id="demo" aria-label="Giới thiệu SmartPOS" className="relative isolate overflow-hidden border-b border-primary/10 bg-primary/5">
      {banners.map((banner, index) => (
        <Image
          key={banner.src.src}
          src={banner.src}
          alt={banner.alt}
          aria-hidden={active !== index}
          fill
          loading="eager"
          fetchPriority={index === 0 ? "high" : "auto"}
          sizes="100vw"
          className={`object-cover object-[78%_center] lg:object-center transition-opacity duration-700 ease-in-out motion-reduce:transition-none ${active === index ? "opacity-100" : "opacity-0"}`}
        />
      ))}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(110deg,white_0%,rgba(255,255,255,.94)_52%,rgba(255,255,255,.70)_85%,rgba(255,255,255,.35)_100%)] lg:bg-[linear-gradient(90deg,white_0%,rgba(255,255,255,.94)_28%,rgba(255,255,255,.76)_43%,transparent_68%)]" />
      <div className="relative mx-auto max-w-7xl px-4 pt-10 pb-20 sm:px-6 md:pt-16 lg:px-8">
        <div className="max-w-xl space-y-6 text-left lg:w-1/2">
          <h1 className="text-balance text-2xl sm:text-3xl lg:text-[34px] font-bold text-slate-900 leading-[1.25] tracking-tight">
            Biến tài khoản ngân hàng thành
            <span className="text-primary"> Cổng thanh toán &amp; Bán hàng </span>
            tự động không qua trung gian
          </h1>

          <p className="text-base sm:text-md text-slate-600 leading-relaxed font-normal max-w-xl">
            Thanh toán qua mã VietQR động trực tiếp tại quầy, tiền về thẳng tài khoản ngân hàng của bạn theo thời gian thực (0.3s). Không phí quẹt thẻ trung gian, không cần kiểm tra số dư thủ công, tự động trừ kho và in hóa đơn.
          </p>

          {/* CTAs */}
          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
            <Link
              href="/dang-nhap"
              className="inline-flex items-center justify-center gap-2 h-11 px-6 bg-primary hover:bg-primary text-white font-semibold text-sm rounded-lg transition-all shadow-xs group"
            >
              <span>Truy cập hệ thống quản lý</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>

            <a
              href="#channels"
              className="inline-flex items-center justify-center gap-2 h-11 px-5.5 border border-slate-200 hover:border-primary bg-white text-slate-700 hover:text-primary font-medium text-sm rounded-lg transition-colors"
            >
              <QrCode className="h-4 w-4 text-primary" />
              <span>Khám phá các giải pháp</span>
            </a>
          </div>

          {/* 3-Column Stats Showcase (Phong cách chuẩn PayOS: Con số lớn, nhãn mô tả, logo tròn) */}
          <div className="pt-6 border-t border-slate-200/80 grid grid-cols-3 gap-3 sm:gap-6 text-left">
            {/* Cột 1 */}
            <div className="space-y-1.5">
              <p className="text-2xl sm:text-3xl font-semibold text-slate-900 tracking-tight">
                0 VNĐ
              </p>
              <p className="text-xs sm:text-sm text-slate-600 leading-snug">
                Phí quẹt thẻ &amp; thuê máy
              </p>
              <div className="flex items-center gap-1.5 pt-1">
                <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0">
                  <Wallet className="h-3.5 w-3.5" />
                </div>
                <div className="w-6 h-6 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                  <Percent className="h-3.5 w-3.5" />
                </div>
                <span className="text-[11px] sm:text-xs font-semibold text-slate-500 whitespace-nowrap">Tiết kiệm 99%</span>
              </div>
            </div>

            {/* Cột 2 */}
            <div className="space-y-1.5">
              <p className="text-2xl sm:text-3xl font-semibold text-slate-900 tracking-tight">
                0.3 Giây
              </p>
              <p className="text-xs sm:text-sm text-slate-600 leading-snug">
                Tiền về tài khoản tức thì
              </p>
              <div className="flex items-center gap-1 pt-1">
                <div className="w-6 h-6 rounded-full bg-white border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                  <Image src="/banks/VCB.png" alt="VCB" width={20} height={20} className="w-4 h-4 object-contain" />
                </div>
                <div className="w-6 h-6 rounded-full bg-white border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                  <Image src="/banks/MB.png" alt="MB" width={20} height={20} className="w-4 h-4 object-contain" />
                </div>
                <div className="w-6 h-6 rounded-full bg-white border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                  <Image src="/banks/TCB.png" alt="TCB" width={20} height={20} className="w-4 h-4 object-contain" />
                </div>
                <span className="text-[11px] sm:text-xs font-semibold text-slate-500 ml-0.5">+40</span>
              </div>
            </div>

            {/* Cột 3 */}
            <div className="space-y-1.5">
              <p className="text-2xl sm:text-3xl font-semibold text-slate-900 tracking-tight">
                100%
              </p>
              <p className="text-xs sm:text-sm text-slate-600 leading-snug">
                Khớp lệnh &amp; Trừ tồn kho
              </p>
              <div className="flex items-center gap-1.5 pt-1">
                <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center text-white shrink-0">
                  <QrCode className="h-3.5 w-3.5" />
                </div>
                <div className="w-6 h-6 rounded-full bg-slate-900 flex items-center justify-center text-white shrink-0">
                  <Zap className="h-3.5 w-3.5" />
                </div>
                <span className="text-[11px] sm:text-xs font-semibold text-slate-500 whitespace-nowrap">Realtime</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
