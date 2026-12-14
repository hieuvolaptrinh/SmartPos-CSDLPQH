import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, LogIn } from "lucide-react";

export function LandingHeader() {
  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
        {/* Logo */}
        <Link href="/" className="flex items-center shrink-0">
          <Image
            src="/logo/smartpos-logo.png"
            alt="SmartPOS Logo"
            width={140}
            height={36}
            className="h-8 w-auto object-contain"
            priority
          />
        </Link>

        {/* Compact Single-line Navigation Links */}
        <nav className="hidden md:flex items-center gap-6 lg:gap-8 text-sm font-medium text-slate-600 whitespace-nowrap">
          <a href="#channels" className="hover:text-primary transition-colors">
            Giải pháp
          </a>
          <a href="#workflow" className="hover:text-primary transition-colors">
            Quy trình
          </a>
          <a href="#features" className="hover:text-primary transition-colors">
            Tính năng
          </a>
          <a href="#compare" className="hover:text-primary transition-colors">
            So sánh
          </a>
          <a href="#calculator" className="hover:text-primary transition-colors">
            Hiệu quả
          </a>
          <a href="#faq" className="hover:text-primary transition-colors">
            Hỏi đáp
          </a>
        </nav>

        {/* Action Buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 whitespace-nowrap">
          <Link
            href="/dang-nhap"
            className="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-medium text-slate-700 hover:text-primary px-3.5 py-1.5 border border-slate-200 hover:border-primary bg-white rounded-lg transition-colors"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Đăng nhập</span>
          </Link>
          <Link
            href="/dang-nhap"
            className="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold text-white bg-primary hover:bg-primary px-4 py-1.5 rounded-lg transition-colors shadow-xs"
          >
            <span>Vào ca làm việc</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </header>
  );
}
