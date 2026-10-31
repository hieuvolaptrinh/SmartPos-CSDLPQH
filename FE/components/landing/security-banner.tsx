import React from "react";
import Image from "next/image";
import { ShieldCheck } from "lucide-react";

export function SecurityBanner() {
  return (
    <section className="py-12 bg-white border-b border-slate-200/80">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4 text-left">
            <div className="w-12 h-12 bg-blue-100/70 border border-blue-200 rounded-xl flex items-center justify-center text-blue-600 shrink-0">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h4 className="font-bold text-slate-900 text-base">
                An ninh dữ liệu &amp; Hạ tầng chuẩn quốc tế
              </h4>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Hệ thống vận hành an toàn trên nền tảng đám mây, tuân thủ nghiêm ngặt các tiêu chuẩn bảo mật dữ liệu tài chính hàng đầu.
              </p>
            </div>
          </div>

          {/* Security badges from payos.vn */}
          <div className="flex items-center gap-6 shrink-0">
            <div className="flex items-center gap-2 bg-white border border-slate-200 px-3.5 py-2 rounded-xl shadow-2xs">
              <Image
                src="/payos/iso.png"
                alt="ISO 27001:2022"
                width={80}
                height={30}
                className="h-7 w-auto object-contain"
              />
              <span className="text-[11px] font-semibold text-slate-700">ISO 27001</span>
            </div>

            <div className="flex items-center gap-2 bg-white border border-slate-200 px-3.5 py-2 rounded-xl shadow-2xs">
              <Image
                src="/payos/soc.png"
                alt="SOC 2 Type II"
                width={70}
                height={30}
                className="h-7 w-auto object-contain"
              />
              <span className="text-[11px] font-semibold text-slate-700">SOC 2</span>
            </div>

            <div className="flex items-center gap-2 bg-white border border-slate-200 px-3.5 py-2 rounded-xl shadow-2xs">
              <Image
                src="/payos/gcp.png"
                alt="Google Cloud Platform"
                width={80}
                height={30}
                className="h-7 w-auto object-contain"
              />
              <span className="text-[11px] font-semibold text-slate-700">Google Cloud</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
