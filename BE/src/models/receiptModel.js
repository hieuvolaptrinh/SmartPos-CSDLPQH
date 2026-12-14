import mongoose, { Schema } from "mongoose";
import { buildDateFilter } from "../utils/dateUtils.js";
import { stockAllocationSchema } from "./stockLotSchema.js";

const receiptProductSchema = new mongoose.Schema(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    productName: {
      type: String,
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: [1, "Quantity must be at least 1"],
    },
    salePrice: {
      type: Number,
      required: true,
      min: [0, "Giá bán không được âm"],
    },
    returnedQuantity: {
      type: Number,
      default: 0,
      min: [0, "Returned quantity cannot be negative"],
    },
    costingMethod: { type: String, enum: ["weighted-average", "fifo"] },
    stockAllocations: { type: [stockAllocationSchema], default: undefined },
    costOfGoodsSold: { type: Number, default: null, min: 0 },
  },
  { _id: false }
);

const returnItemSchema = new mongoose.Schema(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    productName: {
      type: String,
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: [1, "Return quantity must be at least 1"],
    },
    salePrice: {
      type: Number,
      required: true,
      min: [0, "Giá bán không được âm"],
    },
    refundAmount: {
      type: Number,
      required: true,
      min: [0, "Refund amount cannot be negative"],
    },
    stockAllocations: { type: [stockAllocationSchema], default: undefined },
    costOfGoodsSold: { type: Number, default: null, min: 0 },
  },
  { _id: false }
);

const returnRecordSchema = new mongoose.Schema(
  {
    returnCode: { type: String, required: true },
    items: { type: [returnItemSchema], required: true },
    totalRefund: { type: Number, required: true, min: 0 },
    totalReturnedCostOfGoodsSold: { type: Number, default: null, min: 0 },
    reason: {
      type: String,
      trim: true,
      maxlength: [500, "Return reason cannot exceed 500 characters"],
      default: "",
    },
    returnedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    returnedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const receiptSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: "Branch",
      required: [true, "Branch is required!"],
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Created by is required!"],
    },
    listProduct: {
      type: [receiptProductSchema],
      required: true,
      validate: {
        validator: function (v) {
          return v && v.length > 0;
        },
        message: "At least one product is required",
      },
    },
    totalCostOfGoodsSold: { type: Number, default: null, min: 0 },
    totalAmount: {
      type: Number,
      required: true,
      min: [0, "Total amount cannot be negative"],
    },
    totalReturnedAmount: {
      type: Number,
      default: 0,
      min: [0, "Total returned amount cannot be negative"],
    },
    totalReturnedCostOfGoodsSold: {
      type: Number,
      default: 0,
      min: [0, "Total returned COGS cannot be negative"],
    },
    returnStatus: {
      type: String,
      enum: ["none", "partial", "full"],
      default: "none",
    },
    returns: {
      type: [returnRecordSchema],
      default: [],
    },
    customerPaid: {
      type: Number,
      default: null, // null = chưa nhập, sẽ tự fill = totalAmount
      min: [0, "Customer paid cannot be negative"],
    },
    paymentMethod: {
      type: String,
      enum: ["cash", "card", "transfer"],
      default: "cash",
    },
    status: {
      type: String,
      enum: ["completed", "cancelled", "pending", "draft", "processing", "stock_error"],
      default: "completed",
    },
    isError: {
      type: Boolean,
      default: false,
    },
    markedErrorBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    markedErrorAt: {
      type: Date,
      default: null,
    },
    errorReason: {
      type: String,
      default: null,
      maxlength: [500, "Error reason cannot exceed 500 characters"],
    },
    paymentInfo: {
      orderCode: { type: Number },
      linkId: { type: String },
      qrCode: { type: String },
      checkoutUrl: { type: String },
      accountNumber: { type: String },
      accountName: { type: String },
      bin: { type: String },
      amount: { type: Number },
      description: { type: String },
      status: {
        type: String,
        enum: ["pending", "paid", "cancelled", "expired", ""],
        default: "",
      },
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

receiptSchema.index({ branchId: 1 });
receiptSchema.index({ createdBy: 1 });
receiptSchema.index({ status: 1 });
receiptSchema.index({ createdAt: -1 });
receiptSchema.index({ paymentMethod: 1 });
receiptSchema.index({ "paymentInfo.orderCode": 1 });
receiptSchema.index({ isError: 1 });
receiptSchema.index({ isError: 1, branchId: 1 });

receiptSchema.index(
  { createdAt: 1 },
  {
    expireAfterSeconds: 15 * 60, // 15 minutes
    partialFilterExpression: { status: "draft" },
  }
);

// Static methods
receiptSchema.statics = {
  async getStats(branchId, period, startDate, endDate) {
    const matchStage = { isError: false, status: { $ne: "draft" } };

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
          pendingCount: {
            $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] },
          },
          completedCount: {
            $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] },
          },
          cancelledCount: {
            $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] },
          },
          totalRevenue: {
            $sum: {
              $cond: [{ $eq: ["$status", "completed"] }, "$totalAmount", 0],
            },
          },
          // Payment method statistics
          cashCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$status", "completed"] },
                    { $eq: ["$paymentMethod", "cash"] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          cashAmount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$status", "completed"] },
                    { $eq: ["$paymentMethod", "cash"] },
                  ],
                },
                "$totalAmount",
                0,
              ],
            },
          },
          transferCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$status", "completed"] },
                    { $eq: ["$paymentMethod", "transfer"] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          transferAmount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$status", "completed"] },
                    { $eq: ["$paymentMethod", "transfer"] },
                  ],
                },
                "$totalAmount",
                0,
              ],
            },
          },
          cardCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$status", "completed"] },
                    { $eq: ["$paymentMethod", "card"] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          cardAmount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$status", "completed"] },
                    { $eq: ["$paymentMethod", "card"] },
                  ],
                },
                "$totalAmount",
                0,
              ],
            },
          },
        },
      },
    ]);

    return (
      result[0] || {
        totalReceipts: 0,
        pendingCount: 0,
        completedCount: 0,
        cancelledCount: 0,
        totalRevenue: 0,
        cashCount: 0,
        cashAmount: 0,
        transferCount: 0,
        transferAmount: 0,
        cardCount: 0,
        cardAmount: 0,
      }
    );
  },

  async generateCode() {
    const lastReceipt = await this.findOne().sort({ createdAt: -1, _id: -1 });
    if (!lastReceipt) return "HD001";
    const lastNumber = parseInt(lastReceipt.code.replace("HD", ""), 10);
    const newNumber = lastNumber + 1;
    return `HD${String(newNumber).padStart(3, "0")}`;
  },

  async createReceipt(data) {
    // Concurrent sales may calculate the same next code. The unique index
    // decides the winner; retry the loser with the latest committed code.
    for (let attempt = 0; attempt < 10; attempt++) {
      const code = await this.generateCode();
      const receipt = new this({ ...data, code });
      try {
        await receipt.save();
        return receipt;
      } catch (error) {
        if (error.code !== 11000 || attempt === 9) throw error;
        await new Promise((resolve) => setTimeout(resolve, 5 * (attempt + 1)));
      }
    }
  },

  async findAllReceipts(filter = {}) {
    // Always exclude draft and error receipts unless explicitly requested
    const { status, ...restFilter } = filter;
    const query = {
      isError: false,
      ...restFilter,
      status: status && status !== "draft" ? status : { $ne: "draft" },
    };
    return this.find(query)
      .populate("branchId", "branchName address")
      .populate("createdBy", "userName name")
      .sort({ createdAt: -1 })
      .lean();
  },

  async findAllReceiptsPaginated(options = {}) {
    const {
      search,
      branchId,
      status,
      paymentMethod,
      period,
      startDate,
      endDate,
      page = 1,
      limit = 20,
      includeErrors = false,
      createdBy,
    } = options;

    // Auto-expire pending transfer payments older than 15 minutes
    const expirationTime = new Date(Date.now() - 15 * 60 * 1000);
    await this.updateMany(
      {
        paymentMethod: "transfer",
        status: "pending",
        "paymentInfo.status": "pending",
        createdAt: { $lt: expirationTime },
      },
      {
        $set: {
          status: "cancelled",
          "paymentInfo.status": "expired",
        },
      }
    );

    // Auto-delete draft receipts older than 15 minutes
    await this.deleteMany({
      status: "draft",
      createdAt: { $lt: expirationTime },
    });

    const query = {
      status: { $ne: "draft" }, // Always exclude draft from list
    };

    if (createdBy) query.createdBy = createdBy;

    if (!includeErrors) {
      query.isError = false;
    }

    if (search && search.trim()) {
      query.code = { $regex: search, $options: "i" };
    }

    if (branchId) {
      query.branchId = new mongoose.Types.ObjectId(String(branchId));
    }

    if (status && status !== "draft") {
      query.status = status;
    }

    if (paymentMethod) {
      query.paymentMethod = paymentMethod;
    }

    // Apply date filter
    const dateFilter = buildDateFilter({ period, startDate, endDate });
    if (dateFilter) {
      Object.assign(query, dateFilter);
    }

    const total = await this.countDocuments(query);
    const skip = (page - 1) * limit;

    const data = await this.find(query)
      .populate("branchId", "branchName address")
      .populate("createdBy", "userName name")
      .populate("markedErrorBy", "userName name")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    return {
      data,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  },

  async findReceiptById(id) {
    const receipt = await this.findById(id)
      .populate("branchId", "branchName address")
      .populate("createdBy", "userName name")
      .populate("markedErrorBy", "userName name")
      .lean();
    if (!receipt) throw new Error("Không tìm thấy hóa đơn");
    return receipt;
  },

  async findReceiptByCode(code) {
    return this.findOne({ code })
      .populate("branchId", "branchName address")
      .populate("createdBy", "userName name")
      .populate("markedErrorBy", "userName name")
      .lean();
  },

  async findReceiptByOrderCode(orderCode) {
    return this.findOne({ "paymentInfo.orderCode": orderCode })
      .populate("branchId", "branchName address")
      .populate("createdBy", "userName name");
  },

  async updatePaymentStatus(orderCode, paymentStatus, status = null) {
    const updateData = { "paymentInfo.status": paymentStatus };
    if (status) updateData.status = status;

    const receipt = await this.findOneAndUpdate(
      { "paymentInfo.orderCode": orderCode },
      updateData,
      { new: true, runValidators: true }
    );
    if (!receipt) throw new Error("Không tìm thấy hóa đơn");
    return receipt;
  },

  async findReceiptsByBranch(branchId, filter = {}) {
    // Always exclude draft from list
    const query = { branchId, status: { $ne: "draft" }, ...filter };
    return this.find(query)
      .populate("branchId", "branchName address")
      .populate("createdBy", "userName name")
      .sort({ createdAt: -1 })
      .lean();
  },

  async findReceiptsByDateRange(startDate, endDate, branchId = null) {
    const query = {
      createdAt: { $gte: startDate, $lte: endDate },
      status: "completed",
      isError: false,
    };
    if (branchId) query.branchId = branchId;
    return this.find(query)
      .populate("branchId", "branchName address")
      .sort({ createdAt: -1 })
      .lean();
  },

  async updateStatus(id, status) {
    const receipt = await this.findByIdAndUpdate(
      id,
      { status },
      { new: true, runValidators: true }
    );
    if (!receipt) throw new Error("Không tìm thấy hóa đơn");
    return receipt;
  },

  async getRevenueByDateRange(startDate, endDate, branchId = null) {
    const matchStage = {
      createdAt: { $gte: startDate, $lte: endDate },
      status: "completed",
      isError: false,
    };
    if (branchId)
      matchStage.branchId = new mongoose.Types.ObjectId(String(branchId));

    const hasCogsExpr = {
      $ne: [{ $ifNull: ["$totalCostOfGoodsSold", null] }, null],
    };

    const netRevenueExpr = {
      $max: [
        0,
        { $subtract: ["$totalAmount", { $ifNull: ["$totalReturnedAmount", 0] }] },
      ],
    };
    const netCogsExpr = {
      $max: [
        0,
        {
          $subtract: [
            "$totalCostOfGoodsSold",
            { $ifNull: ["$totalReturnedCostOfGoodsSold", 0] },
          ],
        },
      ],
    };

    const result = await this.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: netRevenueExpr },
          totalCostOfGoodsSold: {
            $sum: { $cond: [hasCogsExpr, netCogsExpr, 0] },
          },
          costedRevenue: {
            $sum: { $cond: [hasCogsExpr, netRevenueExpr, 0] },
          },
          costedOrders: {
            $sum: { $cond: [hasCogsExpr, 1, 0] },
          },
          uncostedOrders: {
            $sum: { $cond: [hasCogsExpr, 0, 1] },
          },
          count: { $sum: 1 },
        },
      },
      {
        $project: {
          _id: 0,
          totalRevenue: 1,
          totalCostOfGoodsSold: 1,
          costedRevenue: 1,
          grossProfit: {
            $subtract: ["$costedRevenue", "$totalCostOfGoodsSold"],
          },
          costedOrders: 1,
          uncostedOrders: 1,
          count: 1,
        },
      },
    ]);
    return (
      result[0] || {
        totalRevenue: 0,
        totalCostOfGoodsSold: 0,
        costedRevenue: 0,
        grossProfit: 0,
        costedOrders: 0,
        uncostedOrders: 0,
        count: 0,
      }
    );
  },

  async getDailyRevenue(startDate, endDate, branchId = null) {
    const matchStage = {
      createdAt: { $gte: startDate, $lte: endDate },
      status: "completed",
      isError: false,
    };
    if (branchId)
      matchStage.branchId = new mongoose.Types.ObjectId(String(branchId));

    const hasCogsExpr = {
      $ne: [{ $ifNull: ["$totalCostOfGoodsSold", null] }, null],
    };

    const netRevenueExpr = {
      $max: [
        0,
        { $subtract: ["$totalAmount", { $ifNull: ["$totalReturnedAmount", 0] }] },
      ],
    };
    const netCogsExpr = {
      $max: [
        0,
        {
          $subtract: [
            "$totalCostOfGoodsSold",
            { $ifNull: ["$totalReturnedCostOfGoodsSold", 0] },
          ],
        },
      ],
    };

    return this.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: "$createdAt",
              timezone: "Asia/Ho_Chi_Minh",
            },
          },
          revenue: { $sum: netRevenueExpr },
          costOfGoodsSold: {
            $sum: { $cond: [hasCogsExpr, netCogsExpr, 0] },
          },
          costedRevenue: {
            $sum: { $cond: [hasCogsExpr, netRevenueExpr, 0] },
          },
          orders: { $sum: 1 },
        },
      },
      {
        $project: {
          _id: 1,
          revenue: 1,
          costOfGoodsSold: 1,
          grossProfit: { $subtract: ["$costedRevenue", "$costOfGoodsSold"] },
          orders: 1,
        },
      },
      { $sort: { _id: 1 } },
    ]);
  },

  async getTopSellingProducts(startDate, endDate, branchId = null, limit = 10) {
    const matchStage = {
      createdAt: { $gte: startDate, $lte: endDate },
      status: "completed",
      isError: false,
    };
    if (branchId)
      matchStage.branchId = new mongoose.Types.ObjectId(String(branchId));

    return this.aggregate([
      { $match: matchStage },
      { $unwind: "$listProduct" },
      {
        $group: {
          _id: "$listProduct.productId",
          productName: { $first: "$listProduct.productName" },
          totalQuantity: { $sum: "$listProduct.quantity" },
          totalRevenue: {
            $sum: {
              $multiply: ["$listProduct.salePrice", "$listProduct.quantity"],
            },
          },
        },
      },
      { $sort: { totalQuantity: -1 } },
      { $limit: limit },
    ]);
  },

  async getRevenueByPaymentMethod(startDate, endDate, branchId = null) {
    const matchStage = {
      createdAt: { $gte: startDate, $lte: endDate },
      status: "completed",
      isError: false,
    };
    if (branchId)
      matchStage.branchId = new mongoose.Types.ObjectId(String(branchId));

    return this.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: "$paymentMethod",
          totalAmount: { $sum: "$totalAmount" },
          count: { $sum: 1 },
        },
      },
    ]);
  },

  async getLeastSellingProducts(
    startDate,
    endDate,
    branchId = null,
    limit = 10
  ) {
    const matchStage = {
      createdAt: { $gte: startDate, $lte: endDate },
      status: "completed",
      isError: false,
    };
    if (branchId)
      matchStage.branchId = new mongoose.Types.ObjectId(String(branchId));

    const soldProducts = await this.aggregate([
      { $match: matchStage },
      { $unwind: "$listProduct" },
      {
        $group: {
          _id: "$listProduct.productId",
          productName: { $first: "$listProduct.productName" },
          totalQuantity: { $sum: "$listProduct.quantity" },
          totalRevenue: {
            $sum: {
              $multiply: ["$listProduct.salePrice", "$listProduct.quantity"],
            },
          },
        },
      },
    ]);

    let allProducts;
    if (branchId) {
      const branchDoc = await mongoose
        .model("BranchProduct")
        .findOne({ branchId: new mongoose.Types.ObjectId(String(branchId)) })
        .select("products.productId products.status")
        .lean();
      const activeBranchProductIds = (branchDoc?.products || [])
        .filter((p) => p.status !== "inactive")
        .map((p) => p.productId);
      allProducts = activeBranchProductIds.length
        ? await mongoose
            .model("Product")
            .find({ _id: { $in: activeBranchProductIds }, status: "active" })
            .select("_id name")
            .lean()
        : [];
    } else {
      allProducts = await mongoose
        .model("Product")
        .find({ status: "active" })
        .select("_id name")
        .lean();
    }
    const soldProductsMap = new Map(
      soldProducts.map((p) => [p._id.toString(), p])
    );

    const allProductsWithSales = allProducts.map((product) => {
      const sold = soldProductsMap.get(product._id.toString());
      return {
        _id: product._id,
        productName: sold ? sold.productName : product.name,
        totalQuantity: sold ? sold.totalQuantity : 0,
        totalRevenue: sold ? sold.totalRevenue : 0,
      };
    });

    return allProductsWithSales
      .sort((a, b) => a.totalQuantity - b.totalQuantity)
      .slice(0, limit);
  },

  async getRevenueByBranch(startDate, endDate) {
    const matchStage = {
      createdAt: { $gte: startDate, $lte: endDate },
      status: "completed",
      isError: false,
    };

    return this.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: "$branchId",
          totalRevenue: { $sum: "$totalAmount" },
          totalOrders: { $sum: 1 },
        },
      },
      {
        $lookup: {
          from: "branches",
          localField: "_id",
          foreignField: "_id",
          as: "branch",
        },
      },
      { $unwind: "$branch" },
      {
        $project: {
          _id: 1,
          branchName: "$branch.branchName",
          totalRevenue: 1,
          totalOrders: 1,
        },
      },
      { $sort: { totalRevenue: -1 } },
    ]);
  },

  async getSalesByCategory(startDate, endDate, branchId = null) {
    const matchStage = {
      createdAt: { $gte: startDate, $lte: endDate },
      status: "completed",
      isError: false,
    };
    if (branchId)
      matchStage.branchId = new mongoose.Types.ObjectId(String(branchId));

    return this.aggregate([
      { $match: matchStage },
      { $unwind: "$listProduct" },
      {
        $lookup: {
          from: "products",
          localField: "listProduct.productId",
          foreignField: "_id",
          as: "product",
        },
      },
      { $unwind: "$product" },
      {
        $lookup: {
          from: "categories",
          localField: "product.categoryId",
          foreignField: "_id",
          as: "category",
        },
      },
      { $unwind: { path: "$category", preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: "$product.categoryId",
          categoryName: {
            $first: { $ifNull: ["$category.name", "Chưa phân loại"] },
          },
          totalQuantity: { $sum: "$listProduct.quantity" },
          totalRevenue: {
            $sum: {
              $multiply: ["$listProduct.salePrice", "$listProduct.quantity"],
            },
          },
        },
      },
      { $sort: { totalRevenue: -1 } },
    ]);
  },
};

export const Receipt = mongoose.model("Receipt", receiptSchema);
