import mongoose, { Schema } from "mongoose";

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
        stock: { type: Number, default: 0 },
        minStock: {
          type: Number,
          default: 5,
          min: [0, "Min stock cannot be negative"],
        },
        salePrice: {
          type: Number,
          default: 0,
          min: [0, "Sale price cannot be negative"],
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

// Get product's salePrice from Product model, throw if not found
async function getProductSalePrice(productId) {
  const { Product } = await import("./productModel.js");
  const product = await Product.findById(productId).select("currentSalePrice");
  if (!product) {
    throw new Error(
      "Product not found - cannot adjust stock for deleted product",
    );
  }
  return product.currentSalePrice || 0;
}

// Find or create BranchProduct document
async function findOrCreateBranchDoc(model, branchId, session = null) {
  let doc = session
    ? await model.findOne({ branchId }).session(session)
    : await model.findOne({ branchId });

  if (!doc) {
    doc = new model({ branchId, products: [] });
  }
  return doc;
}

// ============ STATIC METHODS ============

branchProductSchema.statics = {
  // ============ STATS ============
  async getStats(branchId) {
    const pipeline = [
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
      {
        $group: {
          _id: "$products.productId",
          totalStock: { $sum: "$products.stock" },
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
        stock: "$totalStock",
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
      { $unwind: { path: "$product", preserveNullAndEmptyArrays: true } },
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
        productCode: "$products.productCode",
        stock: "$products.stock",
        minStock: "$products.minStock",
        salePrice: "$products.salePrice",
        lastImportPrice: "$products.lastImportPrice",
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
    const data = await this.aggregate(pipeline);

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
      { $unwind: { path: "$productDetails", preserveNullAndEmptyArrays: true } },
      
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
          productCode: "$products.productCode",
          stock: "$products.stock",
          minStock: "$products.minStock",
          salePrice: "$products.salePrice",
          lastImportPrice: "$products.lastImportPrice",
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

    const data = await this.aggregate(dataPipeline);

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
      return { stock: 0, salePrice: 0, minStock: 10, lastImportPrice: 0, status: "active" };
    }

    try {
      const doc = await this.findOne(
        { branchId, "products.productId": productId },
        { "products.$": 1 },
      );

      if (doc?.products?.[0]) {
        const product = doc.products[0];
        return {
          stock: product.stock || 0,
          salePrice: product.salePrice || 0,
          minStock: product.minStock || 10,
          lastImportPrice: product.lastImportPrice || 0,
          status: product.status || "active",
        };
      }

      return { stock: 0, salePrice: 0, minStock: 10, lastImportPrice: 0, status: "active" };
    } catch (error) {
      console.error("Error getting product info:", error);
      return { stock: 0, salePrice: 0, minStock: 10, lastImportPrice: 0, status: "active" };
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
      productCode: branchProduct.productCode || "",
      stock: branchProduct.stock,
      minStock: branchProduct.minStock,
      salePrice: branchProduct.salePrice || product.currentSalePrice || 0,
      lastImportPrice: branchProduct.lastImportPrice || 0,
      status: branchProduct.status || "active",
      note: branchProduct.note || null,
      updatedAt: doc.updatedAt,
    };
  },

  // ============ STOCK OPERATIONS ============

  // Increase stock (import receipt confirm, receipt error mark)
  async increaseStock(branchId, productId, quantity, session = null) {
    const doc = await findOrCreateBranchDoc(this, branchId, session);
    let product = doc.products.find(
      (p) => p.productId.toString() === productId.toString(),
    );

    if (product) {
      product.stock += quantity;
    } else {
      const salePrice = await getProductSalePrice(productId);
      doc.products.push({
        productId,
        stock: quantity,
        minStock: 10,
        salePrice,
      });
    }

    await doc.save(session ? { session } : {});
    return doc;
  },

  // Decrease stock (receipt confirm, import receipt error mark) - allows negative
  async decreaseStock(branchId, productId, quantity) {
    const doc = await findOrCreateBranchDoc(this, branchId);
    let product = doc.products.find(
      (p) => p.productId.toString() === productId.toString(),
    );

    if (product) {
      product.stock -= quantity;
    } else {
      const salePrice = await getProductSalePrice(productId);
      doc.products.push({
        productId,
        stock: -quantity,
        minStock: 10,
        salePrice,
      });
    }

    await doc.save();
    return doc;
  },

  // Cashier sales must never create negative stock. The predicate and decrement
  // run in one MongoDB update, so simultaneous cashiers cannot spend one item twice.
  async decreaseStockIfAvailable(branchId, productId, quantity) {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error("Quantity must be a positive integer");
    }

    const doc = await this.findOneAndUpdate(
      { branchId, products: { $elemMatch: { productId, stock: { $gte: quantity } } } },
      { $inc: { "products.$.stock": -quantity } },
      { new: true },
    );
    if (!doc) throw new Error("Insufficient stock for this sale");
    return doc;
  },

  async restoreReceiptStock(branchId, productId, quantity) {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error("Quantity must be a positive integer");
    }
    const doc = await this.findOneAndUpdate(
      { branchId, "products.productId": productId },
      { $inc: { "products.$.stock": quantity } },
      { new: true },
    );
    if (!doc) throw new Error("Stock record not found for receipt rollback");
    return doc;
  },

  // ============ UPDATE OPERATIONS ============

  async updateNote(id, note) {
    const result = await this.findOneAndUpdate(
      { "products._id": id },
      { $set: { "products.$.note": note }, $currentDate: { updatedAt: true } },
      { new: true },
    );
    if (!result) throw new Error("Stock record not found");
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
    if (!result) throw new Error("Stock record not found");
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
    if (!result) throw new Error("Stock record not found");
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
    if (!result) throw new Error("Stock record not found");
    return result;
  },

  async bulkUpdateStock(branchId, items) {
    let doc = await this.findOne({ branchId });
    if (!doc) doc = new this({ branchId, products: [] });

    for (const item of items) {
      const existing = doc.products.find(
        (p) => p.productId.toString() === item.productId,
      );
      if (existing) {
        if (item.stock !== undefined) existing.stock = item.stock;
        if (item.minStock !== undefined) existing.minStock = item.minStock;
      } else {
        doc.products.push({
          productId: item.productId,
          stock: item.stock || 0,
          minStock: item.minStock || 10,
        });
      }
    }

    await doc.save();
    return doc;
  },

  // ============ PRODUCT/BRANCH SYNC ============

  // Add new product to all branches (called when creating product)
  async addProductToAllBranches(productId, salePrice = 0) {
    const { Branch } = await import("./branchModel.js");
    const allBranches = await Branch.find({}, "_id");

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

    // Add product to all branches (only if not exists)
    await this.updateMany(
      { "products.productId": { $ne: productId } },
      { $push: { products: { productId, stock: 0, minStock: 10, salePrice } } },
    );
  },

  // Initialize new branch with all products (called when creating branch)
  async initBranchWithAllProducts(branchId) {
    const existing = await this.findOne({ branchId });
    if (existing) return existing;

    const { Product } = await import("./productModel.js");
    const allProducts = await Product.find({}, "_id currentSalePrice");

    const branchProduct = new this({
      branchId,
      products: allProducts.map((p) => ({
        productId: p._id,
        stock: 0,
        minStock: 10,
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

  async bulkIncreaseStock(branchId, items) {
    let doc = await this.findOne({ branchId });
    if (!doc) doc = new this({ branchId, products: [] });

    // 1. Aggregate input items by ProductId in memory first
    // This handles duplicates in the input array securely
    const aggregatedItems = new Map(); // ProductId -> { quantity, productCode, importPrice }
    items.forEach((item) => {
      const pid = item.productId.toString();
      const existing = aggregatedItems.get(pid);
      if (existing) {
        existing.quantity += item.quantity;
        // Keep productCode if provided
        if (item.productCode) existing.productCode = item.productCode;
        // Keep latest importPrice if provided
        if (item.importPrice !== undefined)
          existing.importPrice = item.importPrice;
      } else {
        aggregatedItems.set(pid, {
          quantity: item.quantity,
          productCode: item.productCode || "",
          importPrice: item.importPrice,
        });
      }
    });

    // 2. Map existing products for O(1) lookup
    const existingProductMap = new Map();
    doc.products.forEach((p) =>
      existingProductMap.set(p.productId.toString(), p),
    );

    // 3. Identify missing products to fetch prices
    const missingProductIds = [];
    for (const [pid] of aggregatedItems) {
      if (!existingProductMap.has(pid)) {
        missingProductIds.push(pid);
      }
    }

    let priceMap = new Map();
    if (missingProductIds.length > 0) {
      const { Product } = await import("./productModel.js");
      const products = await Product.find({
        _id: { $in: missingProductIds },
      }).select("currentSalePrice");
      products.forEach((p) =>
        priceMap.set(p._id.toString(), p.currentSalePrice || 0),
      );
    }

    // 4. Apply Updates
    const newProductsToPush = [];

    for (const [pid, data] of aggregatedItems) {
      if (existingProductMap.has(pid)) {
        // Update existing
        const product = existingProductMap.get(pid);
        product.stock += data.quantity;
        // Update productCode if provided
        if (data.productCode) {
          product.productCode = data.productCode;
        }
        // Update lastImportPrice if provided
        if (data.importPrice !== undefined) {
          product.lastImportPrice = data.importPrice;
        }
      } else {
        // Prepare new
        const salePrice = priceMap.get(pid) || 0;
        newProductsToPush.push({
          productId: pid,
          productCode: data.productCode,
          stock: data.quantity,
          minStock: 10,
          salePrice: salePrice,
          lastImportPrice: data.importPrice || 0,
        });
      }
    }

    // 5. Push all new products at once
    if (newProductsToPush.length > 0) {
      doc.products.push(...newProductsToPush);
    }

    await doc.save();
    return doc;
  },

  async bulkDecreaseStock(branchId, items) {
    let doc = await this.findOne({ branchId });
    if (!doc) doc = new this({ branchId, products: [] });

    // 1. Aggregate input items
    const aggregatedItems = new Map();
    items.forEach((item) => {
      const pid = item.productId.toString();
      const currentQty = aggregatedItems.get(pid) || 0;
      aggregatedItems.set(pid, currentQty + item.quantity);
    });

    // 2. Map existing
    const existingProductMap = new Map();
    doc.products.forEach((p) =>
      existingProductMap.set(p.productId.toString(), p),
    );

    // 3. Missing IDs (for price if we need to create neg stock)
    const missingProductIds = [];
    for (const [pid] of aggregatedItems) {
      if (!existingProductMap.has(pid)) {
        missingProductIds.push(pid);
      }
    }

    let priceMap = new Map();
    if (missingProductIds.length > 0) {
      const { Product } = await import("./productModel.js");
      const products = await Product.find({
        _id: { $in: missingProductIds },
      }).select("currentSalePrice");
      products.forEach((p) =>
        priceMap.set(p._id.toString(), p.currentSalePrice || 0),
      );
    }

    // 4. Update
    const newProductsToPush = [];

    for (const [pid, quantity] of aggregatedItems) {
      if (existingProductMap.has(pid)) {
        const product = existingProductMap.get(pid);
        product.stock -= quantity;
      } else {
        const salePrice = priceMap.get(pid) || 0;
        newProductsToPush.push({
          productId: pid,
          stock: -quantity,
          minStock: 10,
          salePrice: salePrice,
        });
      }
    }

    if (newProductsToPush.length > 0) {
      doc.products.push(...newProductsToPush);
    }

    await doc.save();
    return doc;
  },
};

export const BranchProduct = mongoose.model(
  "BranchProduct",
  branchProductSchema,
);
