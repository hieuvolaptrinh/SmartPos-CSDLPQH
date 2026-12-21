import { createHash } from "node:crypto";
import { Branch } from "../models/branchModel.js";
import { Product } from "../models/productModel.js";
import { Receipt } from "../models/receiptModel.js";
import { ImportReceipt } from "../models/importReceiptModel.js";
import { BranchProduct } from "../models/branchProductModel.js";
import { Supplier } from "../models/supplierModel.js";
import { EMBEDDING_MODEL } from "../config/gemini.js";

const VN_OFFSET = 7 * 3600000;
const DAY = 86400000;
const TIMEZONE = "Asia/Ho_Chi_Minh";

export const vnDay = (date) => new Date(new Date(date).getTime() + VN_OFFSET).toISOString().slice(0, 10);
const shiftDay = (day, amount) => new Date(Date.parse(day + "T00:00:00Z") + amount * DAY).toISOString().slice(0, 10);
const shiftMonth = (month, amount) => {
  const [year, index] = month.split("-").map(Number);
  return new Date(Date.UTC(year, index - 1 + amount, 1)).toISOString().slice(0, 7);
};
const monthLabel = (month) => `tháng ${Number(month.slice(5))}/${month.slice(0, 4)}`;
const dayLabel = (day) => day.split("-").reverse().join("/");
const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const sum = (rows, field) => rows.reduce((total, row) => total + (row[field] || 0), 0);
const percent = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

// Same definitions as the dashboard: profit only counts orders whose cost is known.
function salesMetrics(rows) {
  const revenue = sum(rows, "revenue");
  const cost = sum(rows, "cost");
  const costedRevenue = sum(rows, "costedRevenue");
  const orders = sum(rows, "orders");
  return {
    doanh_thu: Math.round(revenue),
    gia_von_hang_ban: Math.round(cost),
    loi_nhuan_gop: Math.round(costedRevenue - cost),
    ty_suat_loi_nhuan_gop_phan_tram: percent(costedRevenue - cost, costedRevenue),
    so_don_hoan_thanh: orders,
    gia_tri_don_trung_binh: orders ? Math.round(revenue / orders) : 0,
    so_don_chua_co_gia_von: sum(rows, "uncostedOrders"),
  };
}

function payments(rows) {
  return {
    tien_mat: Math.round(sum(rows, "cash")),
    chuyen_khoan: Math.round(sum(rows, "transfer")),
    the: Math.round(sum(rows, "card")),
  };
}

// `candidates` are the products the scope sells, so unsold ones rank as slowest with 0,
// as Receipt.getLeastSellingProducts does for the dashboard.
function topProducts(rows, catalog, limit, candidates = null) {
  const totals = new Map();
  for (const row of rows) {
    const item = totals.get(row.productId) || { productId: row.productId, name: row.name, quantity: 0, revenue: 0, cost: 0, costedRevenue: 0 };
    for (const field of ["quantity", "revenue", "cost", "costedRevenue"]) item[field] += row[field] || 0;
    totals.set(row.productId, item);
  }
  const view = (item) => ({
    san_pham: catalog.get(item.productId)?.name || item.name,
    ma: catalog.get(item.productId)?.barcode || "",
    danh_muc: catalog.get(item.productId)?.category || "",
    so_luong_ban: item.quantity,
    doanh_thu: Math.round(item.revenue),
    loi_nhuan_gop: Math.round(item.costedRevenue - item.cost),
  });
  const sorted = [...totals.values()].sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue || order(a.productId, b.productId));
  const zero = (productId) => ({ productId, name: catalog.get(productId)?.name || "", quantity: 0, revenue: 0, cost: 0, costedRevenue: 0 });
  const slowest = candidates
    ? [...candidates].map((productId) => totals.get(productId) || zero(productId))
      .sort((a, b) => a.quantity - b.quantity || a.revenue - b.revenue || order(a.productId, b.productId)).slice(0, 10)
    : [];
  const categories = new Map();
  for (const item of sorted) {
    const name = catalog.get(item.productId)?.category || "Chưa phân loại";
    const entry = categories.get(name) || { danh_muc: name, so_luong_ban: 0, doanh_thu: 0 };
    entry.so_luong_ban += item.quantity;
    entry.doanh_thu += Math.round(item.revenue);
    categories.set(name, entry);
  }
  return {
    so_san_pham_co_ban: sorted.length,
    ban_chay_nhat: sorted.slice(0, limit).map(view),
    ban_cham_nhat: slowest.map(view),
    theo_danh_muc: [...categories.values()].sort((a, b) => b.doanh_thu - a.doanh_thu),
  };
}

// Purchases: a delivery counts in the period it was received; legacy receipts count once at creation.
function deliveries(receipt) {
  if (receipt.isError || !["completed", "partially_received", "processing"].includes(receipt.status)) return [];
  const batches = receipt.receivingBatches || [];
  if (batches.length) {
    return batches.filter((batch) => batch.items?.some((item) => item.quantity > 0))
      .map((batch) => ({ day: vnDay(batch.receivedAt), amount: batch.batchTotalAmount || 0 }));
  }
  return receipt.status === "completed"
    ? [{ day: vnDay(receipt.createdAt), amount: receipt.receivedAmount ?? receipt.totalAmount }]
    : [];
}

const waitingAmount = (receipt) => (["pending", "partially_received", "processing"].includes(receipt.status)
  ? receipt.listProduct.reduce((total, line) => total + (line.quantity - (line.receivedQuantity ?? 0)) * line.importPrice, 0)
  : 0);

function importMetrics(receipts, inPeriod) {
  const valid = receipts.filter((receipt) => !receipt.isError && receipt.status !== "cancelled");
  const ordered = valid.filter((receipt) => inPeriod(vnDay(receipt.createdAt)));
  return {
    so_phieu_nhap_lap_trong_ky: ordered.length,
    tien_dat_hang: Math.round(sum(ordered, "totalAmount")),
    tien_thuc_nhap_kho: Math.round(valid.flatMap(deliveries).filter((item) => inPeriod(item.day))
      .reduce((total, item) => total + item.amount, 0)),
  };
}

// `text` (title + figures) is what the model reads. Only `title` and `keywords` are embedded:
// retrieval matches topics, periods and names, so changed figures never need a new embedding.
export function makeChunk(type, scope, period, title, data, keywords = []) {
  const text = `${title}\n${JSON.stringify(data)}`;
  const embedText = [title, ...new Set(keywords.filter(Boolean))].join("\n").slice(0, 1500);
  const digest = (value) => createHash("sha256").update(value).digest("hex");
  return {
    key: `${type}|${scope.id}|${period}`,
    type,
    scope: scope.id,
    branchName: scope.branch ? scope.name : "",
    period,
    title,
    data,
    text,
    embedText,
    hash: digest(text),
    // The model name is part of the hash so that switching models re-embeds everything.
    embedHash: digest(EMBEDDING_MODEL + "\n" + embedText),
  };
}

// Pure: turns the facts read from MongoDB into the full set of chunks that should exist.
export function buildChunks(facts, now = new Date()) {
  const today = vnDay(now);
  const month = today.slice(0, 7);
  const scopes = [
    { id: "all", name: "toàn hệ thống (tất cả chi nhánh)", branch: false },
    ...facts.branches.map((branch) => ({ id: branch.id, name: branch.name, branch: true })),
  ];
  const branchNames = new Map([
    ...(facts.closedBranches || []).map((branch) => [branch.id, `${branch.name} (đã ngừng hoạt động)`]),
    ...facts.branches.map((branch) => [branch.id, branch.name]),
  ]);
  const chunks = [];

  chunks.push(makeChunk("guide", { id: "public", name: "" }, "", "Cách SmartPOS tính doanh thu, giá vốn, lợi nhuận và tiền nhập hàng", {
    doanh_thu: "Tổng tiền các hóa đơn bán đã hoàn thành, đã trừ tiền hàng khách trả lại. Không tính hóa đơn hủy, hóa đơn nháp và hóa đơn lỗi.",
    gia_von_hang_ban: "Giá nhập của số hàng đã bán, tính theo lô nhập trước xuất trước (FIFO), đã trừ phần hàng trả lại.",
    loi_nhuan_gop: "Doanh thu trừ giá vốn hàng bán, chỉ tính trên các đơn đã có giá vốn. Chưa trừ chi phí vận hành như lương, mặt bằng.",
    ty_suat_loi_nhuan_gop: "Lợi nhuận gộp chia cho doanh thu của các đơn đã có giá vốn.",
    tien_thuc_nhap_kho: "Tiền hàng đã thực nhận từ nhà cung cấp theo từng đợt giao, tính vào ngày nhận.",
    tien_dat_hang: "Giá trị các phiếu nhập được lập trong kỳ, không tính phiếu hủy và phiếu lỗi.",
    luu_y: "Số liệu là bản chụp tại lần đồng bộ gần nhất. Bấm Đồng bộ để cập nhật.",
  }));

  for (const scope of scopes) {
    const mine = (row) => !scope.branch || row.branchId === scope.id;
    const sales = facts.salesDaily.filter(mine);
    const productSales = facts.productSales.filter(mine);
    const imports = facts.imports.filter(mine);
    // Branch names usually already start with "Chi nhánh".
    const where = !scope.branch || /^chi nhánh/i.test(scope.name) ? scope.name : `chi nhánh ${scope.name}`;
    const between = (from, to) => (row) => row.day >= from && row.day <= to;

    // Products this scope sells, for the slow-seller list.
    const candidates = new Set(scope.branch
      ? facts.inventory.filter((row) => row.branchId === scope.id).flatMap((row) => row.products.map((item) => item.productId))
      : [...facts.catalog.entries()].filter(([, product]) => product.active).map(([id]) => id));

    // Rolling periods, so "hôm nay" or "tháng này" needs no date arithmetic from the model.
    const weekStart = shiftDay(today, -((new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7));
    const lastMonth = shiftMonth(month, -1);
    const rolling = [
      ["hom_nay", `hôm nay ${dayLabel(today)}`, today, today],
      ["hom_qua", `hôm qua ${dayLabel(shiftDay(today, -1))}`, shiftDay(today, -1), shiftDay(today, -1)],
      ["tuan_nay", `tuần này từ ${dayLabel(weekStart)}`, weekStart, today],
      ["bay_ngay_gan_nhat", `7 ngày gần nhất từ ${dayLabel(shiftDay(today, -6))}`, shiftDay(today, -6), today],
      ["thang_nay", monthLabel(month), month + "-01", month + "-31"],
      ["thang_truoc", monthLabel(lastMonth), lastMonth + "-01", lastMonth + "-31"],
      ["nam_nay", `năm ${today.slice(0, 4)}`, today.slice(0, 4) + "-01-01", today.slice(0, 4) + "-12-31"],
      ["toan_thoi_gian", "từ trước đến nay", "0000-01-01", "9999-12-31"],
    ];
    const overview = { ngay_tinh: dayLabel(today) };
    for (const [key, label, from, to] of rolling) {
      overview[key] = {
        ky: label,
        ...salesMetrics(sales.filter(between(from, to))),
        ...importMetrics(imports, (day) => day >= from && day <= to),
      };
    }
    chunks.push(makeChunk("overview", scope, "", `Tổng quan doanh thu, lợi nhuận, đơn hàng và nhập hàng của ${where}: hôm nay, hôm qua, tuần này, tháng này, tháng trước, năm nay`, overview));

    const liveImports = imports.filter((r) => !r.isError && r.status !== "cancelled");
    const importDays = [...liveImports.map((r) => vnDay(r.createdAt)), ...liveImports.flatMap(deliveries).map((d) => d.day)];
    const months = new Set([month, ...sales.map((row) => row.day.slice(0, 7)), ...importDays.map((day) => day.slice(0, 7))]);
    for (const period of [...months].sort()) {
      const rows = sales.filter((row) => row.day.startsWith(period));
      const before = salesMetrics(sales.filter((row) => row.day.startsWith(shiftMonth(period, -1))));
      const metrics = salesMetrics(rows);
      const summary = {
        ky: monthLabel(period),
        pham_vi: where,
        ...metrics,
        thanh_toan: payments(rows),
        ghi_chu_thanh_toan: "Tiền theo phương thức thanh toán đã trừ hàng trả lại, nên có thể thấp hơn biểu đồ thanh toán trên dashboard (biểu đồ đó chưa trừ).",
        ...importMetrics(imports, (day) => day.startsWith(period)),
        so_voi_thang_truoc: {
          doanh_thu_thang_truoc: before.doanh_thu,
          loi_nhuan_gop_thang_truoc: before.loi_nhuan_gop,
          thay_doi_doanh_thu_phan_tram: before.doanh_thu ? percent(metrics.doanh_thu - before.doanh_thu, before.doanh_thu) : null,
        },
      };
      const branchKeywords = scope.branch ? [] : ["so sánh các chi nhánh", ...facts.branches.map((branch) => branch.name)];
      if (!scope.branch) {
        const ids = new Set([...facts.branches.map((branch) => branch.id), ...rows.map((row) => row.branchId)]);
        summary.theo_chi_nhanh = [...ids].map((id) => {
          const item = salesMetrics(rows.filter((row) => row.branchId === id));
          return { chi_nhanh: branchNames.get(id) || "Chi nhánh đã xóa", doanh_thu: item.doanh_thu, loi_nhuan_gop: item.loi_nhuan_gop, so_don_hoan_thanh: item.so_don_hoan_thanh };
        }).sort((a, b) => b.doanh_thu - a.doanh_thu || order(a.chi_nhanh, b.chi_nhanh));
      }
      chunks.push(makeChunk("month", scope, period, `Doanh thu, lợi nhuận, đơn hàng, thanh toán và nhập hàng ${monthLabel(period)} của ${where}`, summary, branchKeywords));

      if (rows.length) {
        const byDay = new Map();
        for (const row of rows) byDay.set(row.day, [...(byDay.get(row.day) || []), row]);
        const days = [...byDay.entries()].sort().map(([day, list]) => {
          const item = salesMetrics(list);
          return { ngay: dayLabel(day), doanh_thu: item.doanh_thu, loi_nhuan_gop: item.loi_nhuan_gop, so_don_hoan_thanh: item.so_don_hoan_thanh };
        });
        const ranked = [...days].sort((a, b) => b.doanh_thu - a.doanh_thu);
        chunks.push(makeChunk("daily", scope, period, `Doanh thu và lợi nhuận từng ngày trong ${monthLabel(period)} của ${where}`, {
          ky: monthLabel(period), pham_vi: where, ngay_doanh_thu_cao_nhat: ranked[0], ngay_doanh_thu_thap_nhat: ranked.at(-1),
          ghi_chu: "Ngày không có trong danh sách là ngày không có đơn hoàn thành.", theo_ngay: days,
        }));
      }

      const sold = productSales.filter((row) => row.month === period);
      if (sold.length || period === month) {
        const top = topProducts(sold, facts.catalog, 15, candidates);
        chunks.push(makeChunk("products", scope, period, `Sản phẩm bán chạy, bán chậm và doanh thu theo danh mục ${monthLabel(period)} của ${where}`, {
          ky: monthLabel(period), pham_vi: where,
          ghi_chu: "Số lượng và doanh thu sản phẩm chưa trừ hàng trả lại. ban_cham_nhat gồm cả sản phẩm đang kinh doanh nhưng không bán được cái nào (số lượng 0).", ...top,
        }, [...top.ban_chay_nhat.map((item) => item.san_pham), ...top.theo_danh_muc.map((item) => item.danh_muc)]));
      }
    }

    const years = new Set([today.slice(0, 4), ...sales.map((row) => row.day.slice(0, 4)), ...importDays.map((day) => day.slice(0, 4))]);
    for (const year of [...years].sort()) {
      const rows = sales.filter((row) => row.day.startsWith(year));
      const byMonth = [...new Set(rows.map((row) => row.day.slice(0, 7)))].sort().map((period) => {
        const item = salesMetrics(rows.filter((row) => row.day.startsWith(period)));
        return { thang: monthLabel(period), doanh_thu: item.doanh_thu, loi_nhuan_gop: item.loi_nhuan_gop, so_don_hoan_thanh: item.so_don_hoan_thanh };
      });
      const ranked = [...byMonth].sort((a, b) => b.doanh_thu - a.doanh_thu);
      chunks.push(makeChunk("year", scope, year, `Doanh thu, lợi nhuận cả năm ${year} và từng tháng của ${where}`, {
        ky: `năm ${year}`, pham_vi: where, ...salesMetrics(rows), thanh_toan: payments(rows),
        ...importMetrics(imports, (day) => day.startsWith(year)),
        thang_doanh_thu_cao_nhat: ranked[0] || null, thang_doanh_thu_thap_nhat: ranked.at(-1) || null, theo_thang: byMonth,
        san_pham_ban_chay_ca_nam: topProducts(productSales.filter((row) => row.month.startsWith(year)), facts.catalog, 10).ban_chay_nhat,
      }));
    }

    const valid = imports.filter((receipt) => !receipt.isError && receipt.status !== "cancelled");
    const bySupplier = new Map();
    for (const receipt of valid) {
      const id = receipt.supplierId ? String(receipt.supplierId) : "unknown";
      const row = bySupplier.get(id) || {
        // Receipts without a supplier are one group, named as the supplier report names it.
        nha_cung_cap: id === "unknown" ? "Chưa xác định" : facts.suppliers.get(id) || receipt.supplierName || "Chưa xác định",
        so_phieu_nhap: 0, tien_dat_hang: 0, tien_thuc_nhap_kho: 0, tien_dang_cho_nhan: 0,
      };
      row.so_phieu_nhap++;
      row.tien_dat_hang += receipt.totalAmount;
      row.tien_thuc_nhap_kho += deliveries(receipt).reduce((total, item) => total + item.amount, 0);
      row.tien_dang_cho_nhan += waitingAmount(receipt);
      bySupplier.set(id, row);
    }
    if (bySupplier.size) {
      const rows = [...bySupplier.values()].sort((a, b) => b.tien_thuc_nhap_kho - a.tien_thuc_nhap_kho || order(a.nha_cung_cap, b.nha_cung_cap));
      chunks.push(makeChunk("suppliers", scope, "", `Tiền nhập hàng theo từng nhà cung cấp của ${where} từ trước đến nay`, {
        pham_vi: where, so_nha_cung_cap: rows.length, theo_nha_cung_cap: rows.slice(0, 40),
      }, rows.slice(0, 40).map((row) => row.nha_cung_cap)));
    }

    const open = valid.filter((receipt) => ["pending", "partially_received"].includes(receipt.status));
    const overdue = (receipt) => receipt.expectedDeliveryDate && now > new Date(receipt.expectedDeliveryDate)
      ? Math.max(1, Math.floor((now - new Date(receipt.expectedDeliveryDate)) / DAY)) : 0;
    chunks.push(makeChunk("imports-open", scope, "", `Phiếu nhập hàng đang chờ giao, nhập một phần và quá hạn giao của ${where}`, {
      pham_vi: where,
      so_phieu_cho_xu_ly: open.filter((receipt) => receipt.status === "pending").length,
      so_phieu_nhap_mot_phan: open.filter((receipt) => receipt.status === "partially_received").length,
      so_phieu_qua_han_giao: open.filter(overdue).length,
      tien_dang_cho_nhan: Math.round(open.reduce((total, receipt) => total + waitingAmount(receipt), 0)),
      danh_sach: [...open].sort((a, b) => overdue(b) - overdue(a) || order(a.code, b.code)).slice(0, 30).map((receipt) => ({
        ma_phieu: receipt.code,
        chi_nhanh: branchNames.get(receipt.branchId) || "",
        nha_cung_cap: receipt.supplierName || "Chưa xác định",
        trang_thai: receipt.status === "pending" ? "chờ xử lý" : "nhập một phần",
        ngay_lap: dayLabel(vnDay(receipt.createdAt)),
        ngay_du_kien_giao: receipt.expectedDeliveryDate ? dayLabel(vnDay(receipt.expectedDeliveryDate)) : null,
        qua_han_ngay: overdue(receipt),
        tien_dat_hang: receipt.totalAmount,
        tien_dang_cho_nhan: Math.round(waitingAmount(receipt)),
      })),
    }));

    const stock = facts.inventory.filter(mine).flatMap((row) => row.products.map((item) => ({ ...item, branchId: row.branchId })));
    const stockTotals = (items) => ({
      // In the system scope the same product sits in every branch: count it once.
      so_mat_hang_dang_kinh_doanh: new Set(items.map((item) => item.productId)).size,
      tong_so_luong_ton: sum(items, "stock"),
      gia_tri_ton_theo_gia_von: Math.round(items.reduce((total, item) => total + (item.avgCost != null ? item.stock * item.avgCost : 0), 0)),
      so_mat_hang_ton_chua_co_gia_von: items.filter((item) => item.stock > 0 && item.avgCost == null).length,
      gia_tri_ton_theo_gia_ban: Math.round(items.reduce((total, item) => total + item.stock * (item.salePrice ?? 0), 0)),
      so_mat_hang_con_ton_chua_dat_gia_ban: items.filter((item) => item.stock > 0 && item.salePrice == null).length,
      ...(scope.branch ? {} : { so_dong_ton_kho_theo_chi_nhanh: items.length }),
      so_mat_hang_het_hang: items.filter((item) => item.stock === 0).length,
      so_mat_hang_sap_het: items.filter((item) => item.stock > 0 && item.stock <= item.minStock).length,
    });
    const stockLine = (item) => ({
      san_pham: facts.catalog.get(item.productId)?.name || "",
      ma: facts.catalog.get(item.productId)?.barcode || "",
      ...(!scope.branch && { chi_nhanh: branchNames.get(item.branchId) || "" }),
      ton: item.stock, dinh_muc_toi_thieu: item.minStock, gia_ban: item.salePrice ?? "chưa đặt giá bán",
      gia_von_binh_quan: item.avgCost == null ? null : Math.round(item.avgCost),
    });
    if (stock.length) {
      const low = stock.filter((item) => item.stock <= item.minStock).sort((a, b) => a.stock - b.stock || order(a.productId + a.branchId, b.productId + b.branchId));
      chunks.push(makeChunk("inventory", scope, "", `Tồn kho hiện tại, giá trị tồn, hàng hết và sắp hết của ${where}`, {
        pham_vi: where, ...stockTotals(stock),
        ...(!scope.branch && { theo_chi_nhanh: facts.branches.map((branch) => ({
          chi_nhanh: branch.name, ...stockTotals(stock.filter((item) => item.branchId === branch.id)),
        })) }),
        hang_het_va_sap_het: low.slice(0, 30).map(stockLine),
        ton_nhieu_nhat: [...stock].sort((a, b) => b.stock - a.stock || order(a.productId + a.branchId, b.productId + b.branchId)).slice(0, 10).map(stockLine),
      }));
      // Per-product stock lives with its branch only; the system view keeps the totals above.
      if (scope.branch) {
        const label = (item) => `${facts.catalog.get(item.productId)?.name || ""} ${item.productId}`;
        const sorted = [...stock].sort((a, b) => order(label(a), label(b)));
        for (let offset = 0; offset < sorted.length; offset += 60) {
          const part = offset / 60 + 1;
          const lines = sorted.slice(offset, offset + 60).map(stockLine);
          chunks.push(makeChunk("inventory-list", scope, String(part), `Tồn kho, giá bán và giá vốn từng sản phẩm của ${where} (phần ${part})`, {
            pham_vi: where, san_pham: lines,
          }, lines.map((line) => `${line.san_pham} ${line.ma}`)));
        }
      }
    }
  }
  return chunks;
}

// Everything the chunks are built from, read in a handful of grouped queries.
export const PRODUCT_HISTORY_MONTHS = 24;

export async function loadFacts(now = new Date()) {
  const startMonth = shiftMonth(vnDay(now).slice(0, 7), -(PRODUCT_HISTORY_MONTHS - 1));
  const productHistoryStart = new Date(`${startMonth}-01T00:00:00+07:00`);
  const completed = { status: "completed", isError: false };
  const hasCost = { $ne: [{ $ifNull: ["$totalCostOfGoodsSold", null] }, null] };
  const revenue = { $max: [0, { $subtract: ["$totalAmount", { $ifNull: ["$totalReturnedAmount", 0] }] }] };
  const cost = { $max: [0, { $subtract: ["$totalCostOfGoodsSold", { $ifNull: ["$totalReturnedCostOfGoodsSold", 0] }] }] };
  const paid = (method) => ({ $sum: { $cond: [{ $eq: ["$paymentMethod", method] }, revenue, 0] } });
  const lineRevenue = { $multiply: ["$listProduct.salePrice", "$listProduct.quantity"] };
  const lineHasCost = { $ne: [{ $ifNull: ["$listProduct.costOfGoodsSold", null] }, null] };

  const [branches, products, salesDaily, productSales, imports, suppliers, inventory] = await Promise.all([
    Branch.find().select("branchName isDeleted").sort({ branchName: 1 }).lean(),
    Product.find().select("name barcode categoryId status").populate("categoryId", "name").lean(),
    Receipt.aggregate([
      { $match: completed },
      { $group: {
        _id: { branchId: "$branchId", day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: TIMEZONE } } },
        revenue: { $sum: revenue },
        cost: { $sum: { $cond: [hasCost, cost, 0] } },
        costedRevenue: { $sum: { $cond: [hasCost, revenue, 0] } },
        uncostedOrders: { $sum: { $cond: [hasCost, 0, 1] } },
        orders: { $sum: 1 },
        cash: paid("cash"), card: paid("card"), transfer: paid("transfer"),
      } },
    ]),
    // Per-product rows grow with catalog x branches x months, so only recent months are loaded.
    Receipt.aggregate([
      { $match: { ...completed, createdAt: { $gte: productHistoryStart } } },
      { $unwind: "$listProduct" },
      { $group: {
        _id: {
          branchId: "$branchId", productId: "$listProduct.productId",
          month: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: TIMEZONE } },
        },
        name: { $first: "$listProduct.productName" },
        quantity: { $sum: "$listProduct.quantity" },
        revenue: { $sum: lineRevenue },
        cost: { $sum: { $cond: [lineHasCost, "$listProduct.costOfGoodsSold", 0] } },
        costedRevenue: { $sum: { $cond: [lineHasCost, lineRevenue, 0] } },
      } },
    ]),
    ImportReceipt.find().select("code branchId supplierId supplierName createdAt totalAmount receivedAmount status isError expectedDeliveryDate listProduct.quantity listProduct.receivedQuantity listProduct.importPrice receivingBatches.receivedAt receivingBatches.batchTotalAmount receivingBatches.items.quantity").lean(),
    Supplier.find().select("code name").lean(),
    BranchProduct.find().select("branchId products.productId products.stock products.minStock products.salePrice products.avgCost products.status").lean(),
  ]);

  const open = branches.filter((branch) => !branch.isDeleted);
  const active = new Set(open.map((branch) => String(branch._id)));
  const sellable = new Set(products.filter((product) => product.status !== "inactive").map((product) => String(product._id)));
  return {
    branches: open.map((branch) => ({ id: String(branch._id), name: branch.branchName })),
    closedBranches: branches.filter((branch) => branch.isDeleted).map((branch) => ({ id: String(branch._id), name: branch.branchName })),
    catalog: new Map(products.map((product) => [String(product._id), {
      name: product.name, barcode: product.barcode || "", category: product.categoryId?.name || "", active: product.status !== "inactive",
    }])),
    // $group returns rows in no fixed order; a stable order keeps unchanged data hashing the same.
    salesDaily: salesDaily.map(({ _id, ...row }) => ({ branchId: String(_id.branchId), day: _id.day, ...row }))
      .sort((a, b) => order(a.day + a.branchId, b.day + b.branchId)),
    productSales: productSales.map(({ _id, ...row }) => ({ branchId: String(_id.branchId), productId: String(_id.productId), month: _id.month, ...row }))
      .sort((a, b) => order(a.month + a.productId + a.branchId, b.month + b.productId + b.branchId)),
    imports: imports.map((receipt) => ({ ...receipt, branchId: String(receipt.branchId) }))
      .sort((a, b) => order(String(a._id), String(b._id))),
    suppliers: new Map(suppliers.map((supplier) => [String(supplier._id), `${supplier.code} · ${supplier.name}`])),
    inventory: inventory.filter((row) => active.has(String(row.branchId))).map((row) => ({
      branchId: String(row.branchId),
      products: (row.products || []).filter((item) => item.status !== "inactive" && sellable.has(String(item.productId)))
        .map((item) => ({ productId: String(item.productId), stock: item.stock || 0, minStock: item.minStock || 0, salePrice: item.salePrice ?? null, avgCost: item.avgCost ?? null })),
    })),
  };
}
