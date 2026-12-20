import mongoose from "mongoose";
import { Supplier } from "../models/supplierModel.js";
import { ImportReceipt } from "../models/importReceiptModel.js";
import { loadReceipt } from "./receivingService.js";
import ApiError from "../utils/apiError.js";

export function checkId(id) {
  if (!mongoose.isObjectIdOrHexString(id)) throw new ApiError(400, "Mã định danh không hợp lệ");
  return id;
}

export function available(supplier, branchId) {
  return supplier.active && !supplier.disabledBranchIds.some((id) => String(id) === String(branchId));
}

export async function findSupplier(id) {
  const supplier = await Supplier.findById(checkId(id)).lean();
  if (!supplier) throw new ApiError(404, "Không tìm thấy nhà cung cấp");
  return supplier;
}

export async function resolveSupplier(id, branchId) {
  if (id == null || id === "") return { supplierId: null, supplierName: "" };
  const supplier = await findSupplier(id);
  if (!available(supplier, branchId)) throw new ApiError(409, "Nhà cung cấp đã ngừng dùng tại chi nhánh");
  return { supplierId: supplier._id, supplierName: supplier.name };
}

export async function supplierChanges(receipt, id, user) {
  if (
    id === undefined ||
    (String(receipt.supplierId || "") === String(id || "") && (receipt.supplierId || !receipt.supplierName))
  )
    return {};
  const next = await resolveSupplier(id, receipt.branchId);
  const change = {
    fromId: receipt.supplierId,
    fromName: receipt.supplierName || "",
    toId: next.supplierId,
    toName: next.supplierName,
    changedBy: user.userId,
    userName: user.userName,
    changedAt: new Date(),
  };
  return { ...next, supplierHistory: [...(receipt.supplierHistory || []), change] };
}

export async function changeSupplier(id, data, user) {
  const receipt = await loadReceipt(checkId(id), user);
  if (
    receipt.isError ||
    !["pending", "partially_received", "completed"].includes(receipt.status) ||
    data.revision !== (receipt.revision ?? 0)
  )
    throw new ApiError(409, "Phiếu đã thay đổi hoặc đang bị khóa. Hãy tải lại.");
  const changes = await supplierChanges(receipt, data.supplierId, user);
  if (!changes.supplierHistory) return receipt;
  const result = await ImportReceipt.findOneAndUpdate(
    {
      _id: receipt._id,
      status: receipt.status,
      isError: { $ne: true },
      revision: data.revision || { $in: [null, 0] },
    },
    { $set: changes, $inc: { revision: 1 } },
    { new: true, runValidators: true },
  );
  if (!result) throw new ApiError(409, "Phiếu đã thay đổi. Hãy tải lại.");
  return result;
}
