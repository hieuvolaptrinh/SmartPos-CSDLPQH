import { scopedBranchId } from "../middlewares/branchMiddleware.js";
import { StatusCodes } from "http-status-codes";
import { branchProductService } from "../services/branchProductService.js";
import ApiError from "../utils/apiError.js";

const getByBranch = async (req, res, next) => {
  try {
    // Permission check handled by middleware (injectUserBranch validates params.branchId)
    const { search, page, limit, lowStockOnly } = req.query;
    const options = {
      search,
      page: parseInt(page) || 1,
      limit: parseInt(limit) || 20,
      lowStockOnly: lowStockOnly === "true",
    };

    // Pass user for defense-in-depth security
    const result = await branchProductService.getByBranch(
      req.params.branchId,
      options,
      req.user,
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy tồn kho theo chi nhánh thành công",
      data: result.data,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

const getStats = async (req, res, next) => {
  try {
    const branchId = scopedBranchId(req);
    // branchId is already injected for staff by middleware
    const stats = await branchProductService.getStats(branchId);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy thống kê tồn kho thành công",
      data: stats,
    });
  } catch (error) {
    next(error);
  }
};

const getByProduct = async (req, res, next) => {
  try {
    const stocks = await branchProductService.getByProduct(
      req.params.productId,
      req.user,
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy tồn kho theo sản phẩm thành công",
      results: stocks.length,
      data: stocks,
    });
  } catch (error) {
    next(error);
  }
};

const getStock = async (req, res, next) => {
  try {
    const { branchId, productId } = req.params;
    // Permission check handled by middleware

    const stock = await branchProductService.getStock(branchId, productId);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy thông tin tồn kho thành công",
      data: { branchId, productId, stock },
    });
  } catch (error) {
    next(error);
  }
};

const setMinStock = async (req, res, next) => {
  try {
    const { branchId, productId } = req.params;
    // Permission check handled by middleware

    const { minStock } = req.body;
    const result = await branchProductService.setMinStock(
      branchId,
      productId,
      minStock,
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Cập nhật định mức tồn tối thiểu thành công!",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getLowStock = async (req, res, next) => {
  try {
    // Pass user for defense-in-depth security
    const lowStockProducts = await branchProductService.getLowStock(
      req.params.branchId,
      req.user,
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy danh sách sản phẩm sắp hết hàng thành công",
      results: lowStockProducts.length,
      data: lowStockProducts,
    });
  } catch (error) {
    next(error);
  }
};

const getByBarcode = async (req, res, next) => {
  try {
    const { branchId, barcode } = req.params;
    // Pass user for defense-in-depth security
    const result = await branchProductService.getByBarcode(
      branchId,
      barcode,
      req.user,
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Tìm tồn kho theo mã vạch thành công",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const checkAvailability = async (req, res, next) => {
  try {
    const { branchId, productId } = req.params;
    // Permission check handled by middleware

    const { quantity } = req.query;
    const requested = quantity === undefined ? 1 : Number(quantity);
    if (!Number.isSafeInteger(requested) || requested < 1) {
      throw new ApiError(400, "Số lượng phải là số nguyên dương");
    }
    const result = await branchProductService.checkStockAvailability(
      branchId,
      productId,
      requested,
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Kiểm tra khả dụng tồn kho thành công",
      data: req.user.role === "staff" ? { available: result.available } : result,
    });
  } catch (error) {
    next(error);
  }
};

const getAll = async (req, res, next) => {
  try {
    const { search, page, limit, lowStockOnly } = req.query;
    const branchId = scopedBranchId(req);

    // branchId is already injected for staff by middleware
    const options = {
      branchId,
      search,
      page: parseInt(page) || 1,
      limit: parseInt(limit) || 20,
      lowStockOnly: lowStockOnly === "true",
    };

    // Pass user for defense-in-depth security
    const result = await branchProductService.getAll(options, req.user);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy danh sách tồn kho thành công",
      data: result.data,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get aggregated stock by product (sum across all branches)
 * Only for admin when viewing "All branches"
 */
const getAggregatedByProduct = async (req, res, next) => {
  try {
    const { search, page, limit, lowStockOnly } = req.query;

    const options = {
      search,
      page: parseInt(page) || 1,
      limit: parseInt(limit) || 20,
      lowStockOnly: lowStockOnly === "true",
    };

    const result = await branchProductService.getAggregatedByProduct(options);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy tổng hợp tồn kho theo sản phẩm thành công",
      data: result.data,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

const create = async (req, res, next) => {
  try {
    // branchId đã được inject từ middleware cho staff
    // Pass user for defense-in-depth security
    const data = await branchProductService.create(req.body, req.user);
    res.status(StatusCodes.CREATED).json({
      success: true,
      message: "Tạo tồn kho thành công",
      data: data,
    });
  } catch (error) {
    next(error);
  }
};

const update = async (req, res, next) => {
  try {
    // Pass user for defense-in-depth security
    const data = await branchProductService.update(
      req.params.id,
      req.body,
      req.user,
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Cập nhật tồn kho thành công",
      data: data,
    });
  } catch (error) {
    next(error);
  }
};

const remove = async (req, res, next) => {
  try {
    await branchProductService.deleteStock(req.params.id);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Xóa bản ghi tồn kho thành công",
    });
  } catch (error) {
    next(error);
  }
};

const updateNote = async (req, res, next) => {
  try {
    const { note, branchId } = req.body;
    // Pass user for defense-in-depth security
    // branchId được inject từ middleware cho staff, hoặc từ body cho admin
    const data = await branchProductService.updateNote(
      req.params.id,
      note,
      req.user,
      branchId,
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Cập nhật ghi chú thành công",
      data: data,
    });
  } catch (error) {
    next(error);
  }
};

const updateSalePrice = async (req, res, next) => {
  try {
    const { salePrice, branchId } = req.body;
    const { record, warning } = req.params.productId
      ? await branchProductService.setProductSalePrice(req.params.productId, salePrice, req.user)
      : await branchProductService.updateSalePrice(
      req.params.id,
      salePrice,
      req.user,
      branchId,
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: warning || "Cập nhật giá bán thành công",
      warning,
      data: record,
    });
  } catch (error) {
    next(error);
  }
};

const updateMinStock = async (req, res, next) => {
  try {
    const { minStock, branchId } = req.body;
    // Pass user for defense-in-depth security
    // branchId được inject từ middleware cho staff, hoặc từ body cho admin
    const data = await branchProductService.updateMinStock(
      req.params.id,
      minStock,
      req.user,
      branchId,
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Cập nhật định mức tồn tối thiểu thành công",
      data: data,
    });
  } catch (error) {
    next(error);
  }
};

const updateStatus = async (req, res, next) => {
  try {
    const { status, branchId } = req.body;
    // Pass user for defense-in-depth security
    // branchId được inject từ middleware cho staff, hoặc từ body cho admin
    const data = await branchProductService.updateStatus(
      req.params.id,
      status,
      req.user,
      branchId,
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Cập nhật trạng thái thành công",
      data: data,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Create a new product and add it to a specific branch's stock
 * Admin only - for creating products directly for a specific branch
 */
const createProductWithStock = async (req, res, next) => {
  try {
    const data = await branchProductService.createProductWithStock(
      req.body,
      req.user,
    );
    res.status(StatusCodes.CREATED).json({
      success: true,
      message: "Tạo sản phẩm và thêm vào kho chi nhánh thành công",
      data: data,
    });
  } catch (error) {
    next(error);
  }
};

const getAdjustments = async (req, res, next) => {
  try {
    const { productId, reason, search, page, limit } = req.query;
    const branchId = scopedBranchId(req);
    const result = await branchProductService.getAdjustments(
      {
        branchId,
        productId,
        reason,
        search,
        page: parseInt(page) || 1,
        limit: parseInt(limit) || 20,
      },
      req.user,
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy lịch sử kiểm kho thành công",
      data: result.data,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

const getMovements = async (req, res, next) => {
  try {
    const { productId, type, search, page, limit } = req.query;
    const branchId = scopedBranchId(req);
    const result = await branchProductService.getMovements(
      {
        branchId,
        productId,
        type,
        search,
        page: parseInt(page) || 1,
        limit: parseInt(limit) || 20,
      },
      req.user,
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy sổ kho thành công",
      data: result.data,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

const getPriceHistory = async (req, res, next) => {
  try {
    const { productId, search, page, limit } = req.query;
    const branchId = scopedBranchId(req);
    const result = await branchProductService.getPriceHistory(
      {
        branchId,
        productId,
        search,
        page: parseInt(page) || 1,
        limit: parseInt(limit) || 20,
      },
      req.user,
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy lịch sử giá bán thành công",
      data: result.data,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const branchProductController = {
  getStats,
  getAll,
  getAggregatedByProduct,
  getByBranch,
  getByProduct,
  getByBarcode,
  getStock,
  setMinStock,
  getLowStock,
  checkAvailability,
  create,
  createProductWithStock,
  update,
  remove,
  updateNote,
  updateSalePrice,
  updateMinStock,
  updateStatus,
  getAdjustments,
  getMovements,
  getPriceHistory,
};
