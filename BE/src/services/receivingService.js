import mongoose from "mongoose";
import ApiError from "../utils/apiError.js";
import { validateBranchAccess } from "../utils/branchSecurity.js";
import { ImportReceipt } from "../models/importReceiptModel.js";
import { BranchProduct } from "../models/branchProductModel.js";
import { StockMovement } from "../models/stockMovementModel.js";

const conflict = () => new ApiError(409, "Phiếu đã thay đổi hoặc đang được xử lý. Vui lòng tải lại.");

export function deliveryDate(value) {
  if (!value) return null;
  const day = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(day ? value + "T23:59:59.999+07:00" : value);
  if (!Number.isFinite(date.getTime()) || (day && date.toISOString().slice(0, 10) !== value)) {
    throw new ApiError(400, "Ngày dự kiến giao không hợp lệ");
  }
  return date;
}

export async function loadReceipt(id, user) {
  const receipt = await ImportReceipt.findById(id);
  if (!receipt) throw new ApiError(404, "Không tìm thấy phiếu nhập");
  if (user) {
    if (!["admin", "manager"].includes(user.role)) throw new ApiError(403, "Bạn không có quyền thực hiện thao tác này");
    validateBranchAccess(user, receipt.branchId);
  }
  return receipt.toObject ? receipt.toObject() : receipt;
}

// Match the exact version read before validation, including pre-upgrade receipts.
function snapshot(receipt, revision) {
  if (receipt.isError || !["pending", "partially_received"].includes(receipt.status)) {
    throw new ApiError(409, "Phiếu nhập không ở trạng thái chờ xác nhận hoặc nhập một phần");
  }
  const current = receipt.revision ?? 0;
  if (revision !== undefined && revision !== current) throw conflict();
  return {
    _id: receipt._id, status: receipt.status, isError: { $ne: true },
    revision: current === 0 ? { $in: [null, 0] } : current,
  };
}

export async function updateOpenReceipt(receipt, revision, changes) {
  const updated = await ImportReceipt.findOneAndUpdate(snapshot(receipt, revision),
    { $set: changes, $inc: { revision: 1 } }, { new: true, runValidators: true });
  if (!updated) throw conflict();
  return updated;
}

export async function closeShort(id, data, user) {
  const receipt = await loadReceipt(id, user);
  if (receipt.status !== "partially_received") throw new ApiError(409, "Chỉ được chốt phiếu đã nhập một phần");
  const reason = data.reason?.trim();
  if (!reason || reason.length < 3 || reason.length > 500) throw new ApiError(400, "Lý do chốt phải có từ 3 đến 500 ký tự");
  const now = new Date();
  return updateOpenReceipt(receipt, data.revision, {
    status: "completed", closedShort: true, closeShortReason: reason,
    closedBy: user.userId, closedAt: now, completedAt: now,
  });
}

export async function changeExpectedDate(id, data, user) {
  const receipt = await loadReceipt(id, user);
  return updateOpenReceipt(receipt, data.revision, { expectedDeliveryDate: deliveryDate(data.expectedDeliveryDate) });
}

function makeBatch(receipt, data, user) {
  const used = new Set();
  const items = [];
  const lines = receipt.listProduct;
  const requested = data.items ?? lines.map((line, lineIndex) => ({
    lineIndex, quantity: line.quantity - (line.receivedQuantity ?? 0),
  })).filter(item => item.quantity > 0);

  for (const input of requested) {
    let index = input.lineIndex;
    if (index === undefined) {
      const matching = lines.map((line, i) => String(line.productId) === input.productId ? i : -1).filter(i => i >= 0);
      if (matching.length !== 1) throw new ApiError(400, "Cần chỉ định đúng dòng sản phẩm trên phiếu");
      index = matching[0];
    }
    const line = lines[index];
    if (!line || used.has(index) || (input.productId && String(line.productId) !== input.productId)) {
      throw new ApiError(400, "Dòng sản phẩm không hợp lệ hoặc bị trùng");
    }
    used.add(index);
    const { quantity, rejectedQuantity = 0, rejectReason = "", importPrice = line.importPrice } = input;
    const remaining = line.quantity - (line.receivedQuantity ?? 0);
    if (![quantity, rejectedQuantity].every(n => Number.isSafeInteger(n) && n >= 0) ||
        !Number.isFinite(importPrice) || importPrice < 0) {
      throw new ApiError(400, "Số lượng hoặc giá nhập không hợp lệ");
    }
    if (!quantity && !rejectedQuantity) continue;
    if (!remaining || quantity > remaining) {
      throw new ApiError(400, `${line.productName} chỉ còn thiếu ${remaining} sản phẩm`);
    }
    items.push({
      _id: new mongoose.Types.ObjectId(), lineIndex: index, productId: line.productId,
      productName: line.productName, barcode: line.barcode, quantity, rejectedQuantity,
      rejectReason, importPrice, subtotal: quantity * importPrice,
    });
  }
  if (!items.length) throw new ApiError(400, "Cần nhập số lượng nhận hoặc từ chối");
  const batchNumber = (receipt.receivingBatches?.length ?? 0) + 1;
  const batchTotalAmount = items.reduce((sum, item) => sum + item.subtotal, 0);
  if (!Number.isFinite((receipt.receivedAmount ?? 0) + batchTotalAmount)) throw new ApiError(400, "Thành tiền không hợp lệ");
  return {
    _id: new mongoose.Types.ObjectId(), batchNumber, requestId: data.requestId,
    batchCode: `${receipt.code}-D${String(batchNumber).padStart(2, "0")}`,
    receivedAt: new Date(), receivedBy: user?.userId || user?._id || receipt.createdBy,
    items, batchTotalAmount, note: data.note || "",
  };
}

function batchUpdates(receipt, batch) {
  const lines = receipt.listProduct.map(line => ({ ...line, receivedQuantity: line.receivedQuantity ?? 0 }));
  for (const item of batch.items) lines[item.lineIndex].receivedQuantity += item.quantity;
  const complete = lines.every(line => line.receivedQuantity === line.quantity);
  const received = lines.some(line => line.receivedQuantity > 0);
  return {
    listProduct: lines,
    receivedAmount: (receipt.receivedAmount ?? 0) + batch.batchTotalAmount,
    status: complete ? "completed" : received ? "partially_received" : "pending",
    completedAt: complete ? batch.receivedAt : null,
    revision: (receipt.revision ?? 0) + 1,
  };
}

async function writeMovements(receipt, batch, accepted) {
  // The embedded line id doubles as the ledger key, including during recovery.
  await StockMovement.bulkWrite(accepted.map(item => ({
    updateOne: {
      filter: { _id: item._id },
      update: { $setOnInsert: {
        branchId: receipt.branchId, productId: item.productId, productName: item.productName,
        productCode: item.barcode, type: "import", qty: item.quantity, unitCost: item.importPrice,
        refId: receipt._id, refCode: batch.batchCode, createdBy: batch.receivedBy,
        note: [`Nhập hàng đợt ${batch.batchNumber} phiếu ${receipt.code}`, batch.note].filter(Boolean).join(" · ").slice(0, 500),
        createdAt: batch.receivedAt, updatedAt: batch.receivedAt,
      } },
      timestamps: false, upsert: true,
    },
  })));
}

function batchLock(receipt, batch) {
  return { _id: receipt._id, status: "processing", "processingBatch._id": batch._id };
}

async function finishBatch(receipt, batch) {
  const updated = await ImportReceipt.findOneAndUpdate(batchLock(receipt, batch), {
    $set: batchUpdates(receipt, batch),
    $push: { receivingBatches: batch }, $unset: { processingBatch: 1 },
  }, { new: true, runValidators: true });
  if (!updated) throw conflict();
  return updated;
}

async function hasStock(receipt, batch) {
  return BranchProduct.exists({ branchId: receipt.branchId,
    "products.stockLots.lotId": { $in: batch.items.map(item => `${receipt._id}:${batch._id}:${item.lineIndex}`) },
  });
}

async function unlock(receipt, batch) {
  const status = receipt.listProduct.some(item => item.receivedQuantity > 0) ? "partially_received" : "pending";
  await ImportReceipt.updateOne(batchLock(receipt, batch), { $set: { status }, $unset: { processingBatch: 1 } });
}

// Standalone MongoDB cannot commit the receipt, stock and ledger in one transaction.
// Keep the intent until all writes succeed, or until this batch alone has been undone.
export async function receiveBatch(id, data, user) {
  const receipt = await loadReceipt(id, user);
  const prior = data.requestId && receipt.receivingBatches?.find(b => b.requestId === data.requestId);
  if (prior) {
    // A retry may arrive after completion, when current remaining quantities are zero.
    const requested = data.items.filter(item => item.quantity || item.rejectedQuantity);
    const same = requested.length === prior.items.length && requested.every((item, index) => {
      const saved = prior.items[index];
      return (item.lineIndex === undefined || item.lineIndex === saved.lineIndex) &&
        (!item.productId || item.productId === String(saved.productId)) &&
        item.quantity === saved.quantity && (item.rejectedQuantity ?? 0) === saved.rejectedQuantity &&
        (item.rejectReason || "") === (saved.rejectReason || "") &&
        (item.importPrice ?? receipt.listProduct[saved.lineIndex].importPrice) === saved.importPrice;
    });
    if (!same || (data.note || "") !== prior.note) throw conflict();
    return { receipt, batch: prior };
  }
  const filter = snapshot(receipt, data.revision);
  const batch = makeBatch(receipt, data, user);
  const accepted = batch.items.filter(item => item.quantity > 0);
  const claimed = await ImportReceipt.findOneAndUpdate(filter,
    { $set: { status: "processing", processingBatch: batch } }, { runValidators: true });
  if (!claimed) throw conflict();

  try {
    if (accepted.length) {
      await BranchProduct.bulkIncreaseStock(receipt.branchId, accepted, receipt._id, batch.receivedAt, batch);
      await writeMovements(receipt, batch, accepted);
    }
    return { receipt: await finishBatch(receipt, batch), batch };
  } catch (error) {
    const current = await ImportReceipt.findById(id);
    if (current?.receivingBatches?.some(b => String(b._id) === String(batch._id))) return { receipt: current, batch };
    if (!await ImportReceipt.exists(batchLock(receipt, batch))) throw error;
    if (accepted.length && await hasStock(receipt, batch)) {
      await BranchProduct.bulkDecreaseStock(receipt.branchId, accepted, receipt._id, batch.batchCode);
    }
    if (accepted.length) await StockMovement.deleteMany({ _id: { $in: accepted.map(item => item._id) } });
    await unlock(receipt, batch);
    throw error;
  }
}

export async function recoverBatches() {
  const stale = new Date(Date.now() - 10 * 60 * 1000);
  const pending = ImportReceipt.find({
    status: "processing", processingBatch: { $exists: true }, updatedAt: { $lt: stale },
  }).select("+processingBatch").lean().cursor();
  for await (const receipt of pending) {
    const batch = receipt.processingBatch;
    const accepted = batch.items.filter(item => item.quantity > 0);
    try {
      const claimed = await ImportReceipt.updateOne({ ...batchLock(receipt, batch), updatedAt: receipt.updatedAt },
        { $set: { updatedAt: new Date() } });
      if (!claimed.modifiedCount) continue;
      if (accepted.length && !await hasStock(receipt, batch)) {
        await StockMovement.deleteMany({ _id: { $in: accepted.map(item => item._id) } });
        await unlock(receipt, batch);
        continue;
      }
      if (accepted.length) await writeMovements(receipt, batch, accepted);
      await finishBatch(receipt, batch);
    } catch (error) {
      console.error("Không thể khôi phục đợt nhập", batch.batchCode, error);
    }
  }
}
