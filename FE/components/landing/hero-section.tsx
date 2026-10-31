"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowRight,
  Check,
  Copy,
  CheckCircle2,
  QrCode,
  CreditCard,
  Zap,
  RefreshCw,
  Wallet,
  Percent,
} from "lucide-react";

export function HeroSection() {
  const [activeHeroTab, setActiveHeroTab] = useState<"checkout" | "code">("checkout");
  const [codeLanguage, setCodeLanguage] = useState<"ts" | "curl" | "python" | "webhook">("ts");
  const [copied, setCopied] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState<"pending" | "success">("pending");
  const [demoOrdersCount, setDemoOrdersCount] = useState(128);
  const [isSimulating, setIsSimulating] = useState(false);

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSimulatePayment = () => {
    if (paymentStatus === "success" || isSimulating) {
      setPaymentStatus("pending");
      return;
    }
    setIsSimulating(true);
    setTimeout(() => {
      setPaymentStatus("success");
      setIsSimulating(false);
      setDemoOrdersCount((prev) => prev + 1);
      try {
        const audio = new Audio("/audios/success-audio.mp3");
        audio.play().catch(() => {});
      } catch {
        // audio silently ignored if autoplay policy restricts
      }
    }, 700);
  };

  const codeSnippets = {
    ts: `import { SmartPOS } from "@smartpos/sdk";

// Khởi tạo SmartPOS Client
const pos = new SmartPOS({
  branchId: "CN-HOANG-MAI-01",
  apiKey: process.env.SMARTPOS_API_KEY!
});

// Tạo đơn bán hàng & sinh mã VietQR động tức thì
const order = await pos.orders.create({
  orderCode: "HD-8932",
  amount: 190000,
  description: "BAN HANG CA 1",
  items: [
    { name: "Cà phê Latte đặc biệt", quantity: 1, price: 55000 },
    { name: "Trà đào cam sả", quantity: 2, price: 45000 },
    { name: "Bánh Croissant bơ", quantity: 1, price: 45000 }
  ]
});

console.log("VietQR URL:", order.qrCodeUrl);`,
    curl: `curl -X POST https://api.smartpos.vn/v1/orders \\
  -H "Authorization: Bearer sec_live_98ab76cd54" \\
  -H "Content-Type: application/json" \\
  -d '{
    "orderCode": "HD-8932",
    "amount": 190000,
    "description": "BAN HANG CA 1",
    "branchCode": "CN-01",
    "paymentMethod": "VIETQR_NAPAS247"
  }'`,
    python: `from smartpos import SmartPOS

client = SmartPOS(api_key="sec_live_98ab76cd54")

# Tạo hóa đơn và lấy mã VietQR thanh toán
order = client.orders.create(
    order_code="HD-8932",
    amount=190000,
    description="BAN HANG CA 1",
    items=[
        {"name": "Cà phê Latte", "qty": 1, "price": 55000},
        {"name": "Trà đào cam sả", "qty": 2, "price": 45000}
    ]
)

print("Trạng thái:", order.status) # PENDING -> PAID`,
    webhook: `// Webhook Payload nhận từ SmartPOS khi VietQR khớp lệnh
{
  "event": "payment.succeeded",
  "data": {
    "orderCode": "HD-8932",
    "amount": 190000,
    "bankCode": "MB",
    "reference": "FT263059882194",
    "paidAt": "2026-10-31T15:00:00Z",
    "stockDeducted": true,
    "invoicePrinted": true
  }
}`,
  };

  return (
    <section className="relative pt-12 pb-16 md:pt-16 md:pb-24 border-b border-slate-200/80 bg-gradient-to-b from-blue-50/50 via-slate-50/30 to-white overflow-hidden">
      {/* Background Radial Pattern */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f0_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f0_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-35 pointer-events-none" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left Column: Headline & Value Proposition */}
          <div className="lg:col-span-6 space-y-6 text-left">
            <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-bold text-slate-900 leading-[1.25] tracking-tight">
              Biến tài khoản ngân hàng thành <br />
              <span className="text-blue-600">Cổng thanh toán &amp; Bán hàng</span> <br />
              tự động không qua trung gian
            </h1>

            <p className="text-base sm:text-md text-slate-600 leading-relaxed font-normal max-w-xl">
              Thanh toán qua mã VietQR động trực tiếp tại quầy, tiền về thẳng tài khoản ngân hàng của bạn theo thời gian thực (0.3s). Không phí quẹt thẻ trung gian, không cần kiểm tra số dư thủ công, tự động trừ kho và in hóa đơn.
            </p>

            {/* CTAs */}
            <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
              <Link
                href="/dang-nhap"
                className="inline-flex items-center justify-center gap-2 h-11 px-6 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded-lg transition-all shadow-xs group"
              >
                <span>Truy cập hệ thống quản lý</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>

              <a
                href="#channels"
                className="inline-flex items-center justify-center gap-2 h-11 px-5.5 border border-slate-200 hover:border-blue-600 bg-white text-slate-700 hover:text-blue-600 font-medium text-sm rounded-lg transition-colors"
              >
                <QrCode className="h-4 w-4 text-blue-600" />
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
                  <div className="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 shrink-0">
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
                  <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-white shrink-0">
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

          {/* Right Column: Hero Visual Showcase (Soft rounded preview card) */}
          <div id="demo" className="lg:col-span-6">
            <div className="border border-slate-200 bg-white rounded-2xl shadow-sm overflow-hidden">
              {/* Card Navigation Segmented Tabs */}
              <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 bg-blue-600 rounded-full inline-block"></span>
                  <span className="text-xs font-semibold text-slate-700">
                    Mô phỏng thanh toán thông minh
                  </span>
                </div>

                <div className="flex border border-slate-200 bg-white rounded-lg p-0.5 overflow-hidden">
                  <button
                    onClick={() => setActiveHeroTab("checkout")}
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                      activeHeroTab === "checkout"
                        ? "bg-blue-600 text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Thanh toán VietQR
                  </button>
                  <button
                    onClick={() => setActiveHeroTab("code")}
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                      activeHeroTab === "code"
                        ? "bg-blue-600 text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    API &amp; Webhook
                  </button>
                </div>
              </div>

              {/* TAB 1: Sleek VietQR & POS Checkout View */}
              {activeHeroTab === "checkout" && (
                <div className="p-6 bg-white space-y-5">
                  {/* Top status bar inside card */}
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">
                          Hóa đơn #HD-8932
                        </span>
                        <span className="text-[11px] font-semibold bg-blue-50 text-blue-700 px-2.5 py-0.5 rounded-full border border-blue-100">
                          Ca sáng &bull; Quầy 01
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Cửa hàng: Chi nhánh Hoàng Mai
                      </p>
                    </div>

                    {/* Status Indicator */}
                    {paymentStatus === "pending" ? (
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-full">
                        <span className="w-2 h-2 bg-amber-500 rounded-full inline-block animate-ping"></span>
                        <span>Chờ khách quét mã</span>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-300 rounded-full">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Đã thanh toán (0.3s)</span>
                      </div>
                    )}
                  </div>

                  {/* Split: Order Details + Live VietQR */}
                  <div className="grid sm:grid-cols-12 gap-5 items-center">
                    {/* Order breakdown */}
                    <div className="sm:col-span-7 space-y-2.5 text-xs">
                      <div className="border border-slate-200 bg-slate-50/70 p-3.5 rounded-xl space-y-2">
                        <div className="flex justify-between items-center text-slate-700">
                          <span>1x Cà phê Latte đặc biệt</span>
                          <span className="font-semibold text-slate-900">55.000 đ</span>
                        </div>
                        <div className="flex justify-between items-center text-slate-700">
                          <span>2x Trà đào cam sả</span>
                          <span className="font-semibold text-slate-900">90.000 đ</span>
                        </div>
                        <div className="flex justify-between items-center text-slate-700">
                          <span>1x Bánh Croissant bơ</span>
                          <span className="font-semibold text-slate-900">45.000 đ</span>
                        </div>
                        <div className="border-t border-slate-200 pt-2 flex justify-between items-center">
                          <span className="font-semibold text-slate-900">Số tiền thanh toán:</span>
                          <span className="text-blue-600 font-bold text-base">
                            190.000 ₫
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1 text-[11px] text-slate-500">
                        <div className="flex justify-between">
                          <span>Ngân hàng thụ hưởng:</span>
                          <span className="font-semibold text-slate-800">MB Bank (Napas 24/7)</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Số tài khoản:</span>
                          <span className="font-semibold text-slate-800">0988 888 888</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Nội dung chuyển:</span>
                          <span className="font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                            SMARTPOS HD8932
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* VietQR Frame */}
                    <div className="sm:col-span-5 flex flex-col items-center justify-center p-3.5 border border-slate-200 bg-white rounded-xl">
                      <div className="text-[11px] font-bold text-blue-700 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                        <QrCode className="h-3.5 w-3.5" />
                        <span>VietQR &bull; Napas 24/7</span>
                      </div>

                      <div className="p-2 border border-slate-200 bg-white rounded-lg relative overflow-hidden">
                        <QRCodeSVG
                          value="2|99|0988888888|SMARTPOS_RETAIL|HD8932|0|0|190000|THANH TOAN DON HANG HD-8932"
                          size={120}
                          level="M"
                        />
                        {paymentStatus === "success" && (
                          <div className="absolute inset-0 bg-emerald-600/95 flex flex-col items-center justify-center text-white p-2">
                            <CheckCircle2 className="h-9 w-9 text-white mb-1" />
                            <span className="text-[11px] font-bold uppercase text-center">
                              Giao dịch hoàn tất
                            </span>
                          </div>
                        )}
                      </div>

                      <span className="mt-2 text-[11px] text-slate-500 text-center font-medium">
                        Quét bằng App của 40+ Ngân Hàng
                      </span>
                    </div>
                  </div>

                  {/* Interactive Button */}
                  <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <button
                      onClick={handleSimulatePayment}
                      disabled={isSimulating}
                      className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg transition-all shadow-xs ${
                        paymentStatus === "pending"
                          ? "bg-blue-600 hover:bg-blue-700 text-white"
                          : "bg-slate-800 hover:bg-slate-900 text-white"
                      }`}
                    >
                      {isSimulating ? (
                        <>
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          <span>Đang nhận webhook (0.3s)...</span>
                        </>
                      ) : paymentStatus === "pending" ? (
                        <>
                          <CreditCard className="h-3.5 w-3.5" />
                          <span>Bấm để thử nghiệm khách quét mã</span>
                        </>
                      ) : (
                        <>
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Tạo đơn thanh toán mới</span>
                        </>
                      )}
                    </button>

                    <div className="text-xs text-slate-500 flex items-center gap-1.5">
                      <span className="font-bold text-blue-600">{demoOrdersCount}</span>
                      <span>giao dịch tự khớp hôm nay</span>
                    </div>
                  </div>

                  {/* Realtime Toast Notification */}
                  {paymentStatus === "success" && (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg flex items-center justify-between font-medium">
                      <span className="flex items-center gap-1.5">
                        <Check className="h-4 w-4 text-emerald-600" />
                        <span>Đã nhận 190.000₫ từ MBBank &bull; Tự động in hóa đơn #HD-8932</span>
                      </span>
                      <span className="font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">Thành công</span>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: Clean Developer Code View */}
              {activeHeroTab === "code" && (
                <div className="p-6 bg-slate-950 text-slate-100">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
                    <div className="flex gap-1.5">
                      {(
                        [
                          { key: "ts", label: "TypeScript / Node" },
                          { key: "curl", label: "cURL" },
                          { key: "python", label: "Python" },
                          { key: "webhook", label: "Webhook Event" },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.key}
                          onClick={() => setCodeLanguage(tab.key)}
                          className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                            codeLanguage === tab.key
                              ? "bg-blue-600 text-white font-semibold"
                              : "text-slate-400 hover:text-white bg-slate-900 border border-slate-800"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <button
                      onClick={() => handleCopyCode(codeSnippets[codeLanguage])}
                      className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md transition-colors"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          <span className="text-emerald-400">Đã chép</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Sao chép</span>
                        </>
                      )}
                    </button>
                  </div>

                  <pre className="p-4 bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto text-xs font-mono text-blue-200 leading-relaxed max-h-[300px]">
                    <code>{codeSnippets[codeLanguage]}</code>
                  </pre>

                  <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                    <span>Hỗ trợ RESTful API &bull; WebSocket Socket.IO Realtime</span>
                    <Link href="/dang-nhap" className="text-blue-400 hover:underline">
                      Tài liệu API &rarr;
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
