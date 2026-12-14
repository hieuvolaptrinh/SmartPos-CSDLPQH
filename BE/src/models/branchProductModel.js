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
          default: 0,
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
    const pipeline = [
      { $unwind: "$products" },
      { $match: { "products.status": { $ne: "inactive" } } },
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

    if (branchId) {
      pipeline.unshift({
        $match: { branchId: new mongoose.Types.ObjectId(String(branchId)) },
      });
    }

    const result = await this.aggregate(pipeline);
    return result[0] || { totalItems: 0, totalQuantity: 0, lowStockCount: 0 };
  },

  /**
   * Get aggregated stock by product (admin - all branches view)
   * Hỗ trợ search theo name, barcode và productCode
   */
  async findAggregatedByProduct(options = {}) {
    const { search, page = 1, limit = 20, lowStockOnly = false } = options;
    const searchTerm = search?.trim();

    // Tìm productIds có productCode match trước (nếu có search)
    let productIdsFromCode = [];
    if (searchTerm) {
      const codeMatches = await this.aggregate([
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
      { $unwind: "$products" },
      { $match: { "products.status": { $ne: "inactive" } } },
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

  // Get stock by specific branch (optimized with populate)
  async findByBranch(branchId, options = {}) {
    const { search, page = 1, limit = 20, lowStockOnly = false } = options;

    // Build aggregation pipeline for TRUE pagination at DB level
    const pipeline = [
      // Match branch
      { $match: { branchId: new mongoose.Types.ObjectId(branchId) } },
      
      // Unwind products array
      { $unwind: "$products" },
      
      // Filter by status (active only by default)
      { $match: { "products.status": { $ne: "deleted" } } },
      
      // Apply lowStock filter if needed
      ...(lowStockOnly
        ? [{ $match: { $expr: { $lte: ["$products.stock", "$products.minStock"] } } }]
        : []),
      
      // Lookup product details
      {
        $lookup: {
          from: "products",
          localField: "products.productId",
          foreignField: "_id",
          as: "productDetails",
        },
      },
      { $unwind: "$productDetails" },
      
      // Lookup category
      {
        $lookup: {
          from: "categories",
          localField: "productDetails.categoryId",
          foreignField: "_id",
          as: "categoryDetails",
        },
      },
      {
        $unwind: {
          path: "$categoryDetails",
          preserveNullAndEmptyArrays: true,
        },
      },
      
      // Lookup branch details
      {
        $lookup: {
          from: "branches",
          localField: "branchId",
          foreignField: "_id",
          as: "branchDetails",
        },
      },
      { $unwind: { path: "$branchDetails", preserveNullAndEmptyArrays: true } },
      
      // Apply search filter if provided
      ...(search?.trim()
        ? [
            {
              $match: {
                $or: [
                  { "productDetails.name": { $regex: search, $options: "i" } },
                  { "productDetails.barcode": { $regex: search, $options: "i" } },
                  { "products.productCode": { $regex: search, $options: "i" } },
                ],
              },
            },
          ]
        : []),
      
      // Project final shape
      {
        $project: {
          _id: "$products._id",
          branchId: {
            _id: "$branchDetails._id",
            branchName: "$branchDetails.branchName",
          },
          productId: {
            _id: "$productDetails._id",
            name: "$productDetails.name",
            barcode: "$productDetails.barcode",
            unit: "$productDetails.unit",
            images: "$productDetails.images",
            categoryId: {
              _id: "$categoryDetails._id",
              name: "$categoryDetails.name",
            },
          },
          productCode: {
            $cond: [
              { $gt: [{ $strLenCP: { $ifNull: ["$products.productCode", ""] } }, 0] },
              "$products.productCode",
              "$productDetails.barcode",
            ],
          },
          stock: "$products.stock",
          minStock: "$products.minStock",
          salePrice: "$products.salePrice",
          lastImportPrice: "$products.lastImportPrice",
          stockLots: "$products.stockLots",
          status: "$products.status",
          note: "$products.note",
          updatedAt: "$updatedAt",
        },
      },
      
      // Sort by stock descending
      { $sort: { stock: -1 } },
    ];

    // Get total count
    const countPipeline = [...pipeline, { $count: "total" }];
    const countResult = await this.aggregate(countPipeline);
    const total = countResult[0]?.total || 0;

    // Apply pagination
    const dataPipeline = [
      ...pipeline,
      { $skip: (page - 1) * limit },
      { $limit: limit },
    ];

    const data = (await this.aggregate(dataPipeline)).map(p => ({ ...p, ...costInfo(p) }));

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
          salePrice: item.salePrice || item.productId?.currentSalePrice || 0,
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
          avgCost: product.avgCost ?? product.lastImportPrice ?? 0,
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
      salePrice: branchProduct.salePrice || product.currentSalePrice || 0,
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
      const stockAllocations = consumeLots(findInventoryProduct(products, item.productId), item.quantity);
      return { ...item, stockAllocations, costOfGoodsSold: allocationCost(stockAllocations) };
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
        return { ...item, stockAllocations, costOfGoodsSold: allocationCost(stockAllocations) };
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
        restoreLots(findInventoryProduct(products, item.productId), item.quantity, item.stockAllocations);
      }
    });
    return doc;
  },

  async adjustStock(branchId, productId, stock, importPrice) {
    return this.bulkUpdateStock(branchId, [{ productId, stock, importPrice }]);
  },

  async reconcileOpeningLots(branchId, productId, openingLots) {
    const { doc } = await mutateInventory(this, branchId, products => {
      reconcileOpeningLots(findInventoryProduct(products, productId), openingLots);
    });
    return doc;
  },

  // ============ UPDATE OPERATIONS ============

  async updateNote(id, note) {
    const result = await this.findOneAndUpdate(
      { "products._id": id },
      { $set: { "products.$.note": note }, $currentDate: { updatedAt: true } },
      { new: true },
    );
    if (!result) throw new Error("Không tìm thấy bản ghi tồn kho");
    return result;
  },

  async updateSalePrice(id, salePrice) {
    const result = await this.findOneAndUpdate(
      { "products._id": id },
      {
        $set: { "products.$.salePrice": salePrice },
        $currentDate: { updatedAt: true },
      },
      { new: true },
    );
    if (!result) throw new Error("Không tìm thấy bản ghi tồn kho");
    return result;
  },

  async updateMinStock(id, minStock) {
    const result = await this.findOneAndUpdate(
      { "products._id": id },
      {
        $set: { "products.$.minStock": minStock },
        $currentDate: { updatedAt: true },
      },
      { new: true },
    );
    if (!result) throw new Error("Không tìm thấy bản ghi tồn kho");
    return result;
  },

  async updateStatus(id, status) {
    const result = await this.findOneAndUpdate(
      { "products._id": id },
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
        const difference = item.stock - product.stock;
        if (difference > 0) {
          product.stockLots.push(makeLot(difference, item.importPrice ?? null));
          product.stock = item.stock;
        } else if (difference < 0) consumeLots(product, -difference);
      }
    }, true);
    return doc;
  },

  // ============ PRODUCT/BRANCH SYNC ============

  // Add new product to all active branches (called when admin creates a product)
  async addProductToAllBranches(productId, salePrice = null, productCode = "") {
    const { Branch } = await import("./branchModel.js");
    const allBranches = await Branch.find({ isDeleted: { $ne: true } }, "_id");

    if (allBranches.length === 0) return;

    // Ensure all BranchProduct documents exist
    await this.bulkWrite(
      allBranches.map((branch) => ({
        updateOne: {
          filter: { branchId: branch._id },
          update: { $setOnInsert: { branchId: branch._id, products: [] } },
          upsert: true,
        },
      })),
    );

    // Add product to all branches with stock=0 and salePrice=null (until manager sets price)
    await this.updateMany(
      { "products.productId": { $ne: productId } },
      {
        $push: {
          products: {
            productId,
            productCode: productCode || "",
            stock: 0,
            minStock: DEFAULT_MIN_STOCK,
            salePrice,
            avgCost: 0,
            lastImportPrice: 0,
            status: "active",
          },
        },
      },
    );
  },

  // Initialize new branch with all products (called when creating branch)
  async initBranchWithAllProducts(branchId) {
    const existing = await this.findOne({ branchId });
    if (existing) return existing;

    const { Product } = await import("./productModel.js");
    const allProducts = await Product.find({}, "_id barcode currentSalePrice");

    const branchProduct = new this({
      branchId,
      products: allProducts.map((p) => ({
        productId: p._id,
        productCode: p.barcode || "",
        stock: 0,
        minStock: DEFAULT_MIN_STOCK,
        salePrice: p.currentSalePrice || 0,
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

  async bulkIncreaseStock(branchId, items, receiptId, receivedAt = new Date()) {
    if (!receiptId) throw new ApiError(400, "Phiếu nhập là bắt buộc để tạo lô FIFO");
    const { Product } = await import("./productModel.js");
    const productDocs = await Product.find({ _id: { $in: items.map(i => i.productId) } }).select("currentSalePrice barcode");
    const priceMap = new Map(productDocs.map(p => [String(p._id), p.currentSalePrice || 0]));
    const barcodeMap = new Map(productDocs.map(p => [String(p._id), p.barcode || ""]));
    const { doc } = await mutateInventory(this, branchId, products => {
      if (products.some(p => p.stockLots?.some(l => String(l.importReceiptId) === String(receiptId)))) {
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
            salePrice: priceMap.get(String(item.productId)) || 0 };
          products.push(product);
        }
        initializeLots(product);
        if (item.quantity === 0) return;
        const oldStock = product.stock || 0;
        const oldAvgCost = product.avgCost ?? product.lastImportPrice ?? 0;
        const nextStock = oldStock + item.quantity;
        product.avgCost = nextStock > 0
          ? Math.round((oldStock * oldAvgCost + item.quantity * item.importPrice) / nextStock)
          : 0;
        product.stockLots.push(makeLot(item.quantity, item.importPrice, {
          lotId: String(receiptId) + ":" + index, importReceiptId: receiptId, receivedAt, source: "import",
        }));
        product.stock = nextStock;
        product.lastImportPrice = item.importPrice;
        product.productCode = item.productCode || product.productCode || defaultCode;
      });
    }, true);
    return doc;
  },

  // Import cancellation removes its own unconsumed lots, never another lot.
  async bulkDecreaseStock(branchId, items, receiptId) {
    if (!receiptId) throw new ApiError(400, "Thiếu phiếu nhập để hoàn tác lô FIFO");
    const { doc } = await mutateInventory(this, branchId, products => {
      for (const productId of new Set(items.filter(i => i.quantity !== 0).map(i => String(i.productId)))) {
        removeImportLots(findInventoryProduct(products, productId), receiptId);
      }
    });
    return doc;
  },
};

export const BranchProduct = mongoose.model(
  "BranchProduct",
  branchProductSchema,
);
