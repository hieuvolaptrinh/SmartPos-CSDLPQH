/**
 * Format số lớn thành dạng rút gọn kiểu Việt Nam (nghìn, triệu, tỷ)
 * @param value - Số cần format
 * @param detailed - Hiển thị chi tiết (ví dụ: "1 tỷ 554 triệu")
 * @returns Chuỗi đã format
 */
export function formatCompactNumber(value: number, detailed: boolean = false): string {
  if (value === 0) return "0";
  
  const absValue = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  
  // >= 1 tỷ
  if (absValue >= 1_000_000_000) {
    const formatted = (absValue / 1_000_000_000).toLocaleString("vi-VN", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    });
    return `${sign}${formatted} tỷ`;
  }
  
  // >= 1 triệu
  if (absValue >= 1_000_000) {
    const formatted = (absValue / 1_000_000).toLocaleString("vi-VN", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    });
    return `${sign}${formatted} triệu`;
  }
  
  // >= 1 nghìn
  if (absValue >= 1_000) {
    const formatted = (absValue / 1_000).toLocaleString("vi-VN", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    });
    return `${sign}${formatted} nghìn`;
  }
  
  return `${sign}${absValue}`;
}

/**
 * Format số thành dạng đầy đủ với đơn vị Việt Nam
 * @param value - Số cần format
 * @returns Chuỗi đã format chi tiết
 */
export function formatDetailedNumber(value: number): string {
  return formatCompactNumber(value, true);
}

/**
 * Format tiền tệ thông minh - rút gọn 1 chữ số thập phân (ví dụ: 188,6 triệu ₫)
 * @param value - Số tiền
 * @returns Chuỗi tiền tệ đã format gọn gàng
 */
export function formatSmartCurrency(value: number): string {
  if (!value || isNaN(value)) return "0 ₫";
  
  const absValue = Math.abs(value);
  const sign = value < 0 ? "-" : "";

  // >= 1 tỷ
  if (absValue >= 1_000_000_000) {
    const formatted = (absValue / 1_000_000_000).toLocaleString("vi-VN", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    });
    return `${sign}${formatted} tỷ ₫`;
  }

  // >= 1 triệu
  if (absValue >= 1_000_000) {
    const formatted = (absValue / 1_000_000).toLocaleString("vi-VN", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    });
    return `${sign}${formatted} triệu ₫`;
  }

  // < 1 triệu (ví dụ 850.000 ₫)
  return `${sign}${new Intl.NumberFormat("vi-VN").format(absValue)} ₫`;
}

/**
 * Format tiền tệ chi tiết hiển thị đầy đủ từng chữ số (ví dụ: 188.603.000 ₫)
 * @param value - Số tiền
 * @returns Chuỗi tiền tệ đầy đủ
 */
export function formatDetailedCurrency(value: number): string {
  if (!value || isNaN(value)) return "0 ₫";
  return `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
}

/**
 * Format số với dấu phân cách hàng nghìn
 * @param value - Số cần format
 * @returns Chuỗi đã format
 */
export function formatNumber(value: number): string {
  return new Intl.NumberFormat("vi-VN").format(value);
}
