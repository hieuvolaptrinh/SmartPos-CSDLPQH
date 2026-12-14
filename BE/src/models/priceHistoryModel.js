import mongoose, { Schema } from "mongoose";

const priceHistorySchema = new mongoose.Schema(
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
    oldPrice: {
      type: Number,
      default: null,
    },
    newPrice: {
      type: Number,
      required: true,
      min: [0, "New price cannot be negative"],
    },
    avgCostAtChange: {
      type: Number,
      default: 0,
    },
    isBelowCost: {
      type: Boolean,
      default: false,
    },
    changedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "ChangedBy user is required!"],
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

priceHistorySchema.index({ branchId: 1, changedAt: -1 });
priceHistorySchema.index({ productId: 1, changedAt: -1 });
priceHistorySchema.index({ changedAt: -1 });

priceHistorySchema.statics = {
  async findPaginated(options = {}) {
    const { branchId, productId, search, page = 1, limit = 20 } = options;

    const query = {};
    if (branchId) {
      query.branchId = new mongoose.Types.ObjectId(String(branchId));
    }
    if (productId) {
      query.productId = new mongoose.Types.ObjectId(String(productId));
    }
    if (search && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = [
        { productName: { $regex: escaped, $options: "i" } },
        { productCode: { $regex: escaped, $options: "i" } },
      ];
    }

    const total = await this.countDocuments(query);
    const skip = (page - 1) * limit;

    const data = await this.find(query)
      .populate("branchId", "branchName")
      .populate("productId", "name barcode unit")
      .populate("changedBy", "userName name")
      .sort({ changedAt: -1 })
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

export const PriceHistory = mongoose.model("PriceHistory", priceHistorySchema);
