import mongoose, { Schema } from "mongoose";

const productSchema = new mongoose.Schema(
  {
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: [true, "Category is required!"],
    },
    name: {
      type: Schema.Types.String,
      required: [true, "Product name is required!"],
      minlength: [2, "Product name must be at least 2 characters!"],
      maxlength: [200, "Product name max 200 characters"],
      trim: true,
    },
    desc: {
      type: Schema.Types.String,
      trim: true,
      maxlength: [1000, "Description max 1000 characters"],
      default: "",
    },
    barcode: {
      type: Schema.Types.String,
      required: [true, "Barcode (Product ID) is required!"],
      trim: true,
      unique: true,
    },
    unit: {
      type: Schema.Types.String,
      required: [true, "Unit is required!"],
      trim: true,
      default: "cái",
    },
    images: {
      type: [Schema.Types.String],
      default: [],
    },
    currentSalePrice: {
      type: Number,
      required: [true, "Sale price is required!"],
      min: [0, "Giá bán không được âm"],
      default: 0,
    },
    status: {

      type: Schema.Types.String,

      enum: ["active", "inactive"],
      default: "active",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

productSchema.index({ categoryId: 1 });
productSchema.index({ createdAt: -1 });
productSchema.index({ status: 1 });


// Static methods
productSchema.statics = {
  async getProductStats() {
    const [total, active, inactive] = await Promise.all([
      this.countDocuments({}),
      this.countDocuments({ status: "active" }),
      this.countDocuments({ status: "inactive" }),
    ]);
    return { total, active, inactive };
  },

  async generateNextBarcode() {
    const products = await this.find({ barcode: /^SP\d+$/i })
      .select("barcode")
      .lean();
    let maxNum = 0;
    for (const p of products) {
      const num = parseInt(String(p.barcode).replace(/^SP/i, ""), 10);
      if (!Number.isNaN(num) && num > maxNum) {
        maxNum = num;
      }
    }
    let nextNum = maxNum + 1;
    let candidate = `SP${String(nextNum).padStart(3, "0")}`;
    while (await this.exists({ barcode: candidate })) {
      nextNum += 1;
      candidate = `SP${String(nextNum).padStart(3, "0")}`;
    }
    return candidate;
  },

  async createProduct(data) {
    const payload = { ...data };
    if (!payload.barcode || !String(payload.barcode).trim()) {
      payload.barcode = await this.generateNextBarcode();
    } else {
      payload.barcode = String(payload.barcode).trim();
    }
    const product = new this(payload);
    await product.save();
    return product;
  },

  async findAllProducts(filter = {}) {
    const query = { ...filter };
    if (!query.status) {
      query.status = "active";
    }
    // If status is 'all', remove it from query
    if (query.status === "all") {
      delete query.status;
    }

    return this.find(query)
      .populate("categoryId", "name")
      .sort({ createdAt: -1 })
      .lean();
  },

  async findAllProductsPaginated(options = {}) {
    const { search, categoryId, status, page = 1, limit = 20 } = options;

    const query = {};

    // Search by name or barcode
    if (search && search.trim()) {
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { barcode: { $regex: search, $options: "i" } },
      ];
    }

    // Filter by category
    if (categoryId) {
      query.categoryId = categoryId;
    }

    // Filter by status (default: all)
    if (status) {
      query.status = status;
    }

    const total = await this.countDocuments(query);
    const skip = (page - 1) * limit;

    const data = await this.find(query)
      .populate("categoryId", "name")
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

  async findProductById(id) {
    const product = await this.findOne({ _id: id })
      .populate("categoryId", "name")
      .lean();
    if (!product) throw new Error("Không tìm thấy sản phẩm");
    return product;
  },

  async findProductByBarcode(barcode) {
    const product = await this.findOne({ barcode })
      .populate("categoryId", "name")
      .lean();
    return product;
  },

  /**
   * Tìm sản phẩm theo tên, barcode hoặc productCode (nếu có branchId)
   */
  async findProductsByName(searchTerm, branchId = null, inStockOnly = false, branchOnly = false) {
    if ((branchOnly || inStockOnly) && !branchId) return [];
    const filter = {};
    const searchRegex = new RegExp(searchTerm, "i");
    const conditions = [{ name: searchRegex }, { barcode: searchRegex }];

    if (branchId) {
      try {
        const BranchProduct = mongoose.model("BranchProduct");
        const branchObjectId =
          typeof branchId === "string"
            ? new mongoose.Types.ObjectId(branchId)
            : branchId;

        const branchDoc = await BranchProduct.findOne({
          branchId: branchObjectId,
        })
          .select(inStockOnly ? "products.productId products.productCode products.stock" : "products.productId products.productCode")
          .lean();

        if (branchOnly || inStockOnly) {
          filter._id = { $in: (branchDoc?.products ?? []).filter(p => !inStockOnly || p.stock > 0).map(p => p.productId) };
        }
        if (branchDoc?.products?.length) {
          const matchedIds = branchDoc.products
            .filter((p) => p.productCode && searchRegex.test(p.productCode))
            .map((p) => p.productId);

          if (matchedIds.length > 0) {
            conditions.push({ _id: { $in: matchedIds } });
          }
        }
      } catch {
        if (branchOnly || inStockOnly) throw new Error("Không thể tải dữ liệu tồn kho chi nhánh");
        // Lỗi query BranchProduct - tiếp tục search bình thường
      }
    }

    return this.find({ ...filter, $or: conditions })
      .populate("categoryId", "name")
      .limit(20)
      .lean();
  },

  async findProductsByCategory(categoryId) {
    return this.find({ categoryId }).populate("categoryId", "name").lean();
  },

  async updateProduct(id, data) {
    const product = await this.findOneAndUpdate({ _id: id }, data, {
      new: true,
      runValidators: true,
    }).populate("categoryId", "name");
    if (!product) throw new Error("Không tìm thấy sản phẩm");
    return product;
  },

  async updateSalePrice(id, salePrice) {
    return this.findOneAndUpdate(
      { _id: id },
      { currentSalePrice: salePrice },
      { new: true },
    );
  },

  async deleteProduct(id) {
    const product = await this.findByIdAndDelete(id);
    if (!product) throw new Error("Không tìm thấy sản phẩm");
    return product;
  },

  async deleteManyProducts(ids) {
    return this.deleteMany({ _id: { $in: ids } });
  },
};

export const Product = mongoose.model("Product", productSchema);
