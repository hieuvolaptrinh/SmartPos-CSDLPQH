import { StatusCodes } from "http-status-codes";
import { dashboardService } from "../services/dashboardService.js";

/**
 * Helper to determine the effective branchId based on user role and query
 */
const getEffectiveBranchId = (req) => {
  // If user is manager or staff, lock to their branch
  if (req.user && req.user.role !== "admin") {
    return req.user.branchId || null;
  }
  // If user is admin, allow selecting branchId or null for all branches
  return req.query.branchId || null;
};

const getSummary = async (req, res, next) => {
  try {
    const { period, startDate, endDate } = req.query;
    const branchId = getEffectiveBranchId(req);

    const result = await dashboardService.getSummary(
      period || "month",
      branchId,
      startDate || null,
      endDate || null
    );

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Get dashboard summary successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getDailyStats = async (req, res, next) => {
  try {
    const { period, startDate, endDate } = req.query;
    const branchId = getEffectiveBranchId(req);

    const result = await dashboardService.getDailyStats(
      period || "month",
      branchId,
      startDate || null,
      endDate || null
    );

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Get daily stats successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getTopProducts = async (req, res, next) => {
  try {
    const { period, limit, startDate, endDate } = req.query;
    const branchId = getEffectiveBranchId(req);

    const result = await dashboardService.getTopProducts(
      period || "month",
      branchId,
      parseInt(limit) || 10,
      startDate || null,
      endDate || null
    );

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Lấy sản phẩm bán chạy thành công",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getLeastSellingProducts = async (req, res, next) => {
  try {
    const { period, limit, startDate, endDate } = req.query;
    const branchId = getEffectiveBranchId(req);

    const result = await dashboardService.getLeastSellingProducts(
      period || "month",
      branchId,
      parseInt(limit) || 10,
      startDate || null,
      endDate || null
    );

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Get least selling products successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getRevenueByBranch = async (req, res, next) => {
  try {
    const { period, startDate, endDate } = req.query;
    const result = await dashboardService.getRevenueByBranch(
      period || "month",
      startDate || null,
      endDate || null
    );

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Get revenue by branch successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getSalesByCategory = async (req, res, next) => {
  try {
    const { period, startDate, endDate } = req.query;
    const branchId = getEffectiveBranchId(req);

    const result = await dashboardService.getSalesByCategory(
      period || "month",
      branchId,
      startDate || null,
      endDate || null
    );

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Get sales by category successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getPaymentStats = async (req, res, next) => {
  try {
    const { period, startDate, endDate } = req.query;
    const branchId = getEffectiveBranchId(req);

    const result = await dashboardService.getPaymentMethodStats(
      period || "month",
      branchId,
      startDate || null,
      endDate || null
    );

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Get payment stats successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getLowStockAlert = async (req, res, next) => {
  try {
    const branchId = req.params.branchId || getEffectiveBranchId(req);
    if (!branchId && req.user?.role !== "admin") {
      return res.status(StatusCodes.BAD_REQUEST).json({
        success: false,
        message: "Vui lòng chọn chi nhánh",
      });
    }

    const result = await dashboardService.getLowStockAlert(branchId || null);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Get low stock alert successfully",
      results: result.length,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getFullDashboard = async (req, res, next) => {
  try {
    const { period, startDate, endDate } = req.query;
    const branchId = getEffectiveBranchId(req);

    const result = await dashboardService.getFullDashboard(
      period || "month",
      branchId,
      startDate || null,
      endDate || null,
      req.user?.role
    );

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Get full dashboard successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const dashboardController = {
  getSummary,
  getDailyStats,
  getTopProducts,
  getLeastSellingProducts,
  getRevenueByBranch,
  getSalesByCategory,
  getPaymentStats,
  getLowStockAlert,
  getFullDashboard,
};
