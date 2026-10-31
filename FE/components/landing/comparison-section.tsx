import React from "react";

export function ComparisonSection() {
  return (
    <section id="compare" className="scroll-mt-20 py-16 md:py-24 bg-white border-b border-slate-200/80">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mb-12 text-left">
          <span className="text-xs font-bold text-blue-600 uppercase tracking-widest bg-blue-50 border border-blue-200 px-3 py-1 rounded-full">
            So sánh hiệu quả
          </span>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900 mt-3 tracking-tight">
            Phương pháp thủ công vs. Giải pháp SmartPOS
          </h2>
          <p className="text-slate-600 text-base mt-2">
            So sánh trực tiếp để thấy rõ lý do vì sao chuyển đổi số khâu bán hàng và thanh toán mang lại hiệu quả vượt trội.
          </p>
        </div>

        <div className="border border-slate-200 bg-white rounded-2xl shadow-2xs overflow-hidden">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-bold text-slate-600 uppercase">
                <th className="p-4.5 border-r border-slate-200 w-1/3">Tiêu chí vận hành</th>
                <th className="p-4.5 border-r border-slate-200 w-1/3 text-slate-500 font-normal">
                  Cách làm cũ (Thủ công / Máy quẹt thẻ)
                </th>
                <th className="p-4.5 w-1/3 bg-blue-50/60 text-blue-700 font-bold">
                  Hệ thống SmartPOS
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr className="hover:bg-slate-50/60">
                <td className="p-4 font-semibold text-slate-900 border-r border-slate-200">
                  Xác nhận khách chuyển khoản
                </td>
                <td className="p-4 text-slate-600 border-r border-slate-200">
                  Thu ngân đợi tin nhắn SMS, chụp màn hình khách, có nguy cơ gặp bill giả hoặc chuyển thiếu tiền.
                </td>
                <td className="p-4 text-slate-900 font-medium bg-blue-50/20">
                  <span className="text-blue-600 font-bold">✓ Tự động 100%:</span> Webhook ngân hàng bắn thẳng về máy POS trong 0.3s, triệt tiêu nguy cơ bill giả.
                </td>
              </tr>

              <tr className="hover:bg-slate-50/60">
                <td className="p-4 font-semibold text-slate-900 border-r border-slate-200">
                  Khớp số tiền &amp; Đơn hàng
                </td>
                <td className="p-4 text-slate-600 border-r border-slate-200">
                  Khách gõ tay số tiền và nội dung, dễ nhầm lẫn số 0 hoặc sai ký tự dẫn tới lệch sổ.
                </td>
                <td className="p-4 text-slate-900 font-medium bg-blue-50/20">
                  <span className="text-blue-600 font-bold">✓ Mã VietQR động:</span> Điền sẵn số tiền chính xác từng đồng và mã tham chiếu đơn hàng.
                </td>
              </tr>

              <tr className="hover:bg-slate-50/60">
                <td className="p-4 font-semibold text-slate-900 border-r border-slate-200">
                  Chốt ca đối soát cuối ngày
                </td>
                <td className="p-4 text-slate-600 border-r border-slate-200">
                  Mất 45 - 60 phút mỗi ca để cộng sổ, kiểm tra sao kê ngân hàng từng món.
                </td>
                <td className="p-4 text-slate-900 font-medium bg-blue-50/20">
                  <span className="text-blue-600 font-bold">✓ 1 Click chốt ca:</span> Doanh số tiền mặt và chuyển khoản đã được hệ thống phân loại sẵn sàng.
                </td>
              </tr>

              <tr className="hover:bg-slate-50/60">
                <td className="p-4 font-semibold text-slate-900 border-r border-slate-200">
                  Quản lý số lượng tồn kho
                </td>
                <td className="p-4 text-slate-600 border-r border-slate-200">
                  Đếm kho định kỳ theo tuần hoặc tháng, dễ thất thoát hàng hóa không rõ nguyên nhân.
                </td>
                <td className="p-4 text-slate-900 font-medium bg-blue-50/20">
                  <span className="text-blue-600 font-bold">✓ Khấu trừ Realtime:</span> Trừ tồn kho ngay khi đơn hàng hoàn tất, cảnh báo khi chạm ngưỡng tối thiểu.
                </td>
              </tr>

              <tr className="hover:bg-slate-50/60">
                <td className="p-4 font-semibold text-slate-900 border-r border-slate-200">
                  Chi phí thiết bị phần cứng
                </td>
                <td className="p-4 text-slate-600 border-r border-slate-200">
                  Tốn tiền mua máy POS quẹt thẻ, phí thuê máy hàng tháng và phí cà thẻ 1.5% - 2.5%.
                </td>
                <td className="p-4 text-slate-900 font-medium bg-blue-50/20">
                  <span className="text-blue-600 font-bold">✓ 0 VNĐ phí máy thẻ:</span> Tận dụng máy tính, tablet hiện có; tiền về thẳng tài khoản ngân hàng.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
