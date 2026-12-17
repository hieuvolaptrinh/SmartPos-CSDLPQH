import mongoose, { Schema } from "mongoose";
import { stockLotSchema } from "./stockLotSchema.js";
import { makeLot, initializeLots, consumeLots, restoreLots, removeImportLots, inventoryValue, allocationCost, reconcileOpeningLots } from "../utils/fifoInventory.js";
import ApiError from "../utils/apiError.js";

const DEFAULT_MIN_STOCK = 10;

const branchProductSchema = new mongoose.Schema(
  {
    branchId: {
      type: Schema.Types.ObjectId,
      ref: "Branch",
      required: [true, "Branch is required!"],
      unique: true,
    },
    products: [
      {
        productId: {
          type: Schema.Types.ObjectId,
          ref: "Product",
          required: true,
        },
        productCode: { type: String, default: "" },
        stock: {
          type: Number,
          default: 0,
          min: [0, "Stock cannot be negative"],
          validate: {
            validator: Number.isInteger,
            message: "Stock must be an integer",
          },
        },
        stockLots: { type: [stockLotSchema], default: undefined },
        minStock: {
          type: Number,
          default: DEFAULT_MIN_STOCK,
          min: [0, "Định mức tồn tối thiểu không được âm"],
        },
        salePrice: {
          type: Number,
          default: null,
          min: [0, "Giá bán không được âm"],
        },
        avgCost: {
          type: Number,
          default: null,
          min: [0, "Average cost cannot be negative"],
        },
        lastImportPrice: {
          type: Number,
          default: 0,
          min: [0, "Import price cannot be negative"],
        },
        status: {
          type: String,
          enum: ["active", "inactive"],
          default: "active",
        },
        note: { type: String, default: null },
      },
    ],
  },
  { timestamps: true, versionKey: false },
);

branchProductSchema.index({ "products.productId": 1 });

// ============ HELPER FUNCTIONS ============

// Compare the exact snapshot in MongoDB so concurrent sales/imports/stock edits
// cannot overwrite one another. Works on standalone MongoDB as well as replicas.
async function mutateInventory(model, branchId, mutate, create = false) {
  if (create) {
    await model.updateOne({ branchId }, { $setOnInsert: { branchId, products: [] } }, { upsert: true });
  }
  for (let attempt = 0; attempt < 10; attempt++) {
    const snapshot = await model.findOne({ branchId }).lean();
    if (!snapshot) throw new ApiError(404, "Không tìm thấy bản ghi tồn kho");
    const products = snapshot.products.map(p => ({ ...p,
      stockLots: p.stockLots?.map(lot => ({ ...lot })),
    }));
    const result = await mutate(products);
    const validated = new BranchProduct({ ...snapshot, products });
    await validated.validate();
    // The native collection preserves the literal BSON snapshot. Mongoose's
    // query casting would add subdocument defaults to the comparison itself.
    const doc = await model.collection.findOneAndUpdate(
      { _id: snapshot._id, $expr: { $eq: ["$products", { $literal: snapshot.products }] } },
      { $set: { products: validated.toObject().products, updatedAt: new Date() } },
      { returnDocument: "after", includeResultMetadata: false },
    );
    if (doc) return { doc: BranchProduct.hydrate(doc), result };
  }
  throw new ApiError(409, "Tồn kho đang thay đổi, vui lòng thử lại");
}

const saleCost = (product, item, stockAllocations) => {
  const allocatedCost = allocationCost(stockAllocations);
  const remainingValue = inventoryValue(product.stockLots);
  const usesAverage = product.avgCost != null && allocatedCost != null && remainingValue != null
    && (product.avgCost > 0 || allocatedCost + remainingValue === 0);
  return {
    ...item,
    stockAllocations,
    costingMethod: usesAverage ? "weighted-average" : "fifo",
    costOfGoodsSold: usesAverage
      ? Math.round(product.avgCost * item.quantity)
      : allocatedCost,
  };
};

const findInventoryProduct = (products, productId) => {
  const product = products.find(p => String(p.productId) === String(productId));
  if (!product) throw new ApiError(404, "Không tìm thấy tồn kho cho sản phẩm này");
  return product;
};

const costInfo = (product) => ({
  stockLots: product.stockLots || [],
  inventoryValue: product.stock === 0 ? 0 : inventoryValue(product.stockLots),
  costingMethod: "FIFO",
});

// ============ STATIC METHODS ============

branchProductSchema.statics = {
  // ============ STATS ============
  async getStats(branchId) {
    if (branchId) return this.findByBranch(branchId, { statsOnly: true });
    const { Branch } = await import("./branchModel.js");
    const branches = await Branch.find({ isDeleted: { $ne: true } }, "_id").lean();
    const pipeline = [
      { $match: { branchId: { $in: branches.map(branch => branch._id) } } },
      { $unwind: "$products" },
      {
        $group: {
          _id: null,
          totalItems: { $sum: 1 },
          totalQuantity: { $sum: "$products.stock" },
          lowStockCount: {
            $sum: {
              $cond: [
                { $lte: ["$products.stock", "$products.minStock"] },
                1,
                0,
              ],
            },
          },
        },
      },
    ];

    const result = await this.aggregate(pipeline);
    return result[0] || { totalItems: 0, totalQuantity: 0, lowStockCount: 0 };
  },

  /**
   * Get aggregated stock by product (admin - all branches view)
   * Hỗ trợ search theo name, barcode và productCode
   */
  async findAggregatedByProduct(options = {}) {
    const { Branch } = await import("./branchModel.js");
    const branches = await Branch.find({ isDeleted: { $ne: true } }, "_id").lean();
    const branchFilter = { branchId: { $in: branches.map(branch => branch._id) } };
    const { search, page = 1, limit = 20, lowStockOnly = false } = options;
    const searchTerm = search?.trim();

    // Tìm productIds có productCode match trước (nếu có search)
    let productIdsFromCode = [];
    if (searchTerm) {
      const codeMatches = await this.aggregate([
        { $match: branchFilter },
        { $unwind: "$products" },
        {
          $match: {
            "products.productCode": { $regex: searchTerm, $options: "i" },
          },
        },
        { $group: { _id: "$products.productId" } },
      ]);
      productIdsFromCode = codeMatches.map((m) => m._id);
    }

    const pipeline = [
      { $match: branchFilter },
      { $unwind: "$products" },
      {
        $group: {
          _id: "$products.productId",
          totalStock: { $sum: "$products.stock" },
          totalInventoryValue: {
            $sum: { $reduce: {
              input: { $ifNull: ["$products.stockLots", []] }, initialValue: 0,
              in: { $add: ["$$value", { $multiply: ["$$this.remainingQuantity", { $ifNull: ["$$this.importPrice", 0] }] }] },
            } },
          },
          unknownCost: { $max: { $cond: [{ $or: [
            { $and: [{ $ne: ["$products.stock", 0] }, { $eq: [{ $ifNull: ["$products.stockLots", null] }, null] }] },
            { $anyElementTrue: [{ $map: {
              input: { $ifNull: ["$products.stockLots", []] }, as: "lot",
              in: { $and: [{ $gt: ["$$lot.remainingQuantity", 0] }, { $eq: [{ $ifNull: ["$$lot.importPrice", null] }, null] }] },
            } }] },
          ] }, 1, 0] } },
          totalMinStock: { $sum: "$products.minStock" },
          branchCount: { $sum: 1 },
          latestUpdate: { $max: "$updatedAt" },
        },
      },
      {
        $lookup: {
          from: "products",
          localField: "_id",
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
      {
        $addFields: {
          "product.categoryId": { $arrayElemAt: ["$category", 0] },
        },
      },
    ];

    // Search: match by name, barcode, OR productCode
    if (searchTerm) {
      const searchConditions = [
        { "product.name": { $regex: searchTerm, $options: "i" } },
        { "product.barcode": { $regex: searchTerm, $options: "i" } },
      ];
      if (productIdsFromCode.length > 0) {
        searchConditions.push({ _id: { $in: productIdsFromCode } });
      }
      pipeline.push({ $match: { $or: searchConditions } });
    }

    if (lowStockOnly) {
      pipeline.push({
        $match: {
          $expr: {
            $lte: [
              "$totalStock",
              { $divide: ["$totalMinStock", "$branchCount"] },
            ],
          },
        },
      });
    }

    pipeline.push({
      $project: {
        _id: "$_id",
        productId: "$product",
        productCode: "$product.barcode",
        stock: "$totalStock",
        inventoryValue: { $cond: [{ $eq: ["$unknownCost", 1] }, null, "$totalInventoryValue"] },
        costingMethod: { $literal: "FIFO" },
        minStock: {
          $round: [{ $divide: ["$totalMinStock", "$branchCount"] }, 0],
        },
        branchCount: "$branchCount",
        updatedAt: "$latestUpdate",
        isAggregated: { $literal: true },
      },
    });

    pipeline.push({ $sort: { updatedAt: -1 } });

    const countResult = await this.aggregate([
      ...pipeline,
      { $count: "total" },
    ]);
    const total = countResult[0]?.total || 0;

    pipeline.push({ $skip: (page - 1) * limit }, { $limit: limit });
    const data = await this.aggregate(pipeline);

    return {
      data,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  },

  // Get all stock with branch filter
  async findAll(options = {}) {
    const {
      branchId,
      search,
      page = 1,
      limit = 20,
      lowStockOnly = false,
    } = options;

    const pipeline = [
      { $unwind: "$products" },
      {
        $lookup: {
          from: "branches",
          localField: "branchId",
          foreignField: "_id",
          as: "branch",
        },
      },
      {
        $lookup: {
          from: "products",
          localField: "products.productId",
          foreignField: "_id",
          as: "product",
        },
      },
      { $unwind: { path: "$branch", preserveNullAndEmptyArrays: true } },
      { $unwind: "$product" },
      {
        $lookup: {
          from: "categories",
          localField: "product.categoryId",
          foreignField: "_id",
          as: "category",
        },
      },
      {
        $addFields: {
          "product.categoryId": { $arrayElemAt: ["$category", 0] },
        },
      },
    ];

    if (branchId) {
      pipeline.unshift({
        $match: { branchId: new mongoose.Types.ObjectId(String(branchId)) },
      });
    }

    if (search?.trim()) {
      pipeline.push({
        $match: {
          $or: [
            { "product.name": { $regex: search, $options: "i" } },
            { "product.barcode": { $regex: search, $options: "i" } },
            { "products.productCode": { $regex: search, $options: "i" } },
          ],
        },
      });
    }

    if (lowStockOnly) {
      pipeline.push({
        $match: { $expr: { $lte: ["$products.stock", "$products.minStock"] } },
      });
    }

    pipeline.push({
      $project: {
        _id: "$products._id",
        branchId: "$branch",
        productId: "$product",
        productCode: {
          $cond: [
            { $gt: [{ $strLenCP: { $ifNull: ["$products.productCode", ""] } }, 0] },
            "$products.productCode",
            "$product.barcode",
          ],
        },
        stock: "$products.stock",
        minStock: "$products.minStock",
        salePrice: "$products.salePrice",
        avgCost: "$products.avgCost",
        lastImportPrice: "$products.lastImportPrice",
        stockLots: "$products.stockLots",
        status: "$products.status",
        note: "$products.note",
        updatedAt: "$updatedAt",
      },
    });

    pipeline.push({ $sort: { updatedAt: -1 } });

    const countResult = await this.aggregate([
      ...pipeline,
      { $count: "total" },
    ]);
    const total = countResult[0]?.total || 0;

    pipeline.push({ $skip: (page - 1) * limit }, { $limit: limit });
    const data = (await this.aggregate(pipeline)).map(p => ({ ...p, ...costInfo(p) }));

    return {
      data,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  },

  async findByBranch(branchId, options = {}) {
    const { Product } = await import("./productModel.js");
    const { Branch } = await import("./branchModel.js");
    const branch = await Branch.findById(branchId, "branchName").lean();
    const { search, page = 1, limit = 20, lowStockOnly = false, statsOnly = false } = options;
    const pipeline = [
      {
        $lookup: {
          from: this.collection.name,
          let: { productId: "$_id" },
          pipeline: [
            { $match: { branchId: new mongoose.Types.ObjectId(branchId) } },
            { $project: { updatedAt: 1, item: { $first: { $filter: {
              input: "$products",
              as: "item",
              cond: { $eq: ["$$item.productId", "$$productId"] },
            } } } } },
          ],
          as: "branchInventory",
        },
      },
      { $set: { branchInventory: { $first: "$branchInventory" } } },
      { $set: {
        stock: { $ifNull: ["$branchInventory.item.stock", 0] },
        minStock: { $ifNull: ["$branchInventory.item.minStock", DEFAULT_MIN_STOCK] },
      } },
    ];

    if (statsOnly) {
      const [stats] = await Product.aggregate([...pipeline, { $group: {
        _id: null,
        totalItems: { $sum: 1 },
        totalQuantity: { $sum: "$stock" },
        lowStockCount: { $sum: { $cond: [{ $lte: ["$stock", "$minStock"] }, 1, 0] } },
      } }]);
      return stats || { totalItems: 0, totalQuantity: 0, lowStockCount: 0 };
    }

    if (search?.trim()) {
      const term = { $regex: search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
      pipeline.push({ $match: { $or: [
        { name: term }, { barcode: term }, { "branchInventory.item.productCode": term },
      ] } });
    }
    if (lowStockOnly) pipeline.push({ $match: { $expr: { $lte: ["$stock", "$minStock"] } } });

    const [result] = await Product.aggregate([...pipeline, { $facet: {
      count: [{ $count: "total" }],
      rows: [
        { $sort: { stock: -1, _id: 1 } },
        { $skip: (page - 1) * limit },
        { $limit: limit },
        { $lookup: { from: "categories", localField: "categoryId", foreignField: "_id", as: "category" } },
        { $set: { category: { $first: "$category" } } },
        { $project: {
          _id: { $ifNull: ["$branchInventory.item._id", "$_id"] },
          hasStockRecord: { $ne: [{ $ifNull: ["$branchInventory.item._id", null] }, null] },
          productId: {
            _id: "$_id", name: "$name", barcode: "$barcode", unit: "$unit", images: "$images",
            status: "$status", categoryId: { _id: "$category._id", name: "$category.name" },
          },
          productCode: { $cond: [
            { $ne: [{ $ifNull: ["$branchInventory.item.productCode", ""] }, ""] },
            "$branchInventory.item.productCode", "$barcode",
          ] },
          stock: 1, minStock: 1,
          salePrice: { $ifNull: ["$branchInventory.item.salePrice", null] },
          avgCost: { $ifNull: ["$branchInventory.item.avgCost", null] },
          lastImportPrice: "$branchInventory.item.lastImportPrice",
          stockLots: "$branchInventory.item.stockLots",
          status: { $cond: [
            { $or: [{ $eq: ["$status", "inactive"] }, { $eq: ["$branchInventory.item.status", "inactive"] }] },
            "inactive", "active",
          ] },
          note: "$branchInventory.item.note",
          updatedAt: { $ifNull: ["$branchInventory.updatedAt", "$updatedAt"] },
        } },
      ],
    } }]);
    const total = result.count[0]?.total || 0;
    return {
      data: result.rows.map(row => ({ ...row, branchId: branch, ...costInfo(row) })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  },

  async ensureProductInBranch(branchId, product) {
    try {
      await this.updateOne({ branchId }, { $setOnInsert: { branchId, products: [] } }, { upsert: true });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
    await this.updateOne(
      { branchId, "products.productId": { $ne: product._id } },
      { $push: { products: { productId: product._id, productCode: product.barcode } } },
    );
    const inventory = await this.findOne({ branchId, "products.productId": product._id }, { "products.$": 1 });
    return inventory.products[0];
  },

  // ============ SINGLE ITEM GETTERS ============

  async findByProduct(productId) {
    const docs = await this.find({ "products.productId": productId })
      .populate("branchId", "branchName address phone")
      .populate({
        path: "products.productId",
        select: "name barcode unit images categoryId currentSalePrice status",
        populate: { path: "categoryId", select: "name" },
      })
      .lean();

    return docs
      .map((doc) => {
        const item = doc.products.find(
          (p) => p.productId && String(p.productId._id || p.productId) === String(productId),
        );
        if (!item) return null;
        return {
          _id: item._id,
          branchId: doc.branchId,
          productId: item.productId,
          productCode: item.productCode || item.productId?.barcode || "",
          stock: item.stock ?? 0,
          minStock: item.minStock ?? DEFAULT_MIN_STOCK,
          salePrice: item.salePrice ?? null,
          lastImportPrice: item.lastImportPrice || 0,
          ...costInfo(item),
          status: item.status || "active",
          note: item.note || null,
          updatedAt: doc.updatedAt,
        };
      })
      .filter(Boolean);
  },

  async setMinStock(branchId, productId, minStock) {
    if (minStock < 0) {
      throw new ApiError(400, "Định mức tồn kho tối thiểu không được âm");
    }
    const result = await this.findOneAndUpdate(
      { branchId, "products.productId": productId },
      {
        $set: { "products.$.minStock": minStock },
        $currentDate: { updatedAt: true },
      },
      { new: true, runValidators: true },
    );
    if (!result) throw new ApiError(404, "Không tìm thấy bản ghi tồn kho tại chi nhánh");
    return result;
  },

  async getLowStockByBranch(branchId) {
    const result = await this.findByBranch(branchId, {
      lowStockOnly: true,
      page: 1,
      limit: 1000,
    });
    return result.data;
  },

  async getStock(branchId, productId) {
    const doc = await this.findOne(
      { branchId, "products.productId": productId },
      { "products.$": 1 },
    );
    return doc?.products[0]?.stock ?? 0;
  },

  async getSalePrice(branchId, productId) {
    const doc = await this.findOne(
      { branchId, "products.productId": productId },
      { "products.$": 1 },
    );
    return doc?.products[0]?.salePrice ?? 0;
  },

  async getProductInfo(branchId, productId) {
    if (!branchId || !productId) {
      return { stock: 0, salePrice: 0, minStock: DEFAULT_MIN_STOCK, lastImportPrice: 0, status: "active" };
    }

    try {
      const doc = await this.findOne(
        { branchId, "products.productId": productId },
        { "products.$": 1 },
      );

      if (doc?.products?.[0]) {
        const product = doc.products[0];
        return {
          stock: product.stock ?? 0,
          salePrice: product.salePrice ?? null,
          avgCost: product.avgCost ?? null,
          minStock: product.minStock ?? DEFAULT_MIN_STOCK,
          lastImportPrice: product.lastImportPrice ?? 0,
          ...costInfo(product),
          status: product.status || "active",
        };
      }

      return { stock: 0, salePrice: null, avgCost: 0, minStock: DEFAULT_MIN_STOCK, lastImportPrice: 0, status: "active" };
    } catch (error) {
      console.error("Error getting product info:", error);
      return { stock: 0, salePrice: 0, minStock: DEFAULT_MIN_STOCK, lastImportPrice: 0, status: "active" };
    }
  },

  // Find product in branch by barcode
  async findByBarcode(branchId, barcode) {
    const { Product } = await import("./productModel.js");

    // First find product by barcode
    const product = await Product.findOne({ barcode }).lean();
    if (!product) return null;

    // Then check if product exists in branch stock
    const doc = await this.findOne({ branchId })
      .populate("branchId", "branchName")
      .lean();

    if (!doc) return null;

    const branchProduct = doc.products.find(
      (p) => p.productId.toString() === product._id.toString(),
    );

    if (!branchProduct) return null;

    return {
      _id: branchProduct._id,
      branchId: doc.branchId,
      productId: {
        _id: product._id,
        name: product.name,
        barcode: product.barcode,
        unit: product.unit,
        images: product.images,
      },
      productCode: branchProduct.productCode || product.barcode || "",
      stock: branchProduct.stock,
      minStock: branchProduct.minStock ?? DEFAULT_MIN_STOCK,
      salePrice: branchProduct.salePrice ?? null,
      lastImportPrice: branchProduct.lastImportPrice || 0,
      ...costInfo(branchProduct),
      status: branchProduct.status || "active",
      note: branchProduct.note || null,
      updatedAt: doc.updatedAt,
    };
  },

  // ============ STOCK OPERATIONS ============

  async increaseStock(branchId, productId, quantity) {
    return this.restoreReceiptStock(branchId, productId, quantity);
  },

  async decreaseStock(branchId, productId, quantity) {
    const { doc } = await this.decreaseStockIfAvailable(branchId, productId, quantity);
    return doc;
  },

  async decreaseStockIfAvailable(branchId, productId, quantity) {
    return mutateInventory(this, branchId, products => {
      const stockAllocations = consumeLots(findInventoryProduct(products, productId), quantity);
      return { stockAllocations, costOfGoodsSold: allocationCost(stockAllocations) };
    });
  },

  async reserveReceiptItems(branchId, items) {
    const { result } = await mutateInventory(this, branchId, products => items.map(rawItem => {
      const item = rawItem.toObject ? rawItem.toObject() : rawItem;
      const product = findInventoryProduct(products, item.productId);
      return saleCost(product, item, consumeLots(product, item.quantity));
    }));
    return result;
  },

  async replaceReceiptItems(branchId, oldItems, newItems) {
    const { result } = await mutateInventory(this, branchId, products => {
      for (const item of oldItems) restoreLots(findInventoryProduct(products, item.productId), item.quantity, item.stockAllocations);
      return newItems.map(rawItem => {
        const item = rawItem.toObject ? rawItem.toObject() : rawItem;
        const product = findInventoryProduct(products, item.productId);
        let stockAllocations;
        if (item.stockAllocations?.length) {
          // Internal rollback restores exactly the original allocation.
          stockAllocations = item.stockAllocations;
          for (const allocation of stockAllocations) {
            const lot = product.stockLots.find(l => l.lotId === allocation.lotId);
            if (!lot || lot.remainingQuantity < allocation.quantity) throw new ApiError(409, "Lô gốc không còn đủ hàng để hoàn tác");
            lot.remainingQuantity -= allocation.quantity;
            product.stock -= allocation.quantity;
          }
        } else stockAllocations = consumeLots(product, item.quantity);
        return item.stockAllocations?.length ? { ...item, stockAllocations } : saleCost(product, item, stockAllocations);
      });
    });
    return result;
  },

  async restoreReceiptStock(branchId, productId, quantity, allocations) {
    const { doc } = await mutateInventory(this, branchId, products => {
      restoreLots(findInventoryProduct(products, productId), quantity, allocations);
    });
    return doc;
  },

  // Restore all lines in one atomic update when cancelling or rolling back a sale.
  async restoreReceiptItems(branchId, items) {
    const { doc } = await mutateInventory(this, branchId, products => {
      for (const item of items) {
        const product = findInventoryProduct(products, item.productId);
        const priorStock = product.stock;
        const priorValue = priorStock === 0 ? 0
          : product.avgCost != null ? priorStock * product.avgCost : inventoryValue(product.stockLots);
        restoreLots(product, item.quantity, item.stockAllocations);
        if (item.costingMethod === "weighted-average" && item.costOfGoodsSold != null && priorValue != null) {
          product.avgCost = (priorValue + item.costOfGoodsSold) / product.stock;
        }
      }
    });
    return doc;
  },

  async adjustStock(branchId, productId, stock, importPrice, expectedStock) {
    return this.bulkUpdateStock(branchId, [{ productId, stock, importPrice, expectedStock }]);
  },

  async reconcileOpeningLots(branchId, productId, openingLots) {
    const { doc } = await mutateInventory(this, branchId, products => {
      const product = findInventoryProduct(products, productId);
      reconcileOpeningLots(product, openingLots);
      const value = inventoryValue(product.stockLots);
      if (value != null && product.stock > 0) product.avgCost = value / product.stock;
    });
    return doc;
  },

  // ============ UPDATE OPERATIONS ============

  async updateNote(branchId, id, note) {
    const result = await this.findOneAndUpdate(
      { branchId, "products._id": id },
      { $set: { "products.$.note": note }, $currentDate: { updatedAt: true } },
      { new: true },
    );
    if (!result) throw new Error("Không tìm thấy bản ghi tồn kho");
    return result;
  },

  async updateSalePrice(branchId, id, salePrice, expectedPrice) {
    const result = await this.findOneAndUpdate(
      { branchId, products: { $elemMatch: { _id: id, salePrice: expectedPrice } } },
      {
        $set: { "products.$.salePrice": salePrice },
        $currentDate: { updatedAt: true },
      },
      { new: true },
    );
    if (!result) throw new Error("Không tìm thấy bản ghi tồn kho");
    return result;
  },

  async updateMinStock(branchId, id, minStock) {
    const result = await this.findOneAndUpdate(
      { branchId, "products._id": id },
      {
        $set: { "products.$.minStock": minStock },
        $currentDate: { updatedAt: true },
      },
      { new: true },
    );
    if (!result) throw new Error("Không tìm thấy bản ghi tồn kho");
    return result;
  },

  async updateStatus(branchId, id, status) {
    const result = await this.findOneAndUpdate(
      { branchId, "products._id": id },
      {
        $set: { "products.$.status": status },
        $currentDate: { updatedAt: true },
      },
      { new: true },
    );
    if (!result) throw new Error("Không tìm thấy bản ghi tồn kho");
    return result;
  },

  async bulkUpdateStock(branchId, items) {
    const { doc } = await mutateInventory(this, branchId, products => {
      for (const item of items) {
        let product = products.find(p => String(p.productId) === String(item.productId));
        if (!product) {
          product = { productId: item.productId, stock: 0, minStock: DEFAULT_MIN_STOCK, stockLots: [] };
          products.push(product);
        }
        if (item.minStock !== undefined) {
          if (item.minStock < 0) throw new ApiError(400, "Định mức tồn kho tối thiểu không được âm");
          product.minStock = item.minStock;
        }
        if (item.stock === undefined) continue;
        if (!Number.isInteger(item.stock) || item.stock < 0) throw new ApiError(400, "Tồn kho phải là số nguyên không âm");
        initializeLots(product);
        if (item.expectedStock !== undefined && item.expectedStock !== product.stock) {
          throw new ApiError(409, "Tồn kho đã thay đổi. Vui lòng kiểm tra lại.");
        }
        const difference = item.stock - product.stock;
        if (difference > 0) {
          const priorValue = product.stock === 0 ? 0
            : product.avgCost != null ? product.stock * product.avgCost : inventoryValue(product.stockLots);
          product.stockLots.push(makeLot(difference, item.importPrice ?? null));
          product.avgCost = priorValue != null && item.importPrice != null
            ? (priorValue + difference * item.importPrice) / item.stock : null;
          product.stock = item.stock;
        } else if (difference < 0) consumeLots(product, -difference);
      }
    }, true);
    return doc;
  },

  // ============ PRODUCT/BRANCH SYNC ============

  // Add new product to all active branches (called when admin creates a product)
  async addProductToAllBranches(productId, salePrice = null, productCode = "") {
    await this.syncCatalogProducts([{ _id: productId, barcode: productCode }], salePrice);
  },

  async syncCatalogProducts(products, salePrice = null) {
    if (!products.length) return;
    const { Branch } = await import("./branchModel.js");
    const branches = await Branch.find({ isDeleted: { $ne: true } }, "_id").lean();
    if (!branches.length) return;

    await this.bulkWrite(branches.map(branch => ({
      updateOne: {
        filter: { branchId: branch._id },
        update: { $setOnInsert: { branchId: branch._id, products: [] } },
        upsert: true,
      },
    })));

    for (const branch of branches) {
      const writes = products.map(product => ({
        updateOne: {
          filter: { branchId: branch._id, "products.productId": { $ne: product._id } },
          update: { $push: { products: {
            productId: product._id,
            productCode: product.barcode || "",
            stock: 0,
            salePrice,
          } } },
        },
      }));
      await this.bulkWrite(writes, { ordered: false });
    }
  },

  // Initialize new branch with all products (called when creating branch)
  async initBranchWithAllProducts(branchId) {
    const existing = await this.findOne({ branchId });
    if (existing) return existing;

    const { Product } = await import("./productModel.js");
    const allProducts = await Product.find({}, "_id barcode");

    const branchProduct = new this({
      branchId,
      products: allProducts.map((p) => ({
        productId: p._id,
        productCode: p.barcode || "",
        stock: 0,
        minStock: DEFAULT_MIN_STOCK,
        salePrice: null,
      })),
    });

    await branchProduct.save();
    return branchProduct;
  },

  // Remove product from specific branch
  async removeProduct(branchId, productId) {
    return this.findOneAndUpdate(
      { branchId },
      { $pull: { products: { productId } } },
      { new: true },
    );
  },

  // Remove product from all branches (if needed for cleanup)
  async removeProductFromAllBranches(productId) {
    await this.updateMany({}, { $pull: { products: { productId } } });
  },

  // ============ BULK OPERATIONS ============

  async bulkIncreaseStock(branchId, items, receiptId, receivedAt = new Date(), batch = null) {
    if (!receiptId) throw new ApiError(400, "Phiếu nhập là bắt buộc để tạo lô FIFO");
    const { Product } = await import("./productModel.js");
    const productDocs = await Product.find({ _id: { $in: items.map(i => i.productId) } }).select("barcode");
    const barcodeMap = new Map(productDocs.map(p => [String(p._id), p.barcode || ""]));
    const { doc } = await mutateInventory(this, branchId, products => {
      const alreadyApplied = products.some(product => product.stockLots?.some(lot =>
        String(lot.importReceiptId) === String(receiptId) && (!batch || lot.batchCode === batch.batchCode)
      ));
      if (alreadyApplied) {
        throw new ApiError(409, "Phiếu nhập đã được cập nhật vào kho");
      }
      items.forEach((item, index) => {
        if (!Number.isInteger(item.quantity) || item.quantity < 0 || !Number.isFinite(item.importPrice) || item.importPrice < 0) {
          throw new ApiError(400, "Số lượng hoặc giá nhập không hợp lệ");
        }
        const defaultCode = barcodeMap.get(String(item.productId)) || "";
        let product = products.find(p => String(p.productId) === String(item.productId));
        if (!product) {
          product = { productId: item.productId, productCode: item.productCode || defaultCode, stock: 0, stockLots: [], minStock: DEFAULT_MIN_STOCK,
            salePrice: null };
          products.push(product);
        }
        initializeLots(product);
        if (item.quantity === 0) return;
        const oldStock = product.stock || 0;
        const knownValue = inventoryValue(product.stockLots);
        const useStoredAverage = product.avgCost != null && (product.avgCost > 0 || knownValue === 0);
        const priorValue = oldStock === 0 ? 0
          : knownValue != null && useStoredAverage ? oldStock * product.avgCost : knownValue;
        const nextStock = oldStock + item.quantity;
        product.avgCost = priorValue === null ? null
          : (priorValue + item.quantity * item.importPrice) / nextStock;
        product.stockLots.push(makeLot(item.quantity, item.importPrice, {
          lotId: batch ? `${receiptId}:${batch._id}:${item.lineIndex}` : `${receiptId}:${index}`,
          batchCode: batch?.batchCode, importReceiptId: receiptId, receivedAt, source: "import",
        }));
        product.stock = nextStock;
        product.lastImportPrice = item.importPrice;
        product.productCode = item.productCode || product.productCode || defaultCode;
      });
    }, true);
    return doc;
  },

  // Import cancellation removes its own unconsumed lots, never another lot.
  async bulkDecreaseStock(branchId, items, receiptId, batchCode) {
    if (!receiptId) throw new ApiError(400, "Thiếu phiếu nhập để hoàn tác lô FIFO");
    const { doc } = await mutateInventory(this, branchId, products => {
      for (const productId of new Set(items.filter(i => i.quantity !== 0).map(i => String(i.productId)))) {
        const product = findInventoryProduct(products, productId);
        const removed = product.stockLots?.filter(lot => String(lot.importReceiptId) === String(receiptId) &&
          (!batchCode || lot.batchCode === batchCode)) || [];
        const priorValue = product.avgCost != null ? product.stock * product.avgCost : inventoryValue(product.stockLots);
        removeImportLots(product, receiptId, batchCode);
        const value = priorValue == null ? inventoryValue(product.stockLots)
          : priorValue - removed.reduce((sum, lot) => sum + lot.remainingQuantity * lot.importPrice, 0);
        product.avgCost = product.stock > 0 && value != null ? Math.max(0, value / product.stock) : null;
      }
    });
    return doc;
  },
};

export const BranchProduct = mongoose.model(
  "BranchProduct",
  branchProductSchema,
);
