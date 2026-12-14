import mongoose, { Schema } from "mongoose";

export const ADJUSTMENT_REASONS = [
  "stocktake", // Kiểm kê kho
  "damaged", // Hàng hư hỏng / vỡ
  "lost", // Thất thoát / mất hàng
  "expired", // Hết hạn sử dụng
  "sample", // Hàng mẫu / sử dụng nội bộ
  "other", // Lý do khác
];

const stockAdjustmentSchema = new mongoose.Schema(
  {
    branchId: {
      type: Schema.Types.ObjectId,
      ref: "Branch",
      required: [true, "Branch is required!"],
    },
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: [true, "Product is required!"],
    },
    productName: {
      type: String,
      trim: true,
      default: "",
    },
    productCode: {
      type: String,
      trim: true,
      default: "",
    },
    previousStock: {
      type: Number,
      required: true,
    },
    newStock: {
      type: Number,
      required: true,
      min: [0, "New stock cannot be negative"],
    },
    difference: {
      type: Number,
      required: true,
    },
    reason: {
      type: String,
      enum: ADJUSTMENT_REASONS,
      default: "stocktake",
    },
    note: {
      type: String,
      trim: true,
      maxlength: [500, "Adjustment note max 500 characters"],
      default: "",
    },
    sourceReceiptCode: { type: String, trim: true },
    adjustedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "AdjustedBy user is required!"],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

stockAdjustmentSchema.index({ branchId: 1, createdAt: -1 });
stockAdjustmentSchema.index({ productId: 1, createdAt: -1 });
stockAdjustmentSchema.index({ createdAt: -1 });

stockAdjustmentSchema.statics = {
  async findPaginated(options = {}) {
    const {
      branchId,
      productId,
      reason,
      search,
      page = 1,
      limit = 20,
    } = options;

    const query = {};
    if (branchId) {
      query.branchId = new mongoose.Types.ObjectId(String(branchId));
    }
    if (productId) {
      query.productId = new mongoose.Types.ObjectId(String(productId));
    }
    if (reason && ADJUSTMENT_REASONS.includes(reason)) {
      query.reason = reason;
    }
    if (search && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = [
        { productName: { $regex: escaped, $options: "i" } },
        { productCode: { $regex: escaped, $options: "i" } },
        { note: { $regex: escaped, $options: "i" } },
      ];
    }

    const total = await this.countDocuments(query);
    const skip = (page - 1) * limit;

    const data = await this.find(query)
      .populate("branchId", "branchName")
      .populate("productId", "name barcode unit")
      .populate("adjustedBy", "userName name")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },
};

export const StockAdjustment = mongoose.model(
  "StockAdjustment",
  stockAdjustmentSchema
);
