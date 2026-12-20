import Joi from "joi";
import ApiError from "../utils/apiError.js";

const productItemSchema = Joi.object({
  productId: Joi.string().required().hex().length(24),
  productName: Joi.string().allow(""),
  quantity: Joi.number().integer().min(1).required(),
  salePrice: Joi.number().min(0),
});

const createReceiptSchema = Joi.object({
  branchId: Joi.string().required().hex().length(24),
  listProduct: Joi.array().items(productItemSchema).min(1).required(),
  totalAmount: Joi.number().min(0),
  paymentMethod: Joi.string().valid("cash", "transfer").default("cash"),
  customerPaid: Joi.number().min(0),
});

const importProductItemSchema = Joi.object({
  productId: Joi.string().required().hex().length(24),
  quantity: Joi.number().integer().min(1).required(),
  importPrice: Joi.number().min(0).required(),
});

const expectedDeliveryDate = Joi.string().isoDate().raw().allow(null, "");
const revision = Joi.number().integer().min(0);
const createImportReceiptSchema = Joi.object({
  branchId: Joi.string().required().hex().length(24),
  expectedDeliveryDate,
  supplierId: Joi.string().hex().length(24).allow(null),
  supplierName: Joi.string().max(200).trim().allow(""),
  listProduct: Joi.array().items(importProductItemSchema).min(1).required(),
  note: Joi.string().max(500).trim().allow(""),
});

const createReceipt = async (req, res, next) => {
  try {
    req.body = await createReceiptSchema.validateAsync(req.body, {
      abortEarly: false,
    });
    next();
  } catch (error) {
    const errorMessage =
      error.details?.map((detail) => detail.message).join(", ") ||
      error.message;
    return next(new ApiError(400, errorMessage));
  }
};

const validateImport = schema => (req, res, next) => {
  const { value, error } = schema.validate(req.body ?? {});
  if (error) {
    const index = error.details[0].path.find(part => typeof part === "number");
    const prefix = index === undefined ? "" : `Dòng ${index + 1}: `;
    const messages = {
      quantity: "Kiểm tra số lượng, chỉ nhập số nguyên hợp lệ.",
      rejectedQuantity: "Số lượng từ chối phải là số nguyên không âm.",
      importPrice: "Giá nhập phải là số không âm.",
      reason: "Lý do chốt phải có từ 3 đến 500 ký tự.",
      expectedDeliveryDate: "Ngày dự kiến giao không hợp lệ.",
      items: "Cần ít nhất một dòng sản phẩm.",
      listProduct: "Danh sách sản phẩm không được rỗng.",
      note: "Ghi chú tối đa 500 ký tự.",
      rejectReason: "Lý do từ chối tối đa 300 ký tự.",
    };
    const field = error.details[0].path.at(-1);
    return next(new ApiError(400, prefix + (messages[field] ?? "Dữ liệu phiếu nhập không hợp lệ. Vui lòng kiểm tra lại thông tin.")));
  }
  req.body = value;
  next();
};

const batchLine = Joi.object({
  productId: Joi.string().hex().length(24),
  lineIndex: Joi.number().integer().min(0),
  quantity: Joi.number().integer().min(0).required(),
  rejectedQuantity: Joi.number().integer().min(0),
  rejectReason: Joi.string().trim().max(300).allow(""),
  importPrice: Joi.number().min(0),
}).or("lineIndex", "productId");

export const receiptValidation = {
  createReceipt,
  createImportReceipt: validateImport(createImportReceiptSchema),
  edit: validateImport(createImportReceiptSchema.keys({ branchId: Joi.string().hex().length(24), revision })),
  changeSupplier: validateImport(Joi.object({ supplierId: Joi.string().hex().length(24).allow(null).required(), revision: revision.required() })),
  changeExpectedDate: validateImport(Joi.object({ expectedDeliveryDate: expectedDeliveryDate.required(), revision })),
  confirm: validateImport(Joi.object({ revision })),
  closeShort: validateImport(Joi.object({ reason: Joi.string().trim().min(3).max(500).required(), revision })),
  receiveBatch: validateImport(Joi.object({
    requestId: Joi.string().max(100).trim(),
    revision,
    items: Joi.array().items(batchLine).min(1).required(),
    note: Joi.string().trim().max(500).allow(""),
  })),
};
