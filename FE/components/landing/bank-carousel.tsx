import React from "react";
import Image from "next/image";

export function BankCarousel() {
  const bankLogos = [
    { name: "Vietcombank", file: "VCB.png" },
    { name: "MB Bank", file: "MB.png" },
    { name: "Techcombank", file: "TCB.png" },
    { name: "BIDV", file: "BIDV.png" },
    { name: "VietinBank", file: "ICB.png" },
    { name: "ACB", file: "ACB.png" },
    { name: "VPBank", file: "VPB.png" },
    { name: "TPBank", file: "TPB.png" },
    { name: "Agribank", file: "VBA.png" },
    { name: "Sacombank", file: "STB.png" },
    { name: "HDBank", file: "HDB.png" },
    { name: "VIB", file: "VIB.png" },
    { name: "OCB", file: "OCB.png" },
    { name: "MSB", file: "MSB.png" },
    { name: "SHB", file: "SHB.png" },
  ];

  return (
    <section className="bg-slate-50 border-b border-slate-200/80 py-8 overflow-hidden">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <p className="text-center text-xs font-semibold text-slate-500 uppercase tracking-widest mb-6">
          Hỗ trợ kết nối thanh toán tự động qua hệ thống Napas 24/7 và hơn 40 ngân hàng tại Việt Nam
        </p>

        {/* Infinite Marquee Strip with edge gradient fade */}
        <div className="relative w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
          <div className="animate-marquee flex items-center gap-4 py-1">
            {/* Render double array for seamless loop */}
            {[...bankLogos, ...bankLogos].map((bank, index) => (
              <div
                key={`${bank.file}-${index}`}
                className="bg-white border border-slate-200/90 rounded-xl px-4 py-2 flex items-center justify-center h-12 w-32 shrink-0 hover:border-blue-500 transition-colors shadow-2xs"
                title={bank.name}
              >
                <Image
                  src={`/banks/${bank.file}`}
                  alt={bank.name}
                  width={100}
                  height={26}
                  className="h-6 w-auto max-w-[95px] object-contain"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
