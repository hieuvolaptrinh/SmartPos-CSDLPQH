import { supplierStats } from "../services/supplierStats.js";
import { overdueFilter, receiptView } from "../models/importReceiptModel.js";
import { scopedBranchId } from "../middlewares/branchMiddleware.js";
import { StatusCodes } from "http-status-codes";
import { importReceiptService } from "../services/importReceiptService.js";
import ApiError from "../utils/apiError.js";

const create = async (req, res, next) => {
  try {
    // Pass full user object for defense-in-depth security check
    const receipt = await importReceiptService.create(req.body, req.user);
    res.status(StatusCodes.CREATED).json({
      success: true,
      message: "Tạo phiếu nhập thành công!",
      data: receiptView(receipt),
    });
  } catch (error) {
    next(error);
  }
};

const confirm = async (req, res, next) => {
  try {
    // Pass user for branch validation
    const receipt = await importReceiptService.confirm(req.params.id, req.user, req.body.revision);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Đã nhập đủ hàng và cập nhật tồn kho",
      data: receiptView(receipt),
    });
  } catch (error) {
    next(error);
  }
};

const updateReceipt = (method, message) => async (req, res, next) => {
  try {
    const result = await importReceiptService[method](req.params.id, req.body, req.user);
    const data = method === "receiveBatch"
      ? { receipt: receiptView(result.receipt), batch: result.batch }
      : receiptView(result);
    res.json({ success: true, message, data });
  } catch (error) {
    next(error);
  }
};

const getStats = async (req, res, next) => {
    try {
        const { period, startDate, endDate } = req.query;
    const branchId = scopedBranchId(req);
        // branchId is already injected for staff by middleware
        const stats = await importReceiptService.getStats(branchId, period, startDate, endDate);
        res.status(StatusCodes.OK).json({
            success: true,
            message: "Lấy thống kê phiếu nhập thành công",
            data: stats,
        });
    } catch (error) {
        next(error);
    }
};


const cancel = async (req, res, next) => {
  try {
    // Pass user for branch validation and optional cancel reason
    const cancelReason = req.body?.reason || req.body?.cancelReason || "";
    const receipt = await importReceiptService.cancel(
      req.params.id,
      req.user,
      cancelReason
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Đã hủy phiếu nhập",
      data: receiptView(receipt),
    });
  } catch (error) {
    next(error);
  }
};

const markAsError = async (req, res, next) => {
  try {
    const { errorNote } = req.body;
    const receipt = await importReceiptService.markAsError(
      req.params.id, 
      errorNote, 
      req.user
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Đã đánh dấu phiếu lỗi",
      data: receiptView(receipt),
    });
  } catch (error) {
    next(error);
  }
};

const getErrorStats = async (req, res, next) => {
  try {
    const branchId = scopedBranchId(req);
    const stats = await importReceiptService.getErrorStats(branchId);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Đã lấy thống kê phiếu lỗi",
      data: stats,
    });
  } catch (error) {
    next(error);
  }
};

const getAllErrorReceipts = async (req, res, next) => {
  try {
    const { search, page, limit } = req.query;
    const branchId = scopedBranchId(req);
    
    if (page || limit || search) {
      const options = {
        search,
        branchId,
        page: parseInt(page) || 1,
        limit: parseInt(limit) || 20,
      };
      const result = await importReceiptService.getAllErrorReceiptsPaginated(options, req.user);
      return res.status(StatusCodes.OK).json({
        success: true,
        message: "Đã lấy danh sách phiếu lỗi",
        data: result.data.map(item => receiptView(item)),
        pagination: result.pagination,
      });
    }
    
    const filter = {};
    if (branchId) filter.branchId = branchId;

    const receipts = await importReceiptService.getAllErrorReceipts(filter, req.user);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Đã lấy danh sách phiếu lỗi",
      results: receipts.length,
      data: receipts.map(item => receiptView(item)),
    });
  } catch (error) {
    next(error);
  }
};

const deleteErrorReceipt = async (req, res, next) => {
  try {
    await importReceiptService.deleteErrorReceipt(req.params.id, req.user);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Đã xóa phiếu lỗi",
    });
  } catch (error) {
    next(error);
  }
};

const getAll = async (req, res, next) => {
  try {
    const { search, status, period, startDate, endDate, page, limit } = req.query;
    const branchId = scopedBranchId(req);
    
    // Nếu có params phân trang thì dùng paginated
    if (page || limit || search) {
      const options = {
        search,
        branchId,
        status,
        overdue: req.query.overdue === "true",
        period,
        startDate,
        endDate,
        page: parseInt(page) || 1,
        limit: parseInt(limit) || 20,
      };
      // Pass user for defense-in-depth security
      const result = await importReceiptService.getAllPaginated(options, req.user);
      return res.status(StatusCodes.OK).json({
        success: true,
        message: "Lấy danh sách phiếu nhập thành công",
        data: result.data.map(item => receiptView(item)),
        pagination: result.pagination,
      });
    }
    
    // Fallback: lấy tất cả (cho các API cũ)
    const filter = {};
    if (status) filter.status = status;
    if (req.query.overdue === "true") filter.$and = [overdueFilter()];
    if (branchId) filter.branchId = branchId;

    // Pass user for defense-in-depth security
    const receipts = await importReceiptService.getAll(filter, req.user);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy danh sách phiếu nhập thành công",
      results: receipts.length,
      data: receipts.map(item => receiptView(item)),
    });
  } catch (error) {
    next(error);
  }
};

const getById = async (req, res, next) => {
  try {
    // Pass user for defense-in-depth security
    const receipt = await importReceiptService.getById(req.params.id, req.user);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy thông tin phiếu nhập thành công",
      data: receiptView(receipt),
    });
  } catch (error) {
    next(error);
  }
};

const getByCode = async (req, res, next) => {
  try {
    // Pass user for defense-in-depth security
    const receipt = await importReceiptService.getByCode(req.params.code, req.user);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy thông tin phiếu nhập thành công",
      data: receiptView(receipt),
    });
  } catch (error) {
    next(error);
  }
};

const getByBarcode = async (req, res, next) => {
  try {
    // Pass user for defense-in-depth security
    const receipt = await importReceiptService.getByBarcode(req.params.barcode, req.user);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Tìm phiếu nhập theo mã vạch thành công",
      data: receiptView(receipt),
    });
  } catch (error) {
    next(error);
  }
};

const getByBranch = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;

    // Permission check is handled by middleware (injectUserBranch)
    const receipts = await importReceiptService.getByBranch(
      req.params.branchId,
      filter
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy phiếu nhập theo chi nhánh thành công",
      results: receipts.length,
      data: receipts.map(item => receiptView(item)),
    });
  } catch (error) {
    next(error);
  }
};

const getByDateRange = async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    const branchId = scopedBranchId(req);
    // branchId is already injected for staff by middleware

    const receipts = await importReceiptService.getByDateRange(
      startDate,
      endDate,
      branchId || null
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy phiếu nhập theo khoảng thời gian thành công",
      results: receipts.length,
      data: receipts.map(item => receiptView(item)),
    });
  } catch (error) {
    next(error);
  }
};

const getTotalImport = async (req, res, next) => {
  try {
    const { period } = req.query;
    const branchId = scopedBranchId(req);
    // branchId is already injected for staff by middleware

    const result = await importReceiptService.getTotalImport(
      period || "month",
      branchId || null
    );
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy tổng giá trị nhập hàng thành công",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const importReceiptController = {
  changeSupplier: updateReceipt("changeSupplier", "Đã cập nhật nhà cung cấp"),
  supplierStats: async (req, res) => {
    res.json({ success: true, data: await supplierStats(scopedBranchId(req), req.query) });
  },
  receiveBatch: updateReceipt("receiveBatch", "Đã ghi nhận đợt giao"),
  edit: updateReceipt("edit", "Đã cập nhật phiếu nhập"),
  closeShort: updateReceipt("closeShort", "Đã chốt phiếu theo thực nhận"),
  changeExpectedDate: updateReceipt("changeExpectedDate", "Đã cập nhật ngày giao"),
  getStats,
  getErrorStats,
  create,
  confirm,
  cancel,
  markAsError,
  getAllErrorReceipts,
  deleteErrorReceipt,
  getAll,
  getById,
  getByCode,
  getByBarcode,
  getByBranch,
  getByDateRange,
  getTotalImport,
};
