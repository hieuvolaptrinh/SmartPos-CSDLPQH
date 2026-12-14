import { scopedBranchId } from "../middlewares/branchMiddleware.js";
import { StatusCodes } from "http-status-codes";
import { productService } from "../services/productService.js";

const staffProductView = (req, product) => {
  if (req.user.role !== "staff") return product;
  const { _id, name, barcode, categoryId, unit, images, status, stock, salePrice, productCode, branchStatus } = product;
  return { _id, name, barcode, categoryId, unit, images, status, inStock: stock == null ? undefined : stock > 0,
    salePrice, currentSalePrice: salePrice, productCode, branchStatus };
};

const create = async (req, res, next) => {
  try {
    const product = await productService.create(req.body);
    res.status(StatusCodes.CREATED).json({
      success: true,
      message: "Tạo sản phẩm thành công!",
      data: staffProductView(req, product),
    });
  } catch (error) {
    next(error);
  }
};

const getAll = async (req, res, next) => {
  try {
    const { search, categoryId, status, page, limit } = req.query;
    
    // Nếu có params phân trang thì dùng paginated
    if (page || limit || search) {
      const options = {
        search,
        categoryId,
        status,
        page: parseInt(page) || 1,
        limit: parseInt(limit) || 20,
      };
      const result = await productService.getAllPaginated(options);
      return res.status(StatusCodes.OK).json({
        success: true,
        message: "Lấy danh sách sản phẩm thành công",
        data: result.data.map(product => staffProductView(req, product)),
        pagination: result.pagination,
      });
    }
    
    // Fallback: lấy tất cả (cho các API cũ)
    const filter = {};
    if (categoryId) filter.categoryId = categoryId;
    const products = await productService.getAll(filter);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy danh sách sản phẩm thành công",
      results: products.length,
      data: products.map(product => staffProductView(req, product)),
    });
  } catch (error) {
    next(error);
  }
};

const getNextBarcode = async (req, res, next) => {
  try {
    const barcode = await productService.getNextBarcode();
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy mã sản phẩm tiếp theo thành công",
      data: { barcode },
    });
  } catch (error) {
    next(error);
  }
};

const getStats = async (req, res, next) => {
  try {
    const stats = await productService.getStats();
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy thống kê sản phẩm thành công",
      data: stats,
    });
  } catch (error) {
    next(error);
  }
};

const getCategoryStats = async (req, res, next) => {
  try {
    const stats = await productService.getCategoryStats(scopedBranchId(req));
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
    const branchId = scopedBranchId(req);
    const product = await productService.getById(req.params.id, branchId);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy thông tin sản phẩm thành công",
      data: staffProductView(req, product),
    });
  } catch (error) {
    next(error);
  }
};

const getByBarcode = async (req, res, next) => {
  try {
    const branchId = scopedBranchId(req);
    const product = await productService.getByBarcode(req.params.barcode, branchId);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy thông tin sản phẩm thành công",
      data: staffProductView(req, product),
    });
  } catch (error) {
    next(error);
  }
};

const search = async (req, res, next) => {
  try {
    const { name } = req.query;
    const branchId = scopedBranchId(req);
    const products = await productService.getByName(name, branchId, req.query.inStockOnly === "true", req.query.branchOnly === "true");
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Tìm kiếm sản phẩm thành công",
      results: products.length,
      data: products.map(product => staffProductView(req, product)),
    });
  } catch (error) {
    next(error);
  }
};

const getByCategory = async (req, res, next) => {
  try {
    const products = await productService.getByCategory(req.params.categoryId);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy sản phẩm theo danh mục thành công",
      results: products.length,
      data: products.map(product => staffProductView(req, product)),
    });
  } catch (error) {
    next(error);
  }
};

const update = async (req, res, next) => {
  try {
    const product = await productService.update(req.params.id, req.body);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Cập nhật sản phẩm thành công!",
      data: staffProductView(req, product),
    });
  } catch (error) {
    next(error);
  }
};

const updateSalePrice = async (req, res, next) => {
  try {
    const product = await productService.updateSalePrice(
      req.params.id,
      req.body.salePrice
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Cập nhật giá bán thành công!",
      data: staffProductView(req, product),
    });
  } catch (error) {
    next(error);
  }
};

const remove = async (req, res, next) => {
  try {
    await productService.remove(req.params.id);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Xóa sản phẩm thành công!",
    });
  } catch (error) {
    next(error);
  }
};

const removeMany = async (req, res, next) => {
  try {
    const { ids } = req.body;
    await productService.removeMany(ids);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Xóa các sản phẩm thành công!",
    });
  } catch (error) {
    next(error);
  }
};

export const productController = {
  create,
  getAll,
  getNextBarcode,
  getStats,
  getCategoryStats,
  getById,
  getByBarcode,
  search,
  getByCategory,
  update,
  updateSalePrice,
  remove,
  removeMany,
};
