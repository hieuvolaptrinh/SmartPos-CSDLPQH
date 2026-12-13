import express from "express";
import { dashboardController } from "../../controllers/dashboardController.js";
import { authMiddleware, authorize } from "../../middlewares/authMiddleware.js";
import { injectUserBranch, checkBranchAccess } from "../../middlewares/branchMiddleware.js";

const Router = express.Router();

Router.use(authMiddleware);
Router.use(injectUserBranch()); // Automatically inject/validate branchId based on role

// Routes accessible by Admin, Manager, and Staff (Manager/Staff scoped to their branch)
Router.get(
  "/summary",
  authorize("admin", "manager", "staff"),
  dashboardController.getSummary
);

Router.get(
  "/daily-stats",
  authorize("admin", "manager", "staff"),
  dashboardController.getDailyStats
);

Router.get(
  "/top-products",
  authorize("admin", "manager", "staff"),
  dashboardController.getTopProducts
);

Router.get(
  "/least-selling-products",
  authorize("admin", "manager", "staff"),
  dashboardController.getLeastSellingProducts
);

Router.get(
  "/sales-by-category",
  authorize("admin", "manager", "staff"),
  dashboardController.getSalesByCategory
);

Router.get(
  "/payment-stats",
  authorize("admin", "manager", "staff"),
  dashboardController.getPaymentStats
);

Router.get(
  "/low-stock",
  authorize("admin", "manager", "staff"),
  dashboardController.getLowStockAlert
);

Router.get(
  "/low-stock/:branchId",
  authorize("admin", "manager", "staff"),
  checkBranchAccess, // Manager/Staff can only access their own branch
  dashboardController.getLowStockAlert
);

Router.get(
  "/full",
  authorize("admin", "manager", "staff"),
  dashboardController.getFullDashboard
);

Router.get(
  "/",
  authorize("admin", "manager", "staff"),
  dashboardController.getFullDashboard
);

// Admin-only route: compare revenue across all branches
Router.get(
  "/revenue-by-branch",
  authorize("admin"),
  dashboardController.getRevenueByBranch
);

export const dashboardRouter = Router;
