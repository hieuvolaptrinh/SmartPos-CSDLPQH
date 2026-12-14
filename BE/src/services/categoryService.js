import { Category } from "../models/categoryModel.js";
import { Product } from "../models/productModel.js";
import ApiError from "../utils/apiError.js";

const create = async (data) => {
  try {
    return await Category.createCategory(data);
  } catch (error) {
    throw error instanceof ApiError ? error : new Error(error.message || error);
  }
};

const getStats = async (branchId = null) => {
  try {
    return await Category.getCategoryStats(branchId);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getAll = async () => {
  try {
    return await Category.findAllCategories();
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getAllPaginated = async (options = {}) => {
  try {
    return await Category.findAllCategoriesPaginated(options);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getById = async (id) => {
  try {
    if (!id || id.trim() === "") {
      throw new ApiError(400, "Thiếu mã danh mục");
    }
    return await Category.findCategoryById(id);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const getByName = async (name) => {
  try {
    if (!name || name.trim() === "") {
      throw new ApiError(400, "Vui lòng nhập từ khóa tìm kiếm");
    }
    return await Category.findCategoryByName(name);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const update = async (id, data) => {
  try {
    return await Category.updateCategory(id, data);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const deleteCategory = async (id) => {
  try {
    const hasProducts = await Product.exists({ categoryId: id });
    if (hasProducts) {
      throw new ApiError(
        400,
        "Không thể xóa danh mục đang có sản phẩm. Vui lòng xóa hoặc chuyển sản phẩm sang danh mục khác trước!"
      );
    }
    return await Category.deleteCategory(id);
  } catch (error) {
    throw error instanceof ApiError ? error : new Error(error.message || error);
  }
};

const deleteMany = async (ids) => {
  try {
    if (!Array.isArray(ids) || ids.length === 0) {
      throw new ApiError(400, "Danh sách ID danh mục không hợp lệ");
    }
    const hasProducts = await Product.exists({ categoryId: { $in: ids } });
    if (hasProducts) {
      throw new ApiError(
        400,
        "Không thể xóa danh mục đang chứa sản phẩm. Vui lòng kiểm tra lại các danh mục đã chọn!"
      );
    }
    return await Category.deleteManyCategories(ids);
  } catch (error) {
    throw error instanceof ApiError ? error : new Error(error.message || error);
  }
};

const hardDelete = async (id) => {
  try {
    return await Category.deleteCategory(id);
  } catch (error) {
    throw new Error(error.message || error);
  }
};

const updateStatus = async (id, status) => {
  try {
    if (!["active", "hidden"].includes(status)) {
      throw new ApiError(400, "Trạng thái danh mục không hợp lệ (chỉ chấp nhận active hoặc hidden)");
    }
    const category = await Category.findByIdAndUpdate(
      id,
      { $set: { status } },
      { new: true, runValidators: true }
    );
    if (!category) {
      throw new ApiError(404, "Không tìm thấy danh mục");
    }
    return category;
  } catch (error) {
    throw error instanceof ApiError ? error : new Error(error.message || error);
  }
};

export const categoryService = {
  create,
  getAll,
  getAllPaginated,
  getStats,
  getById,
  getByName,
  update,
  updateStatus,
  deleteCategory,
  deleteMany,
};
