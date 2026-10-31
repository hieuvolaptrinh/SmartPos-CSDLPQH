import mongoose, { Schema } from "mongoose";

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: Schema.Types.String,
      required: [true, "Category name is required!"],
      minlength: [2, "Category name must be at least 2 characters!"],
      maxlength: [100, "Category name max 100 characters"],
      trim: true,
      unique: true,
    },
    desc: {
      type: Schema.Types.String,
      trim: true,
      maxlength: [500, "Description max 500 characters"],
      default: "",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

categorySchema.index({ createdAt: -1 });
// name index already created by unique: true in schema

// Instance method
categorySchema.methods.toJSON = function () {
  const obj = this.toObject();
  return obj;
};

// Static methods
categorySchema.statics = {
  async createCategory(data) {
    const category = new this(data);
    await category.save();
    return category;
  },

  async getCategoryStats(branchId = null) {
    if (branchId) {
      const { BranchProduct } = await import("./branchProductModel.js");
      const { Product } = await import("./productModel.js");
      const branchDoc = await BranchProduct.findOne({ branchId: new mongoose.Types.ObjectId(String(branchId)) }).lean();
      if (branchDoc && branchDoc.products && branchDoc.products.length > 0) {
        const productIds = branchDoc.products.map(p => p.productId);
        const products = await Product.find({ _id: { $in: productIds } }).select("categoryId").lean();
        const categoryIds = [...new Set(products.map(p => p.categoryId?.toString()).filter(Boolean))];
        return { total: categoryIds.length };
      }
      return { total: 0 };
    }
    const total = await this.countDocuments({});
    return { total };
  },

  async findAllCategories(filter = {}) {
    return this.find(filter)
      .sort({ createdAt: -1 })
      .lean();
  },

  async findAllCategoriesPaginated(options = {}) {
    const { search, page = 1, limit = 20, branchId } = options;
    
    const query = {};

    if (branchId) {
      const { BranchProduct } = await import("./branchProductModel.js");
      const { Product } = await import("./productModel.js");
      const branchDoc = await BranchProduct.findOne({ branchId: new mongoose.Types.ObjectId(String(branchId)) }).lean();
      if (branchDoc && branchDoc.products && branchDoc.products.length > 0) {
        const productIds = branchDoc.products.map(p => p.productId);
        const products = await Product.find({ _id: { $in: productIds } }).select("categoryId").lean();
        const categoryIds = [...new Set(products.map(p => p.categoryId?.toString()).filter(Boolean))];
        query._id = { $in: categoryIds.map(id => new mongoose.Types.ObjectId(id)) };
      } else {
        query._id = { $in: [] };
      }
    }
    
    // Search by name
    if (search && search.trim()) {
      query.name = { $regex: search, $options: "i" };
    }

    const total = await this.countDocuments(query);
    const skip = (page - 1) * limit;
    
    const data = await this.find(query)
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

  async findCategoryById(id) {
    const category = await this.findOne({ _id: id }).lean();
    if (!category) throw new Error("Category not found");
    return category;
  },

  async findCategoryByName(name) {
    return this.find({
      name: new RegExp(name, "i"),
    }).lean();
  },

  async updateCategory(id, data) {
    const category = await this.findOneAndUpdate(
      { _id: id },
      data,
      { new: true, runValidators: true }
    );
    if (!category) throw new Error("Category not found");
    return category;
  },

  async deleteCategory(id) {
    const category = await this.findByIdAndDelete(id);
    if (!category) throw new Error("Category not found");
    return category;
  },

  async deleteManyCategories(ids) {
    const result = await this.deleteMany({ _id: { $in: ids } });
    return result;
  },
};

export const Category = mongoose.model("Category", categorySchema);
