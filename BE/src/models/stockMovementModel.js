import mongoose, { Schema } from "mongoose";

export const MOVEMENT_TYPES = ["import", "sale", "return", "adjustment"];

const stockMovementSchema = new mongoose.Schema(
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
    type: {
      type: String,
      enum: MOVEMENT_TYPES,
      required: true,
    },
    qty: {
      type: Number,
      required: true, // Positive for inbound (import/return/+adjust), negative for outbound (sale/-adjust)
    },
    previousStock: {
      type: Number,
      default: null,
    },
    newStock: {
      type: Number,
      default: null,
    },
    unitCost: {
      type: Number,
      default: null,
    },
    refId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    refCode: {
      type: String,
      trim: true,
      default: "",
    },
    note: {
      type: String,
      trim: true,
      maxlength: [500, "Note max 500 characters"],
      default: "",
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

stockMovementSchema.index({ branchId: 1, createdAt: -1 });
stockMovementSchema.index({ productId: 1, createdAt: -1 });
stockMovementSchema.index({ type: 1, createdAt: -1 });
stockMovementSchema.index({ createdAt: -1 });

stockMovementSchema.statics = {
  async findPaginated(options = {}) {
    const {
      branchId,
      productId,
      type,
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
    if (type && MOVEMENT_TYPES.includes(type)) {
      query.type = type;
    }
    if (search && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = [
        { productName: { $regex: escaped, $options: "i" } },
        { productCode: { $regex: escaped, $options: "i" } },
        { refCode: { $regex: escaped, $options: "i" } },
        { note: { $regex: escaped, $options: "i" } },
      ];
    }

    const total = await this.countDocuments(query);
    const skip = (page - 1) * limit;

    const data = await this.find(query)
      .populate("branchId", "branchName")
      .populate("productId", "name barcode unit")
      .populate("createdBy", "userName name")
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

export const StockMovement = mongoose.model(
  "StockMovement",
  stockMovementSchema
);
