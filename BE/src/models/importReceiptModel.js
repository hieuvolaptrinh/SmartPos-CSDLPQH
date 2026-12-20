import mongoose, { Schema } from "mongoose";
import { buildDateFilter } from "../utils/dateUtils.js";
import ApiError from "../utils/apiError.js";

const importProductSchema = new mongoose.Schema(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    barcode: {
      type: String,
      default: "",
    },
    productName: {
      type: String,
      required: true,
    },
    receivedQuantity: { type: Number, min: 0, validate: Number.isSafeInteger },
    quantity: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isInteger,
    },
    importPrice: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isFinite,
    },
    subtotal: {
      type: Number,
      required: true,
      validate: Number.isFinite,
    },
  },
  { _id: false }
);

const receivingBatchSchema = new Schema({
  batchCode: { type: String, required: true },
  batchNumber: { type: Number, required: true },
  requestId: String,
  items: [{
    lineIndex: { type: Number, required: true },
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    productName: String,
    barcode: String,
    quantity: { type: Number, min: 0, required: true },
    rejectedQuantity: { type: Number, min: 0, default: 0 },
    rejectReason: String,
    importPrice: { type: Number, min: 0, required: true },
    subtotal: { type: Number, min: 0, required: true },
  }],
  batchTotalAmount: { type: Number, required: true, min: 0 },
  note: String,
  receivedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  receivedAt: { type: Date, required: true },
});

const importReceiptSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
    },
    barcode: {
      type: String,
      unique: true,
      sparse: true,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: "Branch",
      required: [true, "Branch is required!"],
    },
    supplierId: { type: Schema.Types.ObjectId, ref: "Supplier", index: true, default: null },
    supplierHistory: { type: [new Schema({
      fromId: Schema.Types.ObjectId, fromName: String, toId: Schema.Types.ObjectId, toName: String,
      changedBy: { type: Schema.Types.ObjectId, ref: "User" }, userName: String, changedAt: Date,
    }, { _id: false })], default: undefined },
    supplierName: {
      type: String,
      trim: true,
      maxlength: [200, "Supplier name max 200 characters"],
      default: "",
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Created by is required!"],
    },
    listProduct: {
      type: [importProductSchema],
      required: true,
      validate: {
        validator: function (v) {
          return v && v.length > 0;
        },
        message: "At least one product is required",
      },
    },
    totalAmount: {
      type: Number,
      required: true,
      min: [0, "Total amount cannot be negative"],
      validate: Number.isFinite,
    },
    status: {
      type: String,
      enum: ["pending", "processing", "partially_received", "completed", "cancelled"],
      default: "pending",
    },
    revision: { type: Number, default: 0 },
    receivedAmount: { type: Number, min: 0 },
    receivingBatches: [receivingBatchSchema],
    processingBatch: { type: receivingBatchSchema, select: false },
    expectedDeliveryDate: Date,
    closedShort: Boolean,
    closeShortReason: String,
    closedAt: Date,
    closedBy: { type: Schema.Types.ObjectId, ref: "User" },
    importKey: { type: String },
    proposedPrices: {
      type: [{ _id: false, productId: Schema.Types.ObjectId, salePrice: Number, oldPrice: Number }],
      default: undefined,
    },
    priceWarnings: { type: [String], default: undefined },
    completedAt: { type: Date, default: null },
    cancelReason: {
      type: String,
      trim: true,
      maxlength: [500, "Cancel reason max 500 characters"],
      default: "",
    },
    isError: {
      type: Boolean,
      default: false,
    },
    errorNote: {
      type: String,
      trim: true,
      maxlength: [500, "Error note max 500 characters"],
      default: "",
    },
    errorMarkedAt: {
      type: Date,
      default: null,
    },
    errorMarkedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    note: {
      type: String,
      trim: true,
      maxlength: [500, "Note max 500 characters"],
      default: "",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

importReceiptSchema.index({ branchId: 1, importKey: 1 }, {
  unique: true,
  partialFilterExpression: { importKey: { $type: "string" } },
});
importReceiptSchema.index({ branchId: 1, status: 1, expectedDeliveryDate: 1 });
importReceiptSchema.index({ createdBy: 1 });
importReceiptSchema.index({ status: 1 });
importReceiptSchema.index({ createdAt: -1 });
importReceiptSchema.index({ isError: 1 });

// A receipt always retains the price of its own import; caller totals are ignored.
importReceiptSchema.pre("validate", function () {
  this.totalAmount = this.listProduct.reduce((sum, item) => {
    item.subtotal = item.quantity * item.importPrice;
    return sum + item.subtotal;
  }, 0);
});

const openStatuses = ["pending", "partially_received"];

export function overdueFilter(now = new Date()) {
  return {
    status: { $in: openStatuses },
    isError: { $ne: true },
    expectedDeliveryDate: { $ne: null, $lt: now },
  };
}

export function receiptView(document, now = new Date()) {
  if (!document) return document;
  const receipt = document.toObject ? document.toObject() : { ...document };
  delete receipt.processingBatch;
  receipt.receivingBatches ??= [];
  receipt.revision ??= 0;
  const legacy = receipt.status === "completed" && !receipt.closedShort && !receipt.receivingBatches.length;
  receipt.receivedAmount ??= legacy ? receipt.totalAmount : 0;
  receipt.listProduct = receipt.listProduct.map(item => {
    const receivedQuantity = item.receivedQuantity ?? (legacy ? item.quantity : 0);
    return { ...item, receivedQuantity, remainingQuantity: item.quantity - receivedQuantity };
  });
  const due = receipt.expectedDeliveryDate;
  receipt.isOverdue = !!due && !receipt.isError && openStatuses.includes(receipt.status) && now > due;
  receipt.overdueDays = receipt.isOverdue ? Math.max(1, Math.floor((now - due) / 86400000)) : 0;
  return receipt;
}

// Static methods
importReceiptSchema.statics = {
  async getStats(branchId, period, startDate, endDate) {
    const matchStage = { isError: { $ne: true } };

    // Apply date filter
    const dateFilter = buildDateFilter({ period, startDate, endDate });
    if (dateFilter) {
      Object.assign(matchStage, dateFilter);
    }

    if (branchId) {
      matchStage.branchId = new mongoose.Types.ObjectId(String(branchId));
    }

    const result = await this.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: null,
          totalReceipts: { $sum: 1 },
          pendingCount: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
          completedCount: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
          cancelledCount: { $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] } },
          partiallyReceivedCount: { $sum: { $cond: [{ $eq: ["$status", "partially_received"] }, 1, 0] } },
          overdueCount: { $sum: { $cond: [{ $and: [
            { $in: ["$status", openStatuses] },
            { $ne: [{ $ifNull: ["$expectedDeliveryDate", null] }, null] },
            { $lt: ["$expectedDeliveryDate", "$$NOW"] },
          ] }, 1, 0] } },
        },
      },
    ]);

    const range = dateFilter?.createdAt;
    const { totalAmount } = await this.getTotalImportByDateRange(range?.$gte, range?.$lte, branchId);
    return {
      totalReceipts: 0, pendingCount: 0, completedCount: 0, cancelledCount: 0,
      partiallyReceivedCount: 0, overdueCount: 0,
      ...result[0], totalValue: totalAmount,
    };
  },

  async getErrorStats(branchId) {
    const matchStage = { isError: true };
    if (branchId) {
      matchStage.branchId = new mongoose.Types.ObjectId(String(branchId));
    }

    const result = await this.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: null,
          totalErrorReceipts: { $sum: 1 },
          totalErrorValue: { $sum: "$totalAmount" },
        },
      },
    ]);

    return result[0] || { totalErrorReceipts: 0, totalErrorValue: 0 };
  },

  async generateCode() {
    const lastReceipt = await this.findOne().sort({ createdAt: -1 });
    if (!lastReceipt) return "PN001";
    const lastNumber = parseInt(lastReceipt.code.replace("PN", ""), 10);
    const newNumber = lastNumber + 1;
    return `PN${String(newNumber).padStart(3, "0")}`;
  },

  generateBarcode(code) {
    const codeNum = code.replace("PN", "").padStart(6, "0");
    const timestamp = Date.now().toString().slice(-6);
    return `200${codeNum}${timestamp}`;
  },

  async createImportReceipt(data) {
    const code = await this.generateCode();
    const barcode = this.generateBarcode(code);
    const receipt = new this({ ...data, code, barcode });
    await receipt.save();
    return receipt;
  },

  async findAllImportReceipts(filter = {}) {
    const queryFilter = { ...filter };
    if (queryFilter.isError === undefined) {
      queryFilter.isError = { $ne: true };
    }
    return this.find(queryFilter)
      .populate("branchId", "branchName")
      .populate("createdBy", "userName name")
      .populate("receivingBatches.receivedBy closedBy", "userName name")
      .sort({ createdAt: -1 })
      .lean();
  },

  async findAllErrorReceipts(filter = {}) {
    const queryFilter = { ...filter, isError: true };
    return this.find(queryFilter)
      .populate("branchId", "branchName")
      .populate("createdBy", "userName name")
      .populate("receivingBatches.receivedBy closedBy", "userName name")
      .populate("errorMarkedBy", "userName name")
      .sort({ errorMarkedAt: -1 })
      .lean();
  },

  async findAllErrorReceiptsPaginated(options = {}) {
    const { search, branchId, page = 1, limit = 20 } = options;

    const query = { isError: true };

    if (search && search.trim()) {
      query.$or = [
        { code: { $regex: search, $options: "i" } },
        { supplierName: { $regex: search, $options: "i" } },
        { errorNote: { $regex: search, $options: "i" } },
      ];
    }

    if (branchId) {
      query.branchId = new mongoose.Types.ObjectId(String(branchId));
    }

    const total = await this.countDocuments(query);
    const skip = (page - 1) * limit;

    const data = await this.find(query)
      .populate("branchId", "branchName")
      .populate("createdBy", "userName name")
      .populate("receivingBatches.receivedBy closedBy", "userName name")
      .populate("errorMarkedBy", "userName name")
      .sort({ errorMarkedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    return {
      data,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  },

  async findAllImportReceiptsPaginated(options = {}) {
    const {
      search,
      branchId,
      status,
      period,
      startDate,
      endDate,
      page = 1,
      limit = 20,
      includeError = false,
      overdue = false,
    } = options;

    const query = {};

    if (!includeError) {
      query.isError = { $ne: true };
    }

    if (search && search.trim()) {
      query.$or = [
        { code: { $regex: search, $options: "i" } },
        { supplierName: { $regex: search, $options: "i" } },
      ];
    }

    if (branchId) {
      query.branchId = new mongoose.Types.ObjectId(String(branchId));
    }

    if (overdue) query.$and = [overdueFilter()];
    if (status) {
      query.status = status;
    }

    // Apply date filter
    const dateFilter = buildDateFilter({ period, startDate, endDate });
    if (dateFilter) {
      Object.assign(query, dateFilter);
    }

    const total = await this.countDocuments(query);
    const skip = (page - 1) * limit;

    const data = await this.find(query)
      .populate("branchId", "branchName")
      .populate("createdBy", "userName name")
      .populate("receivingBatches.receivedBy closedBy", "userName name")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    return {
      data,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  },

  async findImportReceiptById(id) {
    const receipt = await this.findById(id)
      .populate("branchId", "branchName address")
      .populate("createdBy", "userName name")
      .populate("receivingBatches.receivedBy closedBy", "userName name")
      .populate("errorMarkedBy", "userName name")
      .lean();
    if (!receipt) throw new ApiError(404, "Không tìm thấy phiếu nhập");
    return receipt;
  },

  async findImportReceiptByCode(code) {
    return this.findOne({ code })
      .populate("branchId", "branchName")
      .populate("createdBy", "userName name")
      .populate("receivingBatches.receivedBy closedBy", "userName name")
      .populate("errorMarkedBy", "userName name")
      .lean();
  },

  async findImportReceiptByBarcode(barcode) {
    return this.findOne({ barcode })
      .populate("branchId", "branchName")
      .populate("createdBy", "userName name")
      .populate("receivingBatches.receivedBy closedBy", "userName name")
      .populate("errorMarkedBy", "userName name")
      .lean();
  },

  async findImportReceiptsByBranch(branchId, filter = {}) {
    const queryFilter = { branchId, ...filter };
    if (queryFilter.isError === undefined) {
      queryFilter.isError = { $ne: true };
    }
    return this.find(queryFilter)
      .populate("branchId", "branchName")
      .populate("createdBy", "userName name")
      .populate("receivingBatches.receivedBy closedBy", "userName name")
      .sort({ createdAt: -1 })
      .lean();
  },

  async findImportReceiptsByDateRange(startDate, endDate, branchId = null) {
    const query = {
      createdAt: { $gte: startDate, $lte: endDate },
      status: { $in: ["completed", "partially_received"] },
      isError: { $ne: true },
    };
    if (branchId) query.branchId = branchId;
    return this.find(query)
      .populate("branchId", "branchName")
      .sort({ createdAt: -1 })
      .lean();
  },

  async updateStatus(id, status) {
    const receipt = await this.findByIdAndUpdate(
      id,
      { status },
      { new: true, runValidators: true }
    );
    if (!receipt) throw new Error("Không tìm thấy phiếu nhập");
    return receipt;
  },

  async getTotalImportByDateRange(startDate, endDate, branchId = null) {
    const match = { isError: { $ne: true }, status: { $in: ["completed", "partially_received", "processing"] } };
    if (branchId) match.branchId = new mongoose.Types.ObjectId(String(branchId));

    // Represent legacy receipts as one delivery in their original reporting period.
    const result = await this.aggregate([
      { $match: match },
      { $project: {
        deliveries: { $cond: [
          { $gt: [{ $size: { $ifNull: ["$receivingBatches", []] } }, 0] },
          { $filter: { input: "$receivingBatches", as: "batch", cond: {
            $gt: [{ $max: "$$batch.items.quantity" }, 0],
          } } },
          { $cond: [{ $eq: ["$status", "completed"] },
            [{ receivedAt: "$createdAt", batchTotalAmount: { $ifNull: ["$receivedAmount", "$totalAmount"] } }], []] },
        ] },
      } },
      { $unwind: "$deliveries" },
      ...(startDate && endDate ? [{ $match: { "deliveries.receivedAt": { $gte: startDate, $lte: endDate } } }] : []),
      { $group: { _id: "$_id", amount: { $sum: "$deliveries.batchTotalAmount" } } },
      { $group: { _id: null, totalAmount: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]);
    return result[0] || { totalAmount: 0, count: 0 };
  },

  async markAsError(id, errorNote, userId) {
    const receipt = await this.findByIdAndUpdate(
      id,
      {
        isError: true,
        errorNote: errorNote || "",
        errorMarkedAt: new Date(),
        errorMarkedBy: userId,
      },
      { new: true, runValidators: true }
    )
      .populate("branchId", "branchName")
      .populate("createdBy", "userName name")
      .populate("receivingBatches.receivedBy closedBy", "userName name")
      .populate("errorMarkedBy", "userName name");

    if (!receipt) throw new Error("Không tìm thấy phiếu nhập");
    return receipt;
  },

  async deleteErrorReceipt(id) {
    const receipt = await this.findOneAndDelete({ _id: id, isError: true });
    if (!receipt) throw new Error("Không tìm thấy phiếu nhập lỗi");
    return receipt;
  },
};

export const ImportReceipt = mongoose.model("ImportReceipt", importReceiptSchema);
