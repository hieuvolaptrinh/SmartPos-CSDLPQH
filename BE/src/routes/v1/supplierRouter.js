import express from "express";
import Joi from "joi";
import { randomUUID } from "node:crypto";
import { Supplier } from "../../models/supplierModel.js";
import { Branch } from "../../models/branchModel.js";
import { ImportReceipt } from "../../models/importReceiptModel.js";
import { authMiddleware, authorize } from "../../middlewares/authMiddleware.js";
import { validateBranchAccess } from "../../utils/branchSecurity.js";
import { available, checkId, findSupplier } from "../../services/supplierService.js";
import ApiError from "../../utils/apiError.js";

export const supplierRouter = express.Router();
supplierRouter.use(authMiddleware, authorize("admin", "manager"));

const profile = Joi.object({
  name: Joi.string().trim().min(1).max(200).required(),
  phone: Joi.string().trim().allow("").max(30).default(""),
  address: Joi.string().trim().allow("").max(300).default(""),
  note: Joi.string().trim().allow("").max(500).default(""),
}).required();

function branchScope(req) {
  const id = req.params.branchId || req.query.branchId || (req.user.role === "manager" && req.user.branchId);
  if (id) validateBranchAccess(req.user, checkId(id));
  return id || null;
}

async function views(rows, req) {
  const branch = branchScope(req);
  const admin = req.user.role === "admin";
  const owned = rows.filter(
    (row) => !admin && row.createdBranchId && String(row.createdBranchId) === String(branch),
  );
  const shared = new Set(
    owned.length
      ? (
          await ImportReceipt.distinct("supplierId", {
            supplierId: { $in: owned.map((row) => row._id) },
            branchId: { $ne: branch },
          })
        ).map(String)
      : [],
  );
  return rows.map((row) => ({
    _id: row._id,
    code: row.code,
    name: row.name,
    phone: row.phone,
    address: row.address,
    note: row.note,
    active: row.active,
    available: available(row, branch),
    canEdit: admin || (owned.includes(row) && !shared.has(String(row._id))),
  }));
}

supplierRouter.get("/", async (req, res) => {
  const branch = branchScope(req);
  const { search, status } = req.query;
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const filter = {};
  if (search) {
    const pattern = new RegExp(
      String(search)
        .trim()
        .slice(0, 200)
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i",
    );
    filter.$or = ["code", "name", "phone"].map((key) => ({ [key]: pattern }));
  }
  const usable = { active: true, ...(branch && { disabledBranchIds: { $ne: branch } }) };
  if (status === "active") Object.assign(filter, usable);
  if (status === "inactive") filter.$nor = [usable];
  const [rows, total] = await Promise.all([
    Supplier.find(filter)
      .sort({ name: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Supplier.countDocuments(filter),
  ]);
  res.json({ success: true, data: { rows: await views(rows, req), total } });
});

supplierRouter.get("/:id", async (req, res) => {
  const [data] = await views([await findSupplier(req.params.id)], req);
  res.json({ success: true, data });
});

async function save(req, res) {
  const { error, value } = profile.validate(req.body);
  if (error) throw new ApiError(400, "Kiểm tra tên, điện thoại, địa chỉ và ghi chú");
  const id = req.params.id;
  if (id) {
    const [row] = await views([await findSupplier(id)], req);
    if (!row.canEdit) throw new ApiError(403, "Chỉ Admin được sửa hồ sơ dùng chung");
  }
  const supplier = id
    ? await Supplier.findByIdAndUpdate(id, { $set: value }, { new: true, runValidators: true }).lean()
    : (
        await Supplier.create({
          ...value,
          code: "NCC-" + randomUUID().slice(0, 8).toUpperCase(),
          createdBy: req.user.userId,
          createdBranchId: req.user.role === "manager" ? req.user.branchId : null,
        })
      ).toObject();
  const [data] = await views([supplier], req);
  res.status(id ? 200 : 201).json({ success: true, data });
}

async function setStatus(req, res) {
  const active = req.body?.active;
  if (typeof active !== "boolean") throw new ApiError(400, "Trạng thái không hợp lệ");
  const branch = req.params.branchId && branchScope(req);
  if (branch && !(await Branch.exists({ _id: branch, isDeleted: { $ne: true } })))
    throw new ApiError(404, "Chi nhánh không tồn tại");
  const update = branch
    ? { [active ? "$pull" : "$addToSet"]: { disabledBranchIds: branch } }
    : { $set: { active } };
  const result = await Supplier.updateOne({ _id: checkId(req.params.id) }, update);
  if (!result.matchedCount) throw new ApiError(404, "Không tìm thấy nhà cung cấp");
  res.json({ success: true, data: { active } });
}

supplierRouter.post("/", save);
supplierRouter.patch("/:id", save);
supplierRouter.patch("/:id/status", authorize("admin"), setStatus);
supplierRouter.patch("/:id/branches/:branchId/status", setStatus);
