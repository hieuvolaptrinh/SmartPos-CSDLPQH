import mongoose from "mongoose";
import { Receipt } from "../models/receiptModel.js";
import { ImportReceipt } from "../models/importReceiptModel.js";
import { BranchProduct } from "../models/branchProductModel.js";
import { Product } from "../models/productModel.js";
import { getDateRange, getCustomDateRange } from "../utils/dateUtils.js";

/**
 * Helper to determine date range based on period or custom date range
 */
const resolveDateRange = (period = "month", startDateStr = null, endDateStr = null) => {
  if (startDateStr && endDateStr) {
    const custom = getCustomDateRange(startDateStr, endDateStr);
    if (custom) return custom;
  }
  return getDateRange(period);
};

const getSummary = async (period = "month", branchId = null, startDateStr = null, endDateStr = null) => {
  const { startDate, endDate } = resolveDateRange(period, startDateStr, endDateStr);

  const countProductsPromise = branchId
    ? BranchProduct.findOne({ branchId: new mongoose.Types.ObjectId(String(branchId)) })
        .select("products.status")
        .lean()
        .then((doc) => (doc?.products || []).filter((p) => p.status !== "inactive").length)
    : Product.countDocuments({ status: "active" });

  const [revenueData, importData, totalProducts] = await Promise.all([
    Receipt.getRevenueByDateRange(startDate, endDate, branchId),
    ImportReceipt.getTotalImportByDateRange(startDate, endDate, branchId),
    countProductsPromise,
  ]);

  const costedRevenue = revenueData.costedRevenue || 0;
  const totalCostOfGoodsSold = revenueData.totalCostOfGoodsSold || 0;
  const grossProfit = revenueData.grossProfit || 0;
  const profitMargin =
    costedRevenue > 0
      ? Math.round((grossProfit / costedRevenue) * 1000) / 10
      : 0;

  return {
    period,
    startDate,
    endDate,
    revenue: revenueData.totalRevenue || 0,
    totalCostOfGoodsSold,
    grossProfit,
    profitMargin,
    costedOrders: revenueData.costedOrders || 0,
    uncostedOrders: revenueData.uncostedOrders || 0,
    totalImportCost: importData.totalAmount || 0,
    totalOrders: revenueData.count || 0,
    totalImportReceipts: importData.count || 0,
    totalProducts,
  };
};

const getDailyStats = async (period = "month", branchId = null, startDateStr = null, endDateStr = null) => {
  const { startDate, endDate } = resolveDateRange(period, startDateStr, endDateStr);
  return Receipt.getDailyRevenue(startDate, endDate, branchId);
};

const getTopProducts = async (period = "month", branchId = null, limit = 10, startDateStr = null, endDateStr = null) => {
  const { startDate, endDate } = resolveDateRange(period, startDateStr, endDateStr);
  return Receipt.getTopSellingProducts(startDate, endDate, branchId, limit);
};

const getLeastSellingProducts = async (period = "month", branchId = null, limit = 10, startDateStr = null, endDateStr = null) => {
  const { startDate, endDate } = resolveDateRange(period, startDateStr, endDateStr);
  return Receipt.getLeastSellingProducts(startDate, endDate, branchId, limit);
};

const getRevenueByBranch = async (period = "month", startDateStr = null, endDateStr = null) => {
  const { startDate, endDate } = resolveDateRange(period, startDateStr, endDateStr);
  return Receipt.getRevenueByBranch(startDate, endDate);
};

const getSalesByCategory = async (period = "month", branchId = null, startDateStr = null, endDateStr = null) => {
  const { startDate, endDate } = resolveDateRange(period, startDateStr, endDateStr);
  return Receipt.getSalesByCategory(startDate, endDate, branchId);
};

const getPaymentMethodStats = async (period = "month", branchId = null, startDateStr = null, endDateStr = null) => {
  const { startDate, endDate } = resolveDateRange(period, startDateStr, endDateStr);
  return Receipt.getRevenueByPaymentMethod(startDate, endDate, branchId);
};

const getLowStockAlert = async (branchId = null) => {
  try {
    const pipeline = [];
    if (branchId) {
      pipeline.push({
        $match: { branchId: new mongoose.Types.ObjectId(String(branchId)) },
      });
    }
    pipeline.push(
      {
        $lookup: {
          from: "branches",
          localField: "branchId",
          foreignField: "_id",
          as: "branchInfo",
        },
      },
      { $unwind: "$branchInfo" },
      { $match: { "branchInfo.isDeleted": { $ne: true } } },
      { $unwind: "$products" },
      {
        $match: {
          "products.status": "active",
          $expr: { $lte: ["$products.stock", "$products.minStock"] },
        },
      },
      {
        $lookup: {
          from: "products",
          localField: "products.productId",
          foreignField: "_id",
          as: "productInfo",
        },
      },
      { $unwind: "$productInfo" },
      { $match: { "productInfo.status": { $ne: "inactive" } } },
      {
        $project: {
          _id: {
            $concat: [
              { $toString: "$branchId" },
              ":",
              { $toString: "$products.productId" },
            ],
          },
          branchId: "$branchId",
          branchName: "$branchInfo.branchName",
          productId: "$products.productId",
          barcode: "$productInfo.barcode",
          productCode: "$productInfo.barcode",
          productName: "$productInfo.name",
          stock: "$products.stock",
          minStock: "$products.minStock",
          unit: "$productInfo.unit",
        },
      },
      { $sort: { stock: 1, minStock: -1 } },
      { $limit: 50 }
    );

    const result = await BranchProduct.aggregate(pipeline);
    return result;
  } catch (error) {
    console.error("Error in getLowStockAlert:", error);
    return [];
  }
};

const getFullDashboard = async (period = "month", branchId = null, startDateStr = null, endDateStr = null, userRole = "admin") => {
  const [
    summary,
    dailyStats,
    topProducts,
    leastSellingProducts,
    paymentStats,
    revenueByBranch,
    salesByCategory,
  ] = await Promise.all([
    getSummary(period, branchId, startDateStr, endDateStr),
    getDailyStats(period, branchId, startDateStr, endDateStr),
    getTopProducts(period, branchId, 10, startDateStr, endDateStr),
    getLeastSellingProducts(period, branchId, 10, startDateStr, endDateStr),
    getPaymentMethodStats(period, branchId, startDateStr, endDateStr),
    userRole === "admin"
      ? getRevenueByBranch(period, startDateStr, endDateStr)
      : Promise.resolve([]),
    getSalesByCategory(period, branchId, startDateStr, endDateStr),
  ]);

  let lowStockAlert = [];
  if (branchId) {
    lowStockAlert = await getLowStockAlert(branchId);
  }

  return {
    summary,
    dailyStats,
    topProducts,
    leastSellingProducts,
    paymentStats,
    revenueByBranch,
    salesByCategory,
    lowStockAlert,
  };
};

export const dashboardService = {
  getSummary,
  getDailyStats,
  getTopProducts,
  getLeastSellingProducts,
  getRevenueByBranch,
  getSalesByCategory,
  getPaymentMethodStats,
  getLowStockAlert,
  getFullDashboard,
};
