import { ImportReceipt } from "../models/importReceiptModel.js";
import { Supplier } from "../models/supplierModel.js";
import { buildDateFilter } from "../utils/dateUtils.js";
import { checkId } from "./supplierService.js";
import ApiError from "../utils/apiError.js";

export function contribution(receipt, range) {
  const inPeriod = (date) => !range || (date >= range.$gte && date <= range.$lte);
  const batches = receipt.receivingBatches || [];
  const ordered = inPeriod(receipt.createdAt) ? receipt.totalAmount : 0;
  const received = batches.length
    ? batches.reduce(
        (sum, batch) =>
          sum +
          (inPeriod(batch.receivedAt) && batch.items.some((item) => item.quantity > 0)
            ? batch.batchTotalAmount
            : 0),
        0,
      )
    : receipt.status === "completed" && inPeriod(receipt.createdAt)
      ? (receipt.receivedAmount ?? receipt.totalAmount)
      : 0;
  const waiting =
    receipt.status === "completed"
      ? 0
      : receipt.listProduct.reduce(
          (sum, line) => sum + (line.quantity - (line.receivedQuantity ?? 0)) * line.importPrice,
          0,
        );
  return { ordered, received, waiting };
}

export async function supplierStats(branchId, { period, startDate, endDate, supplierId, detail, page }) {
  const range = buildDateFilter({ period, startDate, endDate })?.createdAt;
  if ((startDate || endDate) && (!startDate || !endDate || !range || range.$gte > range.$lte))
    throw new ApiError(400, "Khoảng ngày không hợp lệ");
  const filter = {
    isError: { $ne: true },
    status: { $in: ["pending", "partially_received", "processing", "completed"] },
  };
  if (branchId) filter.branchId = checkId(branchId);
  if (supplierId) filter.supplierId = supplierId === "unknown" ? null : checkId(supplierId);
  if (range)
    filter.$or = [
      { createdAt: range },
      { "receivingBatches.receivedAt": range },
      { status: { $in: ["pending", "partially_received", "processing"] } },
    ];
  const cursor = ImportReceipt.find(filter)
    .select(
      "supplierId supplierName code createdAt totalAmount receivedAmount status listProduct.quantity listProduct.receivedQuantity listProduct.importPrice receivingBatches.receivedAt receivingBatches.batchTotalAmount receivingBatches.items.quantity",
    )
    .sort({ createdAt: -1, _id: -1 })
    .lean()
    .cursor();
  const rows = new Map();
  const details = [];
  const offset = Math.max(0, (parseInt(page, 10) || 1) - 1) * 20;
  let count = 0;
  for await (const receipt of cursor) {
    const id = String(receipt.supplierId || "unknown");
    const values = contribution(receipt, range);
    const relevant = (date) => !range || (date >= range.$gte && date <= range.$lte);
    if (
      !values.waiting &&
      !relevant(receipt.createdAt) &&
      !receipt.receivingBatches?.some((b) => relevant(b.receivedAt) && b.items.some((i) => i.quantity > 0))
    )
      continue;
    const row = rows.get(id) || { id, name: receipt.supplierName, ordered: 0, received: 0, waiting: 0 };
    for (const key of Object.keys(values)) row[key] += values[key];
    rows.set(id, row);
    if (detail === "true" && supplierId && count >= offset && details.length < 20)
      details.push({ code: receipt.code, createdAt: receipt.createdAt, ...values });
    count++;
  }
  if (rows.has("unknown")) rows.get("unknown").name = "Chưa xác định";
  const ids = [...rows.keys()].filter((id) => id !== "unknown");
  if (ids.length) {
    for (const supplier of await Supplier.find({ _id: { $in: ids } })
      .select("code name")
      .lean())
      rows.get(String(supplier._id)).name = supplier.code + " · " + supplier.name;
  }
  return { rows: [...rows.values()].sort((a, b) => b.received - a.received), details, count };
}
