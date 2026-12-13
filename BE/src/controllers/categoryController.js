import { StatusCodes } from "http-status-codes";
import { categoryService } from "../services/categoryService.js";

const create = async (req, res, next) => {
  try {
    const category = await categoryService.create(req.body);
    res.status(StatusCodes.CREATED).json({
      success: true,
      message: "Tạo danh mục thành công!",
      data: category,
    });
  } catch (error) {
    next(error);
  }
};

const getAll = async (req, res, next) => {
  try {
    const { search, page, limit, branchId } = req.query;
    
    // Nếu có params phân trang hoặc branchId thì dùng paginated
    if (page || limit || search || branchId) {
      const options = {
        search,
        page: parseInt(page) || 1,
        limit: parseInt(limit) || 20,
        branchId,
      };
      const result = await categoryService.getAllPaginated(options);
      return res.status(StatusCodes.OK).json({
        success: true,
        message: "Lấy danh sách danh mục thành công",
        data: result.data,
        pagination: result.pagination,
      });
    }
    
    // Fallback: lấy tất cả (cho các API cũ)
    const categories = await categoryService.getAll();
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy danh sách danh mục thành công",
      results: categories.length,
      data: categories,
    });
  } catch (error) {
    next(error);
  }
};

const getStats = async (req, res, next) => {
  try {
    const stats = await categoryService.getStats(req.query.branchId);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy thống kê danh mục thành công",
      data: stats,
    });
  } catch (error) {
    next(error);
  }
};

const getById = async (req, res, next) => {
  try {
    const category = await categoryService.getById(req.params.id);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy thông tin danh mục thành công",
      data: category,
    });
  } catch (error) {
    next(error);
  }
};

const search = async (req, res, next) => {
  try {
    const categories = await categoryService.getByName(req.query.name);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Tìm kiếm danh mục thành công",
      results: categories.length,
      data: categories,
    });
  } catch (error) {
    next(error);
  }
};

const update = async (req, res, next) => {
  try {
    const category = await categoryService.update(req.params.id, req.body);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Cập nhật danh mục thành công!",
      data: category,
    });
  } catch (error) {
    next(error);
  }
};

const remove = async (req, res, next) => {
  try {
    await categoryService.deleteCategory(req.params.id);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Xóa danh mục thành công!",
    });
  } catch (error) {
    next(error);
  }
};

const deleteMany = async (req, res, next) => {
  try {
    const { ids } = req.body;
    await categoryService.deleteMany(ids);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Xóa các danh mục thành công!",
    });
  } catch (error) {
    next(error);
  }
};

const updateStatus = async (req, res, next) => {
  try {
    const category = await categoryService.updateStatus(req.params.id, req.body.status);
    res.status(StatusCodes.OK).json({
      success: true,
      message: category.status === "hidden" ? "Đã ẩn danh mục!" : "Đã hiện lại danh mục!",
      data: category,
    });
  } catch (error) {
    next(error);
  }
};

export const categoryController = {
  create,
  getAll,
  getStats,
  getById,
  search,
  update,
  updateStatus,
  remove,
  deleteMany,
};
