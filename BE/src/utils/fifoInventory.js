import { randomUUID } from "node:crypto";
import ApiError from "./apiError.js";

export const makeLot = (quantity, importPrice = null, options = {}) => ({
  lotId: options.lotId || randomUUID(),
  batchCode: options.batchCode,
  importReceiptId: options.importReceiptId || null,
  receivedAt: options.receivedAt || new Date(),
  quantity,
  remainingQuantity: quantity,
  importPrice,
  source: options.source || "adjustment",
});

// Old stock has no reliable lot allocation. Keep its cost unknown rather than
// pricing all of it using the latest purchase price.
export const initializeLots = (product) => {
  if (product.stockLots !== undefined) return;
  if (product.stock < 0) {
    throw new ApiError(409, "Tồn kho âm cần được đối soát trước khi sử dụng FIFO");
  }
  product.stockLots = product.stock > 0
    ? [makeLot(product.stock, null, { source: "opening", receivedAt: new Date(0) })]
    : [];
};

export const inventoryValue = (lots) => {
  if (!lots) return null;
  if (lots.some(lot => lot.remainingQuantity > 0 && lot.importPrice == null)) return null;
  return lots.reduce((sum, lot) => sum + lot.remainingQuantity * (lot.importPrice ?? 0), 0);
};

export const allocationCost = (allocations) => allocations.some(a => a.importPrice == null)
  ? null
  : allocations.reduce((sum, a) => sum + a.quantity * a.importPrice, 0);

// Only unpriced opening/legacy stock can be reconciled. Imported lot prices and
// cost snapshots on previous sales are never rewritten.
export const reconcileOpeningLots = (product, openingLots) => {
  initializeLots(product);
  if (!Array.isArray(openingLots) || !openingLots.length) throw new ApiError(400, "Cần cung cấp các lô tồn đầu kỳ");
  const unknown = product.stockLots.filter(lot => lot.importPrice == null && lot.remainingQuantity > 0);
  const expectedQuantity = unknown.reduce((sum, lot) => sum + lot.remainingQuantity, 0);
  const replacements = openingLots.map(input => {
    const receivedAt = input.receivedAt ? new Date(input.receivedAt) : new Date(0);
    if (!Number.isInteger(input.quantity) || input.quantity <= 0 || !Number.isFinite(input.importPrice) || input.importPrice < 0 || Number.isNaN(receivedAt.getTime())) {
      throw new ApiError(400, "Số lượng, giá hoặc ngày của lô tồn đầu kỳ không hợp lệ");
    }
    return makeLot(input.quantity, input.importPrice, { receivedAt, source: "opening" });
  });
  if (!expectedQuantity || replacements.reduce((sum, lot) => sum + lot.quantity, 0) !== expectedQuantity) {
    throw new ApiError(400, "Tổng số lượng đối soát phải bằng tồn kho chưa xác định giá vốn");
  }
  for (const lot of unknown) {
    lot.quantity -= lot.remainingQuantity;
    lot.remainingQuantity = 0;
  }
  product.stockLots.push(...replacements);
};

export const consumeLots = (product, quantity) => {
  if (!Number.isInteger(quantity) || quantity <= 0) throw new ApiError(400, "Số lượng phải là số nguyên dương");
  initializeLots(product);
  const available = product.stockLots.reduce((sum, lot) => sum + lot.remainingQuantity, 0);
  if (product.stock < quantity || available < quantity) throw new ApiError(400, "Insufficient stock for this sale");
  const allocations = [];
  let remaining = quantity;
  // Stable sort preserves line order for lots received at the same time.
  const ordered = [...product.stockLots].sort((a, b) => new Date(a.receivedAt) - new Date(b.receivedAt));
  for (const lot of ordered) {
    if (!remaining) break;
    const taken = Math.min(remaining, lot.remainingQuantity);
    if (!taken) continue;
    lot.remainingQuantity -= taken;
    remaining -= taken;
    allocations.push({ lotId: lot.lotId, quantity: taken, importPrice: lot.importPrice });
  }
  product.stock -= quantity;
  return allocations;
};

export const restoreLots = (product, quantity, allocations) => {
  initializeLots(product);
  if (!Number.isInteger(quantity) || quantity <= 0) throw new ApiError(400, "Số lượng phải là số nguyên dương");
  if (!allocations?.length) {
    // Sales made before FIFO cannot identify their original purchase lots.
    product.stockLots.push(makeLot(quantity, null, { source: "legacy_return", receivedAt: new Date(0) }));
  } else {
    if (allocations.reduce((sum, a) => sum + a.quantity, 0) !== quantity) throw new ApiError(409, "Số lượng hoàn kho không khớp phân bổ lô");
    for (const allocation of allocations) {
      const lot = product.stockLots.find(l => l.lotId === allocation.lotId);
      if (!Number.isFinite(allocation.quantity) || allocation.quantity <= 0 || !lot || lot.remainingQuantity + allocation.quantity > lot.quantity) {
        throw new ApiError(409, "Không thể hoàn hàng vào lô gốc. Vui lòng đối soát tồn kho");
      }
      lot.remainingQuantity += allocation.quantity;
    }
  }
  product.stock += quantity;
};

export const removeImportLots = (product, receiptId, batchCode) => {
  initializeLots(product);
  const lots = product.stockLots.filter(lot => String(lot.importReceiptId) === String(receiptId) &&
    (!batchCode || lot.batchCode === batchCode));
  if (!lots.length) throw new ApiError(409, "Phiếu nhập cũ chưa có dữ liệu lô FIFO. Vui lòng đối soát trước khi hủy");
  if (lots.some(lot => lot.remainingQuantity !== lot.quantity)) {
    throw new ApiError(409, "Lô nhập đã được xuất bán hoặc điều chỉnh. Cần hoàn hàng về lô trước khi hủy phiếu nhập");
  }
  product.stock -= lots.reduce((sum, lot) => sum + lot.remainingQuantity, 0);
  product.stockLots = product.stockLots.filter(lot => !lots.includes(lot));
  const latest = [...product.stockLots].filter(lot => lot.source === "import")
    .sort((a, b) => new Date(a.receivedAt) - new Date(b.receivedAt)).at(-1);
  product.lastImportPrice = latest?.importPrice ?? 0;
};
